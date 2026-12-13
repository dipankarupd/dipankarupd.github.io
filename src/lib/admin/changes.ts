/**
 * Every way the admin page can change the site, as plain functions from the current posts.json to
 * a new one plus the PDF files to add and remove. `GitHub.commit` turns a change into one commit.
 */
import {
	describeIssues,
	postsFileSchema,
	sortItems,
	type Post,
	type PostsFile
} from '../schema.ts';
import { pdfPath } from './text.ts';

/** A problem the owner can fix, with a message made to be shown. */
export class ChangeError extends Error {}

export interface UploadedPdf {
	data: Uint8Array<ArrayBuffer>;
	sha256: string;
	pages: number;
}

export interface Change {
	message: string;
	/** Added before the change is committed. */
	upload?: { path: string; data: Uint8Array<ArrayBuffer> };
	/** Receives the latest posts.json, which may be newer than what the page shows. */
	apply(current: PostsFile): { posts: PostsFile; remove?: string };
}

export type PostFields = Pick<Post, 'title' | 'date' | 'gist' | 'paperUrl' | 'tags'>;

/** Where a file served at `/pdfs/x.pdf` lives in the repository. */
const inRepository = (path: string) => `static${path}`;

function pdfFields(slug: string, pdf: UploadedPdf) {
	return { pdf: pdfPath(slug, pdf.sha256), pdfBytes: pdf.data.length, pages: pdf.pages };
}

export function addPost(slug: string, fields: PostFields, pdf: UploadedPdf): Change {
	const file = pdfFields(slug, pdf);
	return {
		message: `publish: ${slug}`,
		upload: { path: inRepository(file.pdf), data: pdf.data },
		apply: (current) => ({
			posts: add(current, {
				slug,
				title: fields.title,
				date: fields.date,
				updated: null,
				gist: fields.gist,
				...file,
				paperUrl: fields.paperUrl,
				tags: fields.tags
			})
		})
	};
}

/** Changes a post's details and, when a PDF is given, replaces the file. */
export function editPost(
	slug: string,
	fields: PostFields,
	replacement?: { pdf: UploadedPdf; on: string }
): Change {
	const file = replacement && pdfFields(slug, replacement.pdf);
	return {
		message: `edit: ${slug}`,
		upload: file && { path: inRepository(file.pdf), data: replacement.pdf.data },
		apply(current) {
			const old = find(current, slug);
			const post: Post = { ...old, ...fields };
			if (file) {
				Object.assign(post, file);
				// A post dated in the future has not been published yet, so it has no update date.
				post.updated = replacement.on >= fields.date ? replacement.on : null;
			}
			const posts = replace(current, slug, post);
			return { posts, remove: unused(posts, old.pdf) };
		}
	};
}

export function deletePost(slug: string): Change {
	return {
		message: `delete: ${slug}`,
		apply(current) {
			const old = find(current, slug);
			const posts = check({
				...current,
				items: current.items.filter((item) => item.slug !== slug)
			});
			return { posts, remove: unused(posts, old.pdf) };
		}
	};
}

export function serialize(posts: PostsFile): string {
	return JSON.stringify(posts, null, 2) + '\n';
}

/** The form fields that the shared schema rejects, e.g. `{ gist: 'is required' }`. */
export function fieldErrors(item: unknown): Record<string, string> {
	const result = postsFileSchema.safeParse({ version: 1, items: [item] });
	const errors: Record<string, string> = {};
	for (const { path, message } of result.error?.issues ?? []) {
		errors[String(path[2])] ??= message;
	}
	return errors;
}

function add(current: PostsFile, item: Post): PostsFile {
	if (current.items.some(({ slug }) => slug === item.slug)) {
		throw new ChangeError(`The slug "${item.slug}" is already in use.`);
	}
	return check({ ...current, items: [...current.items, item] });
}

function replace(current: PostsFile, slug: string, item: Post): PostsFile {
	return check({ ...current, items: current.items.map((old) => (old.slug === slug ? item : old)) });
}

function find(current: PostsFile, slug: string): Post {
	const item = current.items.find((candidate) => candidate.slug === slug);
	if (!item) throw new ChangeError(`"${slug}" no longer exists. Reload the page.`);
	return item;
}

function unused(posts: PostsFile, pdf: string): string | undefined {
	const used = posts.items.some((item) => item.pdf === pdf);
	return used ? undefined : inRepository(pdf);
}

function check(posts: PostsFile): PostsFile {
	const sorted = { ...posts, items: sortItems(posts.items) };
	const result = postsFileSchema.safeParse(sorted);
	if (!result.success) throw new ChangeError(describeIssues(result.error, sorted).join('\n'));
	return result.data;
}
