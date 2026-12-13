import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';

// Inside the project, so that the build finds node_modules.
const root = path.resolve('.test-site-empty');

beforeAll(() => {
	rmSync(root, { recursive: true, force: true });
	mkdirSync(path.join(root, 'content'), { recursive: true });
	cpSync('static/img', path.join(root, 'static/img'), { recursive: true });
	for (const file of ['favicon.svg', 'theme.js']) {
		cpSync(path.join('static', file), path.join(root, 'static', file));
	}
	cpSync('content/site.json', path.join(root, 'content/site.json'));
	writeFileSync(path.join(root, 'content/posts.json'), '{ "version": 1, "items": [] }');
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

it('builds before anything has been published', { timeout: 60_000 }, () => {
	execFileSync('npm', ['run', 'build'], {
		env: { ...process.env, SITE_ROOT: root, NODE_ENV: 'production' },
		stdio: 'pipe'
	});
	const home = readFileSync(path.join(root, 'build/index.html'), 'utf8');
	expect(home).toContain('Nothing published yet.');
	expect(existsSync(path.join(root, 'build/admin.html'))).toBe(true);
});
