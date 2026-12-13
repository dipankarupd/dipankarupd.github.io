import { cpSync, mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { validateContent } from '../../scripts/validate-content.ts';

const fixtures = path.resolve(import.meta.dirname, '../fixtures');
const post = {
	slug: 'a-post',
	title: 'A post',
	date: '2026-12-10',
	gist: 'What it is about.',
	pdf: '/pdfs/a.pdf',
	pdfBytes: 1,
	pages: 1
};
const site = {
	name: 'D',
	tagline: 'T',
	photo: '/img/p.jpg',
	siteUrl: 'https://example.com',
	links: {},
	footer: 'F',
	repo: { owner: 'o', name: 'r' }
};

let root: string;
const write = (file: string, data: unknown) =>
	writeFileSync(path.join(root, file), typeof data === 'string' ? data : JSON.stringify(data));

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), 'content-'));
	for (const folder of ['content', 'static/pdfs', 'static/img']) {
		mkdirSync(path.join(root, folder), { recursive: true });
	}
	cpSync(path.join(fixtures, 'one-page.pdf'), path.join(root, 'static/pdfs/a.pdf'));
	write('static/img/p.jpg', '');
	write('content/site.json', site);
	write('content/posts.json', { version: 1, items: [post] });
});
afterEach(() => rmSync(root, { recursive: true }));

it('passes for valid content', () => {
	expect(validateContent(root)).toEqual({ errors: [], warnings: [], count: 1 });
});

it('names the item and the field', () => {
	write('content/posts.json', { version: 1, items: [{ ...post, gist: '' }] });
	expect(validateContent(root).errors).toEqual([
		'content/posts.json: item 1 "a-post": gist is required'
	]);
});

it('fails for a missing PDF', () => {
	write('content/posts.json', { version: 1, items: [{ ...post, pdf: '/pdfs/b.pdf' }] });
	expect(validateContent(root).errors[0]).toContain('/pdfs/b.pdf does not exist');
});

it('fails for a file that is not a PDF', () => {
	cpSync(path.join(fixtures, 'not-a-pdf.pdf'), path.join(root, 'static/pdfs/a.pdf'));
	expect(validateContent(root).errors[0]).toContain('is not a PDF');
});

it('fails for a PDF over 20 MB', () => {
	truncateSync(path.join(root, 'static/pdfs/a.pdf'), 20 * 1024 * 1024 + 1);
	expect(validateContent(root).errors[0]).toContain('larger than 20 MB');
});

it('fails for broken JSON and a missing photo', () => {
	write('content/posts.json', '{');
	write('content/site.json', { ...site, photo: '/img/none.jpg' });
	const { errors } = validateContent(root);
	expect(errors).toHaveLength(2);
	expect(errors[0]).toContain('/img/none.jpg');
	expect(errors[1]).toContain('content/posts.json');
});

it('only warns about a PDF that no post uses', () => {
	cpSync(path.join(fixtures, 'one-page.pdf'), path.join(root, 'static/pdfs/orphan.pdf'));
	const { errors, warnings } = validateContent(root);
	expect(errors).toEqual([]);
	expect(warnings).toEqual(['static/pdfs/orphan.pdf is not used by any post']);
});
