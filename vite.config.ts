import { readFileSync } from 'node:fs';
import path from 'node:path';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

/**
 * The folder holding `content/` and `static/`. Always the repository root, except in the
 * end-to-end tests, which build a separate site from fixtures so that they never depend on
 * what has actually been published.
 */
const siteRoot = path.resolve(process.env.SITE_ROOT ?? '.');
const outDir = process.env.SITE_ROOT ? path.join(siteRoot, 'build') : 'build';

function hasPosts(): boolean {
	const file = path.join(siteRoot, 'content/posts.json');
	return JSON.parse(readFileSync(file, 'utf8')).items.length > 0;
}

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter({ pages: outDir, assets: outDir }),
			outDir: process.env.SITE_ROOT ? path.join(siteRoot, '.svelte-kit') : '.svelte-kit',
			files: { assets: path.join(siteRoot, 'static') },
			// 404.html is served at any address, at any depth, so its links must start at the root.
			paths: { relative: false },
			// The commit lets the admin page see when a change is online. See wait-until-live.ts.
			version: { name: process.env.GITHUB_SHA ?? Date.now().toString(), pollInterval: 0 },
			prerender: {
				// Before the first post (or after deleting the last one) there is no post page to build.
				handleUnseenRoutes: ({ routes, message }) => {
					if (routes.some((route) => route !== '/posts/[slug]') || hasPosts()) {
						throw new Error(message);
					}
				}
			},
			csp: {
				// Prerendered pages carry this policy in a <meta> tag, including the hash of SvelteKit's
				// inline start-up script. `static/_headers` repeats everything except default-src and
				// script-src, because a header without those hashes would block that script.
				mode: 'hash',
				directives: {
					'default-src': ['self'],
					'script-src': ['self'],
					'connect-src': ['self', 'https://api.github.com'],
					'img-src': ['self', 'data:', 'blob:'],
					'worker-src': ['self', 'blob:'],
					'style-src': ['self', 'unsafe-inline'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['self']
				}
			}
		})
	],
	// package.json maps #content to ./content for TypeScript. This makes it follow siteRoot.
	resolve: { alias: { '#content': path.join(siteRoot, 'content') } },
	// pdf.js and Octokit live in their own lazily loaded chunks, so their size is expected.
	build: { chunkSizeWarningLimit: 1000 },
	test: { include: ['tests/unit/**/*.test.ts'] }
});
