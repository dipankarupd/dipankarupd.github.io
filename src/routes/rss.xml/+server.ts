import { posts, site } from '#lib/content.server.ts';
import { escapeXml } from '#lib/xml.ts';

export const prerender = true;

const rfc822 = (date: string) => new Date(`${date}T00:00:00Z`).toUTCString();

export function GET() {
	const entries = posts.slice(0, 50).map((post) => {
		const url = `${site.siteUrl}/posts/${post.slug}`;
		return [
			'<item>',
			`<title>${escapeXml(post.title)}</title>`,
			`<link>${url}</link>`,
			`<guid isPermaLink="true">${url}</guid>`,
			`<pubDate>${rfc822(post.date)}</pubDate>`,
			`<description>${escapeXml(post.gist)}</description>`,
			'</item>'
		].join('');
	});

	const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${escapeXml(site.name)}</title>
<link>${site.siteUrl}/</link>
<description>${escapeXml(site.tagline)}</description>
<language>en</language>
${site.license ? `<copyright>${escapeXml(site.license)}</copyright>\n` : ''}<atom:link href="${site.siteUrl}/rss.xml" rel="self" type="application/rss+xml"/>
${entries.join('\n')}
</channel>
</rss>
`;
	return new Response(body, { headers: { 'content-type': 'application/rss+xml' } });
}
