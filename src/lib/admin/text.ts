/** Small text helpers for the admin forms. No browser or network access, so easy to test. */

/** `Reading the ML-KEM standard` → `reading-the-ml-kem-standard` */
export function slugify(text: string, maxLength = 80): string {
	const slug = text
		.normalize('NFKD')
		.replace(/\p{M}/gu, '') // accents
		.toLowerCase()
		.replace(/['’]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
	if (slug.length <= maxLength) return slug;
	const cut = slug.slice(0, maxLength + 1);
	return cut.slice(0, cut.lastIndexOf('-') > 0 ? cut.lastIndexOf('-') : maxLength);
}

/** Shortens text to at most `maxLength` characters without cutting a word in half. */
export function trimAtWord(text: string, maxLength: number): string {
	const clean = text.replace(/\s+/g, ' ').trim();
	if (clean.length <= maxLength) return clean;
	const cut = clean.slice(0, maxLength);
	// Cutting at a space leaves room for the ellipsis.
	const lastSpace = cut.lastIndexOf(' ');
	const kept = lastSpace > 0 ? cut.slice(0, lastSpace) : cut.slice(0, maxLength - 1);
	return kept.replace(/[\s,;:.–—-]+$/, '') + '…';
}

/** `post-quantum, lattices` → `['post-quantum', 'lattices']` */
export function parseTags(text: string): string[] | undefined {
	const tags = [...new Set(text.split(',').map((tag) => tag.trim().toLowerCase()))].filter(Boolean);
	return tags.length > 0 ? tags : undefined;
}

/** Today in the owner's time zone. `toISOString` would give yesterday on a Nepali morning. */
export function today(now = new Date()): string {
	const pad = (value: number) => String(value).padStart(2, '0');
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export async function sha256Hex(data: Uint8Array<ArrayBuffer>): Promise<string> {
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
	return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The name changes whenever the contents do, so PDFs can be cached forever. */
export function pdfPath(slug: string, sha256: string): string {
	return `/pdfs/${slug}-${sha256.slice(0, 8)}.pdf`;
}

export function isPdf(data: Uint8Array): boolean {
	return String.fromCharCode(...data.subarray(0, 5)) === '%PDF-';
}
