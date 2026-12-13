import { posts } from '#lib/content.server.ts';

// Nothing on the home page needs JavaScript, so none is sent. Opening a post is an ordinary page
// load, and the browser restores the scroll position when coming back.
export const csr = false;

export function load() {
	return { posts };
}
