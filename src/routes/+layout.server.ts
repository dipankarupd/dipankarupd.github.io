import { site } from '#lib/content.server.ts';

export function load() {
	const { name, fullName, tagline, siteUrl, links, footer, showRssLink, license } = site;
	return { site: { name, fullName, tagline, siteUrl, links, footer, showRssLink, license } };
}
