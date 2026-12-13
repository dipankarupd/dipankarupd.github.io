/** Builds the folder for a separate test site from the fixtures. See SITE_ROOT in vite.config.ts. */
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = '.test-site';
rmSync(root, { recursive: true, force: true });
mkdirSync(path.join(root, 'content'), { recursive: true });
cpSync('static', path.join(root, 'static'), {
	recursive: true,
	filter: (source) => source !== path.join('static', 'pdfs')
});
mkdirSync(path.join(root, 'static/pdfs'));

function addPdf(slug: string, fixture: string) {
	const data = readFileSync(path.join('tests/fixtures', fixture));
	const hash = createHash('sha256').update(data).digest('hex').slice(0, 8);
	const pdf = `/pdfs/${slug}-${hash}.pdf`;
	writeFileSync(path.join(root, 'static', pdf), data);
	return { pdf, pdfBytes: data.length };
}

const posts = {
	version: 1,
	// Deliberately not in order.
	items: [
		{
			slug: 'one-page',
			title: 'One <page> & "quotes"',
			date: '2026-01-10',
			updated: '2026-02-01',
			gist: 'A single page.',
			...addPdf('one-page', 'one-page.pdf'),
			pages: 1,
			paperUrl: 'https://example.com/paper'
		},
		{
			slug: 'hundred-pages',
			title: 'A hundred pages',
			date: '2026-01-10',
			gist: 'Long words. '.repeat(25).trim(),
			...addPdf('hundred-pages', 'hundred-pages.pdf'),
			pages: 100
		},
		{
			slug: 'five-pages',
			title: 'Five pages',
			date: '2026-04-01',
			gist: 'Five pages of numbered lines.',
			...addPdf('five-pages', 'five-pages.pdf'),
			pages: 5
		}
	]
};
const site = {
	name: 'Test Author',
	fullName: 'Test Q. Author',
	tagline: 'A site for tests',
	photo: '/img/profile.jpg',
	siteUrl: 'https://test.example',
	links: {
		scholar: 'https://scholar.google.com/citations?user=test',
		linkedin: '',
		github: 'https://github.com/test'
	},
	footer: 'Made with love by Test',
	showRssLink: true,
	repo: { owner: 'test-owner', name: 'test-repo', branch: 'main' }
};
writeFileSync(path.join(root, 'content/posts.json'), JSON.stringify(posts));
writeFileSync(path.join(root, 'content/site.json'), JSON.stringify(site));
