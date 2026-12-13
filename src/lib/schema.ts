/**
 * The content model, shared by the build-time validator and the admin page so that both
 * enforce exactly the same rules.
 */
import { z } from 'zod';

export const MAX_PDF_BYTES = 20 * 1024 * 1024;
export const MAX_TITLE = 140;
export const MAX_GIST = 300;

const slug = z
	.string()
	.min(3, 'must be at least 3 characters')
	.max(80, 'must be at most 80 characters')
	.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'must be lowercase letters, digits and single hyphens');

const isoDate = z.iso.date('must be a real date written as YYYY-MM-DD');

const requiredText = (max: number) =>
	z
		.string()
		.max(max, `must be at most ${max} characters`)
		.refine((value) => value.trim().length > 0, 'is required');

const httpsUrl = z.url({ protocol: /^https$/, error: 'must be a valid https:// URL' });

const postSchema = z
	.strictObject({
		slug,
		title: requiredText(MAX_TITLE),
		date: isoDate,
		updated: isoDate.nullable().default(null),
		gist: requiredText(MAX_GIST),
		pdf: z
			.string()
			.regex(/^\/pdfs\/[A-Za-z0-9][A-Za-z0-9._-]*\.pdf$/, 'must look like /pdfs/<name>.pdf'),
		pdfBytes: z.int().positive('must be a positive whole number'),
		pages: z.int().positive('must be a positive whole number'),
		paperUrl: httpsUrl.nullable().default(null),
		tags: z
			.array(
				z.string().regex(/^[a-z0-9-]{1,30}$/, 'must be 1–30 lowercase letters, digits or hyphens')
			)
			.max(5, 'must have at most 5 tags')
			.optional()
	})
	.refine((post) => post.updated === null || post.updated >= post.date, {
		path: ['updated'],
		message: 'must not be earlier than the date'
	});

export const postsFileSchema = z
	.strictObject({
		version: z.literal(1, 'must equal 1'),
		items: z.array(postSchema)
	})
	.superRefine((file, context) => {
		const firstUse = new Map<string, number>();
		file.items.forEach((item, index) => {
			const earlier = firstUse.get(item.slug);
			if (earlier === undefined) firstUse.set(item.slug, index);
			else
				context.addIssue({
					code: 'custom',
					path: ['items', index, 'slug'],
					message: `"${item.slug}" is already used by item ${earlier + 1}`
				});
		});
	});

const optionalLink = z.union([z.literal(''), httpsUrl]).optional();

export const siteSchema = z.strictObject({
	name: requiredText(80),
	/** Full name for citation metadata. Falls back to `name`. */
	fullName: z.string().optional(),
	tagline: requiredText(200),
	photo: z.string().regex(/^\/img\/[A-Za-z0-9._-]+$/, 'must be a file in /img/'),
	siteUrl: httpsUrl.refine((url) => !url.endsWith('/'), 'must not end with a slash'),
	links: z.strictObject({ scholar: optionalLink, linkedin: optionalLink, github: optionalLink }),
	footer: requiredText(120),
	showRssLink: z.boolean().default(true),
	/** One line such as "CC BY 4.0", shown in the footer and the RSS feed. */
	license: z.string().optional(),
	/** The GitHub repository that the admin page publishes to. */
	repo: z.strictObject({
		owner: requiredText(100),
		name: requiredText(100),
		branch: z.string().default('main')
	})
});

export type Post = z.infer<typeof postSchema>;
export type PostsFile = z.infer<typeof postsFileSchema>;
export type Site = z.infer<typeof siteSchema>;

/** Newest first, then by slug, so that the order never depends on the order in the file. */
export function sortItems<T extends { date: string; slug: string }>(items: readonly T[]): T[] {
	return [...items].sort((a, b) =>
		a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0
	);
}

/** Turns zod's issues into lines that name the item and the field, e.g. `item 2 "my-post": gist is required`. */
export function describeIssues(error: z.ZodError, input: unknown): string[] {
	const items = (input as { items?: { slug?: unknown }[] } | null)?.items;
	return error.issues.map((issue) => {
		const [root, index, ...rest] = issue.path;
		if (root === 'items' && typeof index === 'number') {
			const itemSlug = Array.isArray(items) ? items[index]?.slug : undefined;
			const name = typeof itemSlug === 'string' ? ` "${itemSlug}"` : '';
			return `item ${index + 1}${name}: ${rest.join('.')} ${issue.message}`.replace(/ {2,}/g, ' ');
		}
		return `${issue.path.join('.')} ${issue.message}`.trim();
	});
}
