/** Reads a PDF chosen in the admin page, entirely in the browser. */
import { isPdf, sha256Hex } from './text.ts';
import { loadPdfjs, openPdf } from '../pdfjs.ts';
import { MAX_PDF_BYTES } from '../schema.ts';
import { suggestGist, suggestTitle, type TextItem } from './extract.ts';

export interface PdfDetails {
	data: Uint8Array<ArrayBuffer>;
	sha256: string;
	pages: number;
	title: string;
	gist: string;
	/** Page 1 as a data: URL. */
	thumbnail: string;
}

const THUMBNAIL_WIDTH = 320; // shown at half this size

/** Throws an Error with a message that can be shown to the owner. */
export async function inspectPdf(file: File): Promise<PdfDetails> {
	if (file.size > MAX_PDF_BYTES) {
		const size = (file.size / 1024 / 1024).toFixed(1);
		throw new Error(`This file is ${size} MB. The limit is 20 MB.`);
	}
	const data = new Uint8Array(await file.arrayBuffer());
	if (!isPdf(data)) throw new Error('This file is not a PDF.');

	const pdfjs = await loadPdfjs();
	// pdf.js hands the bytes to its worker, which empties the original array, so it gets a copy.
	const task = openPdf(pdfjs, { data: data.slice() });
	try {
		const document = await task.promise;
		const [page, metadata, sha256] = await Promise.all([
			document.getPage(1),
			document.getMetadata(),
			sha256Hex(data)
		]);
		const content = await page.getTextContent();
		const items = content.items.filter((item) => 'str' in item) as TextItem[];

		const scale = THUMBNAIL_WIDTH / page.getViewport({ scale: 1 }).width;
		const viewport = page.getViewport({ scale });
		const canvas = window.document.createElement('canvas');
		canvas.width = viewport.width;
		canvas.height = viewport.height;
		await page.render({ canvas, viewport }).promise;

		return {
			data,
			sha256,
			pages: document.numPages,
			title: suggestTitle((metadata.info as { Title?: unknown }).Title, items),
			gist: suggestGist(items),
			thumbnail: canvas.toDataURL('image/png')
		};
	} catch (error) {
		throw new Error('This PDF could not be read. It may be damaged or password-protected.', {
			cause: error
		});
	} finally {
		await task.destroy();
	}
}
