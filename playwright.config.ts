import { defineConfig, devices } from '@playwright/test';

const env = { SITE_ROOT: '.test-site' };

export default defineConfig({
	testDir: 'tests/e2e',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
	use: { baseURL: 'http://localhost:4174', trace: 'retain-on-failure' },
	projects: [
		{ name: 'chromium', use: devices['Desktop Chrome'] },
		// Safari is where PDF readers usually break, so the reader is tested there too.
		{ name: 'webkit', use: devices['Desktop Safari'], testMatch: /(reader|production)\.spec/ }
	],
	webServer: {
		command:
			'tsx tests/e2e/prepare-site.ts && npm run build && vite preview --port 4174 --strictPort',
		url: 'http://localhost:4174',
		env,
		timeout: 120_000
	}
});
