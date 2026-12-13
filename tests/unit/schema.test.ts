import { describe, expect, it } from 'vitest';
import { describeIssues, postsFileSchema, sortItems } from '../../src/lib/schema.ts';

const post = {
	slug: 'a-post',
	title: 'A post',
	date: '2026-12-10',
	updated: null,
	gist: 'What it is about.',
	pdf: '/pdfs/a-post-3fa91c0e.pdf',
	pdfBytes: 812345,
	pages: 14,
	paperUrl: null,
	tags: ['post-quantum']
};

const parse = (...items: unknown[]) => postsFileSchema.safeParse({ version: 1, items });

describe('posts.json schema', () => {
	it('accepts valid items', () => {
		expect(parse(post).success).toBe(true);
		expect(parse().success).toBe(true);
	});

	it('accepts a post without the optional fields', () => {
		const minimal = { ...post, updated: undefined, paperUrl: undefined, tags: undefined };
		expect(parse(minimal).data?.items[0]).toMatchObject({ updated: null, paperUrl: null });
	});

	it('rejects another version', () => {
		expect(postsFileSchema.safeParse({ version: 2, items: [] }).success).toBe(false);
	});

	it.each([
		['slug', { slug: 'ab' }],
		['slug', { slug: 'a'.repeat(81) }],
		['slug', { slug: 'Upper-Case' }],
		['slug', { slug: 'double--hyphen' }],
		['slug', { slug: '-leading' }],
		['date', { date: '10 Dec 2026' }],
		['date', { date: '2026-02-30' }],
		['updated', { updated: '2026-12-09' }],
		['title', { title: '' }],
		['title', { title: '   ' }],
		['title', { title: 'a'.repeat(141) }],
		['gist', { gist: '' }],
		['gist', { gist: 'a'.repeat(301) }],
		['pdf', { pdf: 'a-post.pdf' }],
		['pdf', { pdf: '/pdfs/../secret.pdf' }],
		['pdf', { pdf: '/pdfs/a-post.txt' }],
		['pdfBytes', { pdfBytes: 0 }],
		['pages', { pages: 1.5 }],
		['paperUrl', { paperUrl: 'http://example.com' }],
		['paperUrl', { paperUrl: 'javascript:alert(1)' }],
		['tags', { tags: ['a', 'b', 'c', 'd', 'e', 'f'] }],
		['tags', { tags: ['Not Allowed'] }],
		['paperURL', { paperURL: 'https://example.com' }]
	])('rejects a post with a bad %s: %j', (field, change) => {
		const input = { version: 1, items: [{ ...post, ...change }] };
		const result = postsFileSchema.safeParse(input);
		expect(result.success).toBe(false);
		const [message] = describeIssues(result.error!, input);
		expect(message).toContain('item 1');
		expect(message).toContain(field);
	});

	it('rejects a slug used twice', () => {
		const input = { version: 1, items: [post, post] };
		const result = postsFileSchema.safeParse(input);
		expect(describeIssues(result.error!, input)).toEqual([
			'item 2 "a-post": slug "a-post" is already used by item 1'
		]);
	});
});

it('sorts by date descending, then by slug', () => {
	const items = [
		{ slug: 'b', date: '2026-01-01' },
		{ slug: 'c', date: '2026-02-01' },
		{ slug: 'a', date: '2026-01-01' }
	];
	expect(sortItems(items).map(({ slug }) => slug)).toEqual(['c', 'a', 'b']);
});
