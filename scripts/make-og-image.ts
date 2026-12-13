/**
 * Draws static/img/og.png, the picture shown when a page is shared. Run `npm run og` after
 * changing the name or tagline in content/site.json. Uses the browser installed for the tests.
 */
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { siteSchema } from '../src/lib/schema.ts';
import { escapeXml } from '../src/lib/xml.ts';

const site = siteSchema.parse(JSON.parse(readFileSync('content/site.json', 'utf8')));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`
	<style>
		body { margin: 0; height: 630px; display: flex; flex-direction: column; justify-content: center;
			padding: 0 110px; box-sizing: border-box; background: #fff; color: #1a1a1a;
			font-family: system-ui, sans-serif; border-bottom: 16px solid #2b59c3; }
		h1 { margin: 0 0 24px; font-size: 92px; font-weight: 600; }
		p { margin: 0; font-size: 42px; line-height: 1.4; color: #5f5f5f; text-wrap: balance; }
	</style>
	<h1>${escapeXml(site.name)}</h1>
	<p>${escapeXml(site.tagline)}</p>
`);
await page.screenshot({ path: 'static/img/og.png' });
await browser.close();
