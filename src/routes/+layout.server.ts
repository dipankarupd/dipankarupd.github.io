import { site } from '#lib/content.server.ts';

export function load() {
	const { name, tagline, siteUrl, links, footer, license } = site;
	return { site: { name, tagline, siteUrl, links, footer, license } };
}
