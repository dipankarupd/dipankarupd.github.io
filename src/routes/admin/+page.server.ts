import { site } from '#lib/content.server.ts';

export function load() {
	return { repo: site.repo };
}
