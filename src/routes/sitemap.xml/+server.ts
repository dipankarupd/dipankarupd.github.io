import { posts, site } from '#lib/content.server.ts';
import type { Post } from '#lib/schema.ts';

export const prerender = true;

const lastChange = (post: Post) => post.updated ?? post.date;

export function GET() {
	const newest = posts.map(lastChange).sort().at(-1);
	const pages = [
		{ path: '/', date: newest },
		...posts.map((post) => ({ path: `/posts/${post.slug}`, date: lastChange(post) }))
	];
	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages
	.map(
		({ path, date }) =>
			`<url><loc>${site.siteUrl}${path}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`
	)
	.join('\n')}
</urlset>
`;
	return new Response(body, { headers: { 'content-type': 'application/xml' } });
}
