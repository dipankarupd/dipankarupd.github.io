/**
 * Loads the site's content at build time. Because this is a server-only module, none of it
 * (nor zod) can end up in the JavaScript sent to readers.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import postsJson from '#content/posts.json';
import siteJson from '#content/site.json';
import { postsFileSchema, siteSchema, sortItems } from './schema.ts';

export const site = siteSchema.parse(siteJson);
export const posts = sortItems(postsFileSchema.parse(postsJson).items);

const ratios = new Map<string, Promise<number>>();

/**
 * The width/height ratio of a PDF's first page. Knowing it at build time lets the HTML reserve
 * exactly the right space, so the page does not jump when the reader starts (A4, Letter and
 * slides all have different shapes).
 */
export function firstPageRatio(pdf: string): Promise<number> {
	let ratio = ratios.get(pdf);
	if (!ratio) {
		ratio = readRatio(pdf);
		ratios.set(pdf, ratio);
	}
	return ratio;
}

async function readRatio(pdf: string): Promise<number> {
	const { getDocument, VerbosityLevel } = await import('pdfjs-dist/legacy/build/pdf.mjs');
	const file = path.join(process.env.SITE_ROOT ?? '.', 'static', pdf);
	const task = getDocument({
		data: new Uint8Array(await readFile(file)),
		verbosity: VerbosityLevel.ERRORS
	});
	try {
		const page = await (await task.promise).getPage(1);
		const { width, height } = page.getViewport({ scale: 1 });
		return Number((width / height).toFixed(5));
	} finally {
		await task.destroy();
	}
}
