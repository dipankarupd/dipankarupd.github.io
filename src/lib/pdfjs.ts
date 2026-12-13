/**
 * The only place pdf.js is loaded from. It is a dynamic import, so pdf.js and its worker are
 * fetched only by the pages that call this, and never while prerendering.
 */
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export type Pdfjs = typeof import('pdfjs-dist');

export async function loadPdfjs(): Promise<Pdfjs> {
	const pdfjs = await import('pdfjs-dist');
	pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
	return pdfjs;
}

/** Call `destroy()` on the returned task when done, to free the document and its worker. */
export function openPdf(pdfjs: Pdfjs, source: { url: string } | { data: Uint8Array }) {
	// Copied here by scripts/prepare-assets.ts. Fetched only when a PDF needs them.
	const support = `/pdfjs/${pdfjs.version}`;
	return pdfjs.getDocument({
		...source,
		cMapUrl: `${support}/cmaps/`,
		standardFontDataUrl: `${support}/standard_fonts/`,
		wasmUrl: `${support}/wasm/`,
		iccUrl: `${support}/iccs/`
	});
}
