import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { Post } from '../../src/lib/schema.ts';
import { FakeGitHub } from './fake-github.ts';

const fixture = (name: string) => `tests/fixtures/${name}`;
const hash = (name: string) =>
	createHash('sha256')
		.update(readFileSync(fixture(name)))
		.digest('hex')
		.slice(0, 8);

const existing: Post = {
	slug: 'existing',
	title: 'Existing post',
	date: '2026-01-01',
	updated: null,
	gist: 'Already here.',
	pdf: '/pdfs/existing-00000000.pdf',
	pdfBytes: 7,
	pages: 1,
	paperUrl: null
};

let github: FakeGitHub;
/** Whether the website has been rebuilt from the newest commit. */
let rebuilt: boolean;

test.beforeEach(async ({ page }) => {
	github = new FakeGitHub({ version: 1, items: [existing] });
	await github.install(page);
	rebuilt = true;
	await page.route('**/_app/version.json?*', (route) =>
		route.fulfill({ json: { version: rebuilt ? github.head : 'older' } })
	);
	await page.goto('/admin');
});

async function connect(page: Page, token = 'good-token') {
	await page.getByLabel('GitHub token').fill(token);
	await page.getByRole('button', { name: 'Connect' }).click();
}

async function connected(page: Page) {
	await connect(page);
	await expect(page.getByRole('button', { name: 'Forget token' })).toBeVisible();
	github.calls = [];
}

const storedToken = (page: Page) => page.evaluate(() => sessionStorage.getItem('github-token'));
const choosePdf = (page: Page, name: string) =>
	page.getByLabel('PDF *').setInputFiles(fixture(name));
const publish = (page: Page) => page.getByRole('button', { name: 'Publish', exact: true }).click();

test.describe('connecting', () => {
	test('lets the browser save and fill in the token', async ({ page }) => {
		await expect(page.getByLabel('GitHub token')).toHaveAttribute(
			'autocomplete',
			'current-password'
		);
		const name = page.locator('input[autocomplete=username]');
		await expect(name).toHaveValue('test-owner/test-repo');
		await expect(name).toHaveCSS('clip-path', 'inset(50%)');
	});

	const refusal = "This token can't publish to the repository. Check its permissions.";

	test('refuses an invalid token', async ({ page }) => {
		await connect(page, 'bad-token');
		await expect(page.getByRole('alert')).toHaveText(refusal);
		expect(await storedToken(page)).toBeNull();
	});

	test('refuses a read-only token', async ({ page }) => {
		github.claimsPush = false;
		github.canWrite = false;
		await connect(page);
		await expect(page.getByRole('alert')).toHaveText(refusal);
	});

	test('refuses a read-only token even if the repository says otherwise', async ({ page }) => {
		github.canWrite = false;
		await connect(page);
		await expect(page.getByRole('alert')).toHaveText(refusal);
	});

	test('remembers the token for this tab only, until told to forget it', async ({
		page,
		context
	}) => {
		await connected(page);
		await page.reload();
		await expect(page.getByRole('button', { name: 'Forget token' })).toBeVisible();
		expect(await storedToken(page)).toBe('good-token');

		const otherTab = await context.newPage();
		await otherTab.goto('/admin');
		await expect(otherTab.getByLabel('GitHub token')).toBeVisible();

		const stored = await page.evaluate(() => [localStorage.length, document.cookie]);
		expect(stored).toEqual([0, '']);

		await page.getByRole('button', { name: 'Forget token' }).click();
		await expect(page.getByLabel('GitHub token')).toBeVisible();
		expect(await storedToken(page)).toBeNull();
	});
});

test.describe('publishing a post', () => {
	test('suggests the details and publishes one commit', async ({ page }) => {
		await connected(page);
		await choosePdf(page, 'abstract.pdf');
		await expect(page.getByAltText('First page of abstract.pdf')).toBeVisible();
		await expect(page.getByLabel('Title *')).toHaveValue('A Fixture With an Abstract');
		await expect(page.getByLabel('Slug *')).toHaveValue('a-fixture-with-an-abstract');
		await expect(page.getByLabel('Gist *')).toHaveValue(
			'We study a test document whose only purpose is to have an abstract. The cryptography in it is imaginary.'
		);

		await page.getByLabel('Title *').fill('My title');
		await page.getByLabel('Date *').fill('2026-05-01');
		await page.getByLabel('Paper URL').fill('https://example.com/paper');
		await page.getByLabel('Tags').fill('one, two');
		await expect(page.locator('.preview').first()).toContainText('My title');
		await publish(page);

		await expect(page.getByRole('status')).toContainText('Published. It is online now.');
		await expect(page.getByRole('status').getByRole('link')).toHaveAttribute(
			'href',
			'https://test.example/posts/my-title'
		);
		expect(github.calls).toEqual([
			'GET git/ref/heads/main',
			'GET contents/content/posts.json',
			'POST git/blobs',
			'POST git/blobs',
			expect.stringMatching(/^GET git\/commits\//),
			'POST git/trees',
			'POST git/commits',
			'PATCH git/refs/heads/main'
		]);
		expect(github.messages).toEqual(['publish: my-title']);

		const pdf = `/pdfs/my-title-${hash('abstract.pdf')}.pdf`;
		const bytes = readFileSync(fixture('abstract.pdf'));
		expect(github.posts.items[0]).toEqual({
			slug: 'my-title',
			title: 'My title',
			date: '2026-05-01',
			updated: null,
			gist: expect.stringContaining('We study'),
			pdf,
			pdfBytes: bytes.length,
			pages: 1,
			paperUrl: 'https://example.com/paper',
			tags: ['one', 'two']
		});
		expect(github.read(`static${pdf}`)).toBe(bytes.toString('latin1'));
		expect(github.posts.items[1]).toEqual(existing);

		// Ready for the next one.
		await expect(page.getByLabel('Title *')).toHaveValue('');
	});

	test('choosing another PDF replaces suggestions, but not what was typed', async ({ page }) => {
		await connected(page);
		await page.getByLabel('Gist *').fill('My own words.');
		await choosePdf(page, 'abstract.pdf');
		await expect(page.getByLabel('Title *')).toHaveValue('A Fixture With an Abstract');
		await choosePdf(page, 'one-page.pdf');
		await expect(page.getByLabel('Title *')).toHaveValue('Page 1 heading');
		await expect(page.getByLabel('Gist *')).toHaveValue('My own words.');
	});

	test('rejects files that are not PDFs or are too large', async ({ page }) => {
		await connected(page);
		await choosePdf(page, 'not-a-pdf.pdf');
		await expect(page.getByRole('alert')).toHaveText('This file is not a PDF.');
		await page.getByLabel('PDF *').evaluate((input: HTMLInputElement) => {
			const files = new DataTransfer();
			files.items.add(new File([new Uint8Array(21 * 1024 * 1024)], 'large.pdf'));
			input.files = files.files;
			input.dispatchEvent(new Event('change', { bubbles: true }));
		});
		await expect(page.getByRole('alert')).toHaveText('This file is 21.0 MB. The limit is 20 MB.');
	});

	test('explains what is missing or wrong and sends nothing', async ({ page }) => {
		await connected(page);
		await publish(page);
		await expect(page.getByText('Choose a PDF first.')).toBeVisible();
		await expect(page.getByText('Title is required')).toBeVisible();
		await page.getByLabel('Slug *').fill('existing');
		await expect(page.getByText('Slug is already in use')).toBeVisible();
		await page.getByLabel('Paper URL').fill('http://example.com');
		await expect(page.getByText('Paper URL must be a valid https:// URL')).toBeVisible();
		await page.getByLabel('Gist *').fill('a'.repeat(301));
		await expect(page.getByText('301/300')).toBeVisible();
		expect(github.calls).toEqual([]);
	});

	test('text from a PDF is never treated as HTML', async ({ page }) => {
		let dialog = false;
		page.on('dialog', (opened) => {
			dialog = true;
			void opened.dismiss();
		});
		await connected(page);
		await choosePdf(page, 'xss-title.pdf');
		const title = '<img src=x onerror=alert(1)>';
		await expect(page.getByLabel('Title *')).toHaveValue(title);
		await expect(page.locator('.preview h2').first()).toHaveText(title);
		await page.waitForTimeout(200);
		expect(dialog).toBe(false);
	});
});

test.describe('when the site changes in the meantime', () => {
	async function publishPost(page: Page) {
		await connected(page);
		await choosePdf(page, 'abstract.pdf');
		await expect(page.getByAltText('First page of abstract.pdf')).toBeVisible();
		await page.getByLabel('Title *').fill('Mine');
		await publish(page);
	}

	test('tries again once and keeps both entries', async ({ page }) => {
		github.interruptions = 1;
		await publishPost(page);
		await expect(page.getByRole('status')).toContainText('Published.');
		expect(github.posts.items).toHaveLength(3);
	});

	test('gives up after the second time, and keeps what was typed', async ({ page }) => {
		github.interruptions = 2;
		await publishPost(page);
		await expect(page.getByRole('status')).toContainText(
			'The site changed while you were publishing. Reload and try again.'
		);
		await expect(page.getByLabel('Title *')).toHaveValue('Mine');
	});
});

test('says when a change is online, and refreshes the old copies', async ({ page }) => {
	await page.clock.install();
	rebuilt = false;
	await connected(page);
	await page.getByRole('button', { name: /^Edit ?: Existing post/ }).click();
	await page.getByRole('button', { name: 'Save' }).click();
	const status = page.getByRole('status');
	await expect(status).toContainText('Saved. The site is being rebuilt');
	await page.clock.runFor(20_000);
	await expect(status).not.toContainText('online now');

	const refreshed: string[] = [];
	page.on('request', (request) => refreshed.push(new URL(request.url()).pathname));
	rebuilt = true;
	await page.clock.runFor(6_000);
	await expect(status).toContainText('Saved. It is online now.');
	expect(refreshed).toEqual(expect.arrayContaining(['/', '/posts/existing']));
});

test('says so when a change does not come online', async ({ page }) => {
	await page.clock.install();
	rebuilt = false;
	await connected(page);
	await page.getByRole('button', { name: /^Edit ?: Existing post/ }).click();
	await page.getByRole('button', { name: 'Save' }).click();
	const status = page.getByRole('status');
	await expect(status).toContainText('being rebuilt');
	await expect(async () => {
		await page.clock.runFor(30_000);
		await expect(status).toContainText('not online after five minutes', { timeout: 100 });
	}).toPass();
	await expect(status.getByRole('link')).toHaveAttribute('href', /\/test-repo\/actions$/);
});

test.describe('managing', () => {
	test('edits the details', async ({ page }) => {
		await connected(page);
		await page.getByRole('button', { name: /^Edit ?: Existing post/ }).click();
		await page.getByLabel('Title *').last().fill('Better title');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('status')).toContainText('Saved.');
		expect(github.messages).toEqual(['edit: existing']);
		expect(github.posts.items).toEqual([{ ...existing, title: 'Better title' }]);
	});

	test('replaces the PDF in one commit', async ({ page }) => {
		await connected(page);
		await page.getByRole('button', { name: /^Edit ?: Existing post/ }).click();
		await page.getByLabel('Replace PDF').setInputFiles(fixture('five-pages.pdf'));
		await expect(page.getByAltText('First page of five-pages.pdf')).toBeVisible();
		// Replacing the file must not overwrite the details.
		await expect(page.getByLabel('Title *').last()).toHaveValue('Existing post');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('status')).toContainText('Saved.');

		const pdf = `/pdfs/existing-${hash('five-pages.pdf')}.pdf`;
		expect(github.messages).toHaveLength(1);
		expect(github.posts.items[0]).toMatchObject({
			pdf,
			pages: 5,
			updated: expect.stringMatching(/^\d{4}-\d\d-\d\d$/)
		});
		expect(Object.keys(github.files).sort()).toEqual(['content/posts.json', `static${pdf}`]);
	});

	test('deletes only after typing the slug', async ({ page }) => {
		await connected(page);
		await page.getByRole('button', { name: /^Delete ?: Existing post/ }).click();
		const confirm = page.getByRole('button', { name: 'Delete for good' });
		await expect(confirm).toBeDisabled();
		await page.getByLabel('Type the slug').fill('existing');
		await confirm.click();
		await expect(page.getByRole('status')).toContainText('Deleted.');
		expect(github.messages).toEqual(['delete: existing']);
		expect(Object.keys(github.files)).toEqual(['content/posts.json']);
		await expect(page.getByText('Nothing published yet.')).toBeVisible();
	});
});

test('is hidden from search engines and not linked', async ({ page, request }) => {
	await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex,nofollow');
	expect(await (await request.get('/')).text()).not.toContain('/admin');
	expect(await (await request.get('/sitemap.xml')).text()).not.toContain('/admin');
	expect(readFileSync('static/_headers', 'utf8')).toMatch(/^\/admin\n {2}X-Robots-Tag: noindex/m);
});
