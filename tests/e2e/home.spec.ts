import { expect, test, type Page } from '@playwright/test';

test('shows the profile, and only the links that are set', async ({ page }) => {
	await page.goto('/');
	await expect(page).toHaveTitle('Test Author · Cryptography notes');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Test Author');
	await expect(page.getByRole('img', { name: 'Photo of Test Author' })).toBeVisible();
	const links = page.locator('header').getByRole('link');
	await expect(links).toHaveText([/^\s*Scholar/, /^\s*GitHub/]);
	await expect(links.first()).toHaveAttribute('rel', 'noopener me');
	await expect(page.getByRole('contentinfo')).toHaveText(/^\s*Made with\s+by Test\s*$/);
	await expect(page.getByRole('img', { name: 'love' })).toBeVisible();
});

test('lists every post, newest first', async ({ page }) => {
	await page.goto('/');
	const rows = page.locator('main li');
	await expect(rows).toContainText(['Five pages', 'A hundred pages', 'One <page> & "quotes"']);
});

test('the whole row opens the post', async ({ page }) => {
	await page.goto('/');
	const row = page.locator('article', { hasText: 'Five pages' });
	const box = (await row.boundingBox())!;
	// The bottom right corner, far away from any text.
	await page.mouse.click(box.x + box.width - 5, box.y + box.height - 5);
	await expect(page).toHaveURL('/posts/five-pages');
});

test('"PDF" and "Paper" open in new tabs', async ({ page, context }) => {
	await context.route('https://example.com/**', (route) => route.fulfill({ body: 'paper' }));
	await page.goto('/');
	const row = page.locator('article', { hasText: 'One <page>' });

	for (const [name, url] of [
		[/^Paper/, 'https://example.com/paper'],
		[/^PDF/, /\/pdfs\/one-page-[0-9a-f]{8}\.pdf$/]
	] as const) {
		const link = row.getByRole('link', { name });
		await expect(link).toHaveAttribute('target', '_blank');
		await expect(link).toHaveAttribute('href', url);
	}
	const opened = page.waitForEvent('popup');
	await row.getByRole('link', { name: /^Paper/ }).click();
	await expect(await opened).toHaveURL('https://example.com/paper');
	await expect(page).toHaveURL('/');

	const noPaper = page.locator('article', { hasText: 'Five pages' });
	await expect(noPaper.getByRole('link', { name: /^Paper/ })).toHaveCount(0);
});

test('loads no script except for the theme button, so no pdf.js either', async ({ page }) => {
	const scripts: string[] = [];
	page.on('request', (request) => {
		if (request.resourceType() === 'script' || /pdf/.test(request.url()))
			scripts.push(request.url());
	});
	await page.goto('/', { waitUntil: 'networkidle' });
	expect(scripts).toEqual(['http://localhost:4174/theme.js']);
});

test('going back from a post restores the scroll position', async ({ page }) => {
	await page.setViewportSize({ width: 800, height: 400 });
	await page.goto('/');
	await page.getByRole('link', { name: 'A hundred pages', exact: true }).scrollIntoViewIfNeeded();
	const before = await page.evaluate(() => window.scrollY);
	expect(before).toBeGreaterThan(0);
	await page.getByRole('link', { name: 'A hundred pages', exact: true }).click();
	await expect(page.locator('canvas').first()).toBeVisible();
	await page.goBack();
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);
});

test('an unknown address shows the 404 page', async ({ page, request }) => {
	const response = await page.goto('/posts/nothing-here');
	expect(response?.status()).toBe(404);
	await expect(page.getByRole('heading')).toHaveText('Page not found');

	// What the host serves for unknown addresses, however deep they are.
	const html = await (await request.get('/404')).text();
	expect(html).toContain('href="/_app/');
	expect(html).not.toMatch(/(href|src)="\.{1,2}\//);
	await page.goto('/404');
	await expect(page.getByRole('link', { name: 'All writing' })).toBeVisible();
});

test.describe('on a phone', () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

	test('actions sit below the gist and are easy to tap', async ({ page }) => {
		await page.goto('/');
		const row = page.locator('article', { hasText: 'One <page>' });
		const gist = (await row.getByText('A single page.').boundingBox())!;
		const pdf = (await row.getByRole('link', { name: /^PDF/ }).boundingBox())!;
		const paper = (await row.getByRole('link', { name: /^Paper/ }).boundingBox())!;
		expect(pdf.y).toBeGreaterThanOrEqual(gist.y + gist.height);
		expect(paper.y).toBe(pdf.y);

		for (const path of ['/', '/posts/one-page']) {
			await page.goto(path);
			// Links inside sentences and the row titles (whose target is the row) are exempt.
			const targets = page.locator('a:not(p a):not(h2 a), footer a');
			for (const target of await targets.all()) {
				const box = (await target.boundingBox())!;
				const name = `${await target.textContent()} on ${path}`;
				expect(box.height, name).toBeGreaterThanOrEqual(44);
				expect(box.width, name).toBeGreaterThanOrEqual(44);
			}
			const overflow = await page.evaluate(
				() => document.documentElement.scrollWidth - window.innerWidth
			);
			expect(overflow).toBeLessThanOrEqual(0);
		}
	});
});

test.describe('light and dark mode', () => {
	const background = (page: Page) => page.locator('body');
	const light = 'rgb(255, 255, 255)';
	const dark = 'rgb(18, 18, 18)';
	const toggle = (page: Page) =>
		page.getByRole('button', { name: 'Switch between light and dark mode' });

	test('starts light, even if the system is dark', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'dark' });
		for (const path of ['/', '/posts/five-pages', '/admin', '/404']) {
			await page.goto(path);
			await expect(toggle(page)).toBeVisible();
			await expect(background(page)).toHaveCSS('background-color', light);
		}
	});

	test('the choice applies to every page and can be undone', async ({ page }) => {
		await page.goto('/');
		await toggle(page).click();
		await expect(background(page)).toHaveCSS('background-color', dark);

		await page.getByRole('link', { name: 'Five pages', exact: true }).click();
		await expect(page.locator('.page canvas').first()).toBeVisible();
		await expect(background(page)).toHaveCSS('background-color', dark);
		await expect(page.locator('.page').first()).toHaveCSS('background-color', light);

		await toggle(page).click();
		await expect(background(page)).toHaveCSS('background-color', light);
		await page.goBack();
		await expect(background(page)).toHaveCSS('background-color', light);
	});

	test('is dark before anything is drawn', async ({ page }) => {
		await page.addInitScript(() => localStorage.setItem('theme', 'dark'));
		await page.goto('/', { waitUntil: 'commit' });
		await page.waitForFunction(() => document.body);
		expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
	});
});
