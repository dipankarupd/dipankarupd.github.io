import { error } from '@sveltejs/kit';
import { firstPageRatio, posts } from '#lib/content.server.ts';

export function entries() {
	return posts.map(({ slug }) => ({ slug }));
}

export async function load({ params }) {
	const post = posts.find(({ slug }) => slug === params.slug);
	if (!post) error(404, 'Not found');
	return { post, ratio: await firstPageRatio(post.pdf) };
}
