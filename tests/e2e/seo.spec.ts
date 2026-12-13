import { expect, test } from '@playwright/test';

const site = 'https://test.example';

test('post pages describe themselves in plain HTML', async ({ request }) => {
	const html = await (await request.get('/posts/one-page')).text();
	const escaped = 'One &lt;page> &amp; &quot;quotes&quot;';
	expect(html).toContain('<title>One &lt;page> &amp; "quotes" · Test Author</title>');
	for (const tag of [
		'<meta name="description" content="A single page."',
		`<link rel="canonical" href="${site}/posts/one-page"`,
		`<meta property="og:title" content="${escaped} · Test Author"`,
		'<meta property="og:type" content="article"',
		`<meta property="og:image" content="${site}/img/og.png"`,
		'<meta property="article:published_time" content="2026-01-10"',
		`<meta name="citation_title" content="${escaped}"`,
		'<meta name="citation_author" content="Test Q. Author"',
		'<meta name="citation_publication_date" content="2026/01/10"'
	]) {
		expect(html).toContain(tag);
	}
	expect(html).toMatch(
		/citation_pdf_url" content="https:\/\/test\.example\/pdfs\/one-page-\w{8}\.pdf"/
	);

	const [, jsonLd] = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)!;
	expect(JSON.parse(jsonLd!)).toMatchObject({
		'@type': 'ScholarlyArticle',
		headline: 'One <page> & "quotes"',
		datePublished: '2026-01-10',
		dateModified: '2026-02-01'
	});
});

test('the home page identifies the author', async ({ request }) => {
	const html = await (await request.get('/')).text();
	const [, jsonLd] = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)!;
	expect(JSON.parse(jsonLd!)).toMatchObject({
		'@type': 'Person',
		name: 'Test Q. Author',
		sameAs: ['https://scholar.google.com/citations?user=test', 'https://github.com/test']
	});
	expect(html).toContain('type="application/rss+xml"');
	// The share image has to exist.
	expect((await request.get('/img/og.png')).headers()['content-type']).toBe('image/png');
});

test('feeds and robots.txt', async ({ page, request }) => {
	const rss = await (await request.get('/rss.xml')).text();
	const sitemap = await (await request.get('/sitemap.xml')).text();
	await page.goto('/');
	const parsed = await page.evaluate(
		([rss, sitemap]) => {
			const parse = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml');
			const texts = (doc: Document, selector: string) =>
				[...doc.querySelectorAll(selector)].map((element) => element.textContent);
			const feed = parse(rss!);
			const map = parse(sitemap!);
			return {
				errors: texts(feed, 'parsererror').length + texts(map, 'parsererror').length,
				titles: texts(feed, 'item > title'),
				links: texts(feed, 'item > link'),
				locations: texts(map, 'loc'),
				dates: texts(map, 'lastmod')
			};
		},
		[rss, sitemap]
	);
	expect(parsed.errors).toBe(0);
	expect(parsed.titles).toEqual(['Five pages', 'A hundred pages', 'One <page> & "quotes"']);
	expect(parsed.links[0]).toBe(`${site}/posts/five-pages`);
	expect(parsed.locations).toEqual([
		`${site}/`,
		`${site}/posts/five-pages`,
		`${site}/posts/hundred-pages`,
		`${site}/posts/one-page`
	]);
	expect(parsed.dates).toEqual(['2026-04-01', '2026-04-01', '2026-01-10', '2026-02-01']);

	const robots = await (await request.get('/robots.txt')).text();
	expect(robots).toContain('Disallow: /admin');
	expect(robots).toContain(`Sitemap: ${site}/sitemap.xml`);
});
