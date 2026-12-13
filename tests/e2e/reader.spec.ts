import { expect, test, type Page } from '@playwright/test';

const pages = (page: Page) => page.locator('.page');
const canvases = (page: Page) => page.locator('.page canvas');

async function open(page: Page, slug: string) {
	await page.goto(`/posts/${slug}`);
	await expect(canvases(page).first()).toBeVisible();
	await expect(page.locator('.textLayer .endOfContent').first()).toBeAttached();
}

test('shows the post details and actions', async ({ page }) => {
	await page.goto('/posts/one-page');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('One <page> & "quotes"');
	await expect(page.locator('header .meta')).toHaveText(
		/Jan 10, 2026\s+· 1\s+page\s+· Updated\s+Feb 1, 2026/
	);
	await expect(page.getByRole('link', { name: /^Open PDF/ })).toHaveAttribute('target', '_blank');
	await expect(page.getByRole('link', { name: 'Download' })).toHaveAttribute(
		'download',
		'one-page.pdf'
	);
	await expect(page.getByRole('link', { name: /^Paper/ })).toBeVisible();
});

test('reserves every page but draws only the nearby ones', async ({ page }) => {
	await open(page, 'five-pages');
	await expect(pages(page)).toHaveCount(5);
	await page.waitForTimeout(500);
	const drawn = await canvases(page).count();
	expect(drawn).toBeGreaterThan(0);
	expect(drawn).toBeLessThan(5);

	await pages(page).last().scrollIntoViewIfNeeded();
	await expect(pages(page).last().locator('canvas')).toBeVisible();
});

test('nothing moves while the PDF loads', async ({ page, browserName }) => {
	test.skip(browserName !== 'chromium', 'only Chromium reports layout shifts');
	await page.addInitScript(() => {
		const shifts: number[] = [];
		Object.assign(window, { shifts });
		new PerformanceObserver((list) => {
			for (const entry of list.getEntries())
				shifts.push((entry as unknown as { value: number }).value);
		}).observe({ type: 'layout-shift', buffered: true });
	});
	await open(page, 'five-pages');
	const shifts = await page.evaluate(() => (window as unknown as { shifts: number[] }).shifts);
	expect(shifts.reduce((sum, value) => sum + value, 0)).toBeLessThan(0.01);
});

test('triple-clicking selects exactly one line', async ({ page }) => {
	await open(page, 'five-pages');
	const line = page.getByText('This is line 3 of page 1 in the test document.');
	await line.click({ clickCount: 3 });
	const selection = await page.evaluate(() => getSelection()!.toString());
	expect(selection.trim()).toBe('This is line 3 of page 1 in the test document.');
});

test('dragging selects the lines in between and nothing else', async ({ page }) => {
	await open(page, 'five-pages');
	const from = (await page.getByText('This is line 3 of page 1 ').boundingBox())!;
	const to = (await page.getByText('This is line 5 of page 1 ').boundingBox())!;
	await page.mouse.move(from.x + 1, from.y + from.height / 2);
	await page.mouse.down();
	await expect(page.locator('.textLayer.selecting')).toHaveCount(1);
	// Through the empty space to the right of the text, where selections tend to jump.
	await page.mouse.move(to.x + to.width + 80, to.y - 4, { steps: 8 });
	await page.mouse.move(to.x + to.width - 1, to.y + to.height / 2, { steps: 4 });
	await page.mouse.up();
	await expect(page.locator('.textLayer.selecting')).toHaveCount(0);
	const selection = await page.evaluate(() => getSelection()!.toString());
	expect(selection.match(/line \d+/g)).toEqual(['line 3', 'line 4', 'line 5']);
});

test('the text stays aligned with the page at every width', async ({ page }) => {
	async function expectAligned() {
		await expect(async () => {
			const difference = await page.evaluate(() => {
				const slot = document.querySelector('.page')!;
				const outer = slot.getBoundingClientRect();
				const inner = slot.querySelector('.textLayer')!.getBoundingClientRect();
				return Math.max(
					Math.abs(outer.x - inner.x),
					Math.abs(outer.y - inner.y),
					Math.abs(outer.width - inner.width),
					Math.abs(outer.height - inner.height)
				);
			});
			expect(difference).toBeLessThanOrEqual(1);

			// The fixture puts this line at x=72, and its baseline at y=700 on an A4 page.
			const offset = await page.evaluate(() => {
				const outer = document.querySelector('.page')!.getBoundingClientRect();
				const span = [...document.querySelectorAll('.textLayer span')].find((element) =>
					element.textContent!.startsWith('This is line 1 ')
				)!;
				const box = span.getBoundingClientRect();
				const scale = outer.width / 595.28;
				return {
					x: Math.abs(box.x - outer.x - 72 * scale),
					y: Math.abs(box.bottom - outer.y - (841.89 - 700) * scale)
				};
			});
			expect(offset.x).toBeLessThanOrEqual(1.5);
			expect(offset.y).toBeLessThanOrEqual(5);
		}).toPass({ timeout: 5000 });
	}

	await page.setViewportSize({ width: 900, height: 800 });
	await open(page, 'five-pages');
	await expectAligned();

	await page.setViewportSize({ width: 500, height: 800 });
	await expectAligned();
	// The canvas is redrawn for the new width, not just squeezed.
	const ratio = await page.evaluate(() => Math.min(devicePixelRatio, 2));
	await expect
		.poll(() =>
			canvases(page)
				.first()
				.evaluate((c: HTMLCanvasElement) => c.width / c.clientWidth)
		)
		.toBeCloseTo(ratio, 1);

	await page.setViewportSize({ width: 900, height: 800 });
	await expectAligned();
});

test('a long PDF never keeps more than 12 canvases', async ({ page }) => {
	test.setTimeout(90_000);
	await page.setViewportSize({ width: 390, height: 844 });
	await open(page, 'hundred-pages');
	await expect(pages(page)).toHaveCount(100);

	await page.evaluate(() => {
		const counts = { most: 0 };
		Object.assign(window, { counts });
		new MutationObserver(() => {
			counts.most = Math.max(counts.most, document.querySelectorAll('.page canvas').length);
		}).observe(document.querySelector('.pdf-pages')!, { childList: true, subtree: true });
	});

	const height = await page.evaluate(() => document.documentElement.scrollHeight);
	for (let y = 0; y < height; y += 600) {
		await page.evaluate((top) => window.scrollTo(0, top), y);
		await page.waitForTimeout(30);
	}
	await expect(pages(page).last().locator('canvas')).toBeVisible();
	// Two pixels allow for rounding over a hundred pages.
	const heightAfter = await page.evaluate(() => document.documentElement.scrollHeight);
	expect(Math.abs(heightAfter - height)).toBeLessThanOrEqual(2);

	// Page 1 was released on the way, and comes back.
	await expect(pages(page).first().locator('canvas')).toHaveCount(0);
	await page.evaluate(() => window.scrollTo(0, 0));
	await expect(pages(page).first().locator('canvas')).toBeVisible();

	const most = await page.evaluate(
		() => (window as unknown as { counts: { most: number } }).counts.most
	);
	expect(most).toBeLessThanOrEqual(12);
});

test('offers the file itself when the PDF cannot be loaded', async ({ page }) => {
	await page.route('**/pdfs/*.pdf', (route) => route.abort());
	await page.goto('/posts/five-pages');
	await expect(page.getByText("Couldn't load this PDF.")).toBeVisible();
	await expect(page.getByRole('link', { name: 'Open PDF directly' })).toHaveAttribute(
		'href',
		/^\/pdfs\/five-pages-/
	);
});

test('leaving the page cleans up', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
	for (let round = 0; round < 3; round++) {
		await page.goto('/posts/five-pages');
		if (round > 0) await expect(canvases(page).first()).toBeVisible();
		await page.getByRole('link', { name: 'All writing' }).click();
		await expect(page).toHaveURL('/');
		await expect.poll(() => page.workers().length).toBe(0);
	}
	expect(errors).toEqual([]);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('links to the PDF', async ({ page }) => {
		await page.goto('/posts/five-pages');
		await expect(page.getByRole('link', { name: 'Open the PDF' })).toBeVisible();
		await expect(pages(page).first()).toBeHidden();
	});
});
