import { describe, expect, it } from 'vitest';
import {
	addPost,
	deletePost,
	editPost,
	serialize,
	type UploadedPdf
} from '../../src/lib/admin/changes.ts';
import { suggestGist, suggestTitle, type TextItem } from '../../src/lib/admin/extract.ts';
import {
	parseTags,
	pdfPath,
	sha256Hex,
	plainLetters,
	slugify,
	today,
	trimAtSentence,
	trimAtWord
} from '../../src/lib/admin/text.ts';
import type { Post, PostsFile } from '../../src/lib/schema.ts';

describe('text helpers', () => {
	it.each([
		['Reading the ML-KEM standard', 'reading-the-ml-kem-standard'],
		["What I'm learning", 'what-im-learning'],
		['  Gödel & Erdős: 2 proofs!  ', 'godel-erdos-2-proofs'],
		['Why 𝑝 = 2𝑞 + 1?', 'why-p-equals-2q-plus-1'],
		['क्रिप्टो', '']
	])('makes a slug from %j', (text, slug) => expect(slugify(text)).toBe(slug));

	it('keeps slugs within 80 characters, ending at a word', () => {
		const slug = slugify('word '.repeat(40));
		expect(slug).toMatch(/^word(-word)*$/);
		expect(slug.length).toBeLessThanOrEqual(80);
	});

	it('trims at a word boundary', () => {
		expect(trimAtWord('one two three', 13)).toBe('one two three');
		expect(trimAtWord('one two three', 12)).toBe('one two…');
		expect(trimAtWord('one two, three', 10)).toBe('one two…');
		expect(trimAtWord('a'.repeat(20), 10)).toHaveLength(10);
	});

	it('trims at the end of a sentence when that leaves enough', () => {
		expect(trimAtSentence('One is here. Two is here. Three is cut.', 30)).toBe(
			'One is here. Two is here.'
		);
		expect(trimAtSentence('Ok. This sentence is far too long to keep.', 30)).toBe(
			'Ok. This sentence is far too…'
		);
		expect(trimAtSentence('Version 1.5 of e.g. this thing goes on and on.', 30)).toMatch(/…$/);
		expect(trimAtSentence('Short. Enough.', 30)).toBe('Short. Enough.');
	});

	it('replaces the letters that PDFs use for formulas', () => {
		expect(plainLetters('a 𝑝 = 2𝑞 + 1 ﬁeld over ℤ, ℎ², é')).toBe(
			'a p = 2q + 1 field over ℤ, h², é'
		);
	});

	it('parses tags', () => {
		expect(parseTags(' Lattices, post-quantum,, lattices ')).toEqual(['lattices', 'post-quantum']);
		expect(parseTags('  ')).toBeUndefined();
	});

	it('uses the local date', () => {
		expect(today(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
	});

	it('names files after their contents', async () => {
		const hash = await sha256Hex(new TextEncoder().encode('abc'));
		expect(hash).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
		expect(pdfPath('a-post', hash)).toBe('/pdfs/a-post-ba7816bf.pdf');
	});
});

describe('suggestions from a PDF', () => {
	const line = (str: string, y: number, size = 10, x = 72): TextItem => ({
		str,
		transform: [size, 0, 0, size, x, y],
		width: str.length * size * 0.5,
		height: size
	});

	const long =
		'This paragraph is longer than one hundred characters, which is what makes it good enough to be used as a gist.';

	it('prefers the title in the metadata', () => {
		expect(suggestTitle(' From metadata ', [line('Large', 700, 20)])).toBe('From metadata');
	});

	it('falls back to the largest text, over several lines', () => {
		const items = [
			line('arXiv', 780),
			line('A Long', 740, 20),
			line('Title', 716, 20),
			line(long, 600)
		];
		expect(suggestTitle('', items)).toBe('A Long Title');
		expect(suggestTitle(undefined, [])).toBe('');
	});

	it('ignores the stamp that arXiv puts sideways in the margin', () => {
		const stamp = { ...line('arXiv:1234.56789v1', 300, 20), transform: [0, 20, -20, 0, 30, 300] };
		expect(suggestTitle('', [line('The Title', 740, 16), stamp])).toBe('The Title');
	});

	it('takes the text after a heading, up to the next section', () => {
		const items = [
			line('Title', 740, 20),
			line('Abstract', 700),
			line('We show that crypto-', 686),
			line('graphy works.', 674),
			line('1 Introduction', 650, 14),
			line(long, 630)
		];
		expect(suggestGist(items)).toBe('We show that cryptography works.');
	});

	it('takes the text on the same line as the heading', () => {
		const items = [
			line('Abstract. We show', 700),
			line('something.', 688),
			line('Keywords: x', 676)
		];
		expect(suggestGist(items)).toBe('We show something.');
	});

	it('falls back to the first long paragraph and trims it', () => {
		const items = [line('Short line', 700), line(long, 660), line(long, 648), line(long, 636)];
		const gist = suggestGist(items);
		expect(gist.startsWith('This paragraph is longer')).toBe(true);
		expect(gist.length).toBeLessThanOrEqual(300);
		expect(gist.endsWith('used as a gist.')).toBe(true);
	});

	it('keeps subscripts on their line', () => {
		const items = [
			line('Abstract', 720),
			line('Let x', 700),
			line('i', 697, 6, 97),
			line('be.', 700, 10, 104)
		];
		expect(suggestGist(items)).toBe('Let xi be.');
	});
});

describe('changes', () => {
	const pdf = (sha256: string): UploadedPdf => ({ data: new Uint8Array(3), sha256, pages: 2 });
	const fields = { title: 'T', date: '2026-05-01', gist: 'G', paperUrl: null, tags: undefined };
	const empty: PostsFile = { version: 1, items: [] };
	const withPost = addPost('a-post', fields, pdf('aaaaaaaa11')).apply(empty).posts;
	const first = (posts: PostsFile) => posts.items[0] as Post;

	it('adds a post with its file', () => {
		const change = addPost('a-post', fields, pdf('aaaaaaaa11'));
		expect(change.message).toBe('publish: a-post');
		expect(change.upload?.path).toBe('static/pdfs/a-post-aaaaaaaa.pdf');
		expect(first(withPost)).toMatchObject({
			pdf: '/pdfs/a-post-aaaaaaaa.pdf',
			pages: 2,
			pdfBytes: 3
		});
	});

	it('keeps entries that were published in the meantime', () => {
		const change = addPost('newer', { ...fields, date: '2026-06-01' }, pdf('cccccccc33'));
		expect(change.apply(withPost).posts.items.map(({ slug }) => slug)).toEqual(['newer', 'a-post']);
	});

	it('refuses a slug that is taken', () => {
		const change = addPost('a-post', fields, pdf('cccccccc33'));
		expect(() => change.apply(withPost)).toThrow('already in use');
	});

	it('edits details without touching the file', () => {
		const { posts, remove } = editPost('a-post', { ...fields, title: 'New' }).apply(withPost);
		expect(first(posts)).toMatchObject({ title: 'New', updated: null });
		expect(remove).toBeUndefined();
	});

	it('replaces the file and removes the old one', () => {
		const change = editPost('a-post', fields, { pdf: pdf('bbbbbbbb22'), on: '2026-07-01' });
		const { posts, remove } = change.apply(withPost);
		expect(first(posts)).toMatchObject({ pdf: '/pdfs/a-post-bbbbbbbb.pdf', updated: '2026-07-01' });
		expect(remove).toBe('static/pdfs/a-post-aaaaaaaa.pdf');
	});

	it('does not remove the file when it is replaced by itself', () => {
		const change = editPost('a-post', fields, { pdf: pdf('aaaaaaaa11'), on: '2026-07-01' });
		expect(change.apply(withPost).remove).toBeUndefined();
	});

	it('deletes the file only if no other post uses it', () => {
		const post = first(withPost);
		const shared = { ...withPost, items: [post, { ...post, slug: 'copy' }] };
		expect(deletePost('a-post').apply(shared).remove).toBeUndefined();
		expect(deletePost('a-post').apply(withPost).remove).toBe('static/pdfs/a-post-aaaaaaaa.pdf');
	});

	it('writes two-space JSON with a trailing newline', () => {
		expect(serialize(empty)).toBe('{\n  "version": 1,\n  "items": []\n}\n');
	});
});
