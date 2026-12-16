/** Finds out when a published change has reached the website, which takes a minute or two. */

const CHECK_EVERY = 5_000;
const GIVE_UP_AFTER = 5 * 60_000;

/**
 * Waits until the site has been built from the given commit, and then refreshes the browser's own
 * copies of the given pages, which it would otherwise keep showing for up to ten minutes. Returns
 * false if that takes too long or `signal` stops the wait.
 */
export async function waitUntilLive(
	commit: string,
	pages: string[],
	signal: AbortSignal
): Promise<boolean> {
	const deadline = Date.now() + GIVE_UP_AFTER;
	while (Date.now() < deadline && !signal.aborted) {
		if ((await liveCommit()) === commit) {
			await Promise.allSettled(pages.map((page) => fetch(page, { cache: 'reload' })));
			return !signal.aborted;
		}
		await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY));
	}
	return false;
}

/** SvelteKit writes this file with every build. vite.config.ts puts the commit in it. */
async function liveCommit(): Promise<string | undefined> {
	try {
		const response = await fetch(`/_app/version.json?${Date.now()}`, { cache: 'no-store' });
		return (await response.json()).version;
	} catch {
		return undefined; // offline for a moment, or the site is just being replaced
	}
}
