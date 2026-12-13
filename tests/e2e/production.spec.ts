/**
 * `vite preview` does not apply static/_headers, but Cloudflare Pages does. These tests add the
 * headers themselves, because a policy that is too strict would only show up after deploying.
 */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

function globalHeaders(): Record<string, string> {
	const [, block] = /^\/\*\n((?: {2}.*\n)+)/m.exec(readFileSync('static/_headers', 'utf8'))!;
	return Object.fromEntries(
		block!
			.trim()
			.split('\n')
			.map((line) => {
				const [name, ...value] = line.trim().split(': ');
				return [name!.toLowerCase(), value.join(': ')];
			})
	);
}

async function withHeaders(page: Page) {
	const problems: string[] = [];
	page.on('console', (message) => {
		if (/content.security.policy|refused/i.test(message.text())) problems.push(message.text());
	});
	page.on('pageerror', (error) => problems.push(error.message));
	await page.route('http://localhost:4174/**', async (route) => {
		const response = await route.fetch();
		await route.fulfill({ response, headers: { ...response.headers(), ...globalHeaders() } });
	});
	return problems;
}

test('has the required security headers', () => {
	const headers = globalHeaders();
	expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
	expect(headers['x-content-type-options']).toBe('nosniff');
	expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
	expect(headers['permissions-policy']).toBe('camera=(), microphone=(), geolocation=()');
});

test('every page works under the production policy', async ({ page }) => {
	const problems = await withHeaders(page);
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await page.goto('/posts/five-pages');
	await expect(page.locator('.page canvas').first()).toBeVisible();
	await expect(page.locator('.textLayer .endOfContent').first()).toBeAttached();
	await page.goto('/admin');
	await expect(page.getByLabel('GitHub token')).toBeVisible();
	expect(problems).toEqual([]);
});

test('the policy blocks injected scripts', async ({ page }) => {
	await page.goto('/posts/five-pages');
	const ran = await page.evaluate(async () => {
		const script = document.createElement('script');
		script.textContent = 'window.injected = true';
		document.head.append(script);
		return 'injected' in window;
	});
	expect(ran).toBe(false);
});
