import { site } from '#lib/content.server.ts';

export const prerender = true;

export function GET() {
	const body = `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${site.siteUrl}/sitemap.xml\n`;
	return new Response(body, { headers: { 'content-type': 'text/plain' } });
}
