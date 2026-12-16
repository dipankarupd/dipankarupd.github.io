/**
 * Publishes to the site's repository through GitHub's API. Every change is exactly one commit, so
 * a PDF and its entry in posts.json always go live together.
 */
import { RequestError } from '@octokit/request-error';
import { Octokit } from '@octokit/rest';
import { postsFileSchema, type PostsFile, type Site } from '../schema.ts';
import { ChangeError, serialize, type Change } from './changes.ts';

const POSTS = 'content/posts.json';

export type Progress = 'Uploading PDF…' | 'Saving…';

export class GitHub {
	#octokit: Octokit;
	#repo: { owner: string; repo: string };
	#branch: string;

	constructor(token: string, repo: Site['repo']) {
		this.#repo = { owner: repo.owner, repo: repo.name };
		this.#branch = repo.branch;
		this.#octokit = new Octokit({
			auth: token,
			request: {
				// GitHub lets browsers reuse answers for a minute. A second publish within that minute
				// would then start from an outdated commit and fail.
				fetch: (url: string, options: RequestInit) => fetch(url, { ...options, cache: 'no-store' })
			},
			// Octokit logs failed requests by default. Nothing about them belongs in the console.
			log: { debug() {}, info() {}, warn() {}, error() {} }
		});
	}

	/** True only if the token can really write to the repository. */
	async canPublish(): Promise<boolean> {
		try {
			const { data } = await this.#octokit.rest.repos.get(this.#repo);
			if (data.permissions?.push !== true) return false;
			// `permissions` can describe the person rather than the token, so a read-only token may
			// get this far. Storing a tiny unreferenced blob needs the actual write permission and
			// changes nothing in the repository.
			await this.#octokit.rest.git.createBlob({ ...this.#repo, content: '', encoding: 'utf-8' });
			return true;
		} catch (error) {
			if ([401, 403, 404].includes(statusOf(error))) return false;
			throw explain(error);
		}
	}

	async readPosts(): Promise<PostsFile> {
		try {
			return await this.#readPostsAt(await this.#head());
		} catch (error) {
			throw explain(error);
		}
	}

	/** Commits a change and returns the new posts.json and the commit. */
	async commit(
		change: Change,
		onProgress: (step: Progress) => void
	): Promise<{ posts: PostsFile; commit: string }> {
		try {
			// Blobs are stored by content, so this one stays valid if the commit has to be retried.
			let uploadSha: string | undefined;
			for (let attempt = 1; ; attempt++) {
				onProgress('Saving…');
				const base = await this.#head();
				const { posts, remove } = change.apply(await this.#readPostsAt(base));

				if (change.upload && !uploadSha) {
					onProgress('Uploading PDF…');
					uploadSha = await this.#createBlob(await toBase64(change.upload.data), 'base64');
					onProgress('Saving…');
				}
				const files: { path: string; sha: string | null }[] = [
					{ path: POSTS, sha: await this.#createBlob(serialize(posts), 'utf-8') }
				];
				if (change.upload && uploadSha) files.push({ path: change.upload.path, sha: uploadSha });
				if (remove) files.push({ path: remove, sha: null });

				const commit = await this.#createCommit(base, change.message, files);
				if (await this.#moveBranch(commit)) return { posts, commit };
				if (attempt === 2) {
					throw new ChangeError(
						'The site changed while you were publishing. Reload and try again.'
					);
				}
			}
		} catch (error) {
			throw explain(error);
		}
	}

	async #head(): Promise<string> {
		const { data } = await this.#octokit.rest.git.getRef({
			...this.#repo,
			ref: `heads/${this.#branch}`
		});
		return data.object.sha;
	}

	async #readPostsAt(commit: string): Promise<PostsFile> {
		const { data } = await this.#octokit.rest.repos.getContent({
			...this.#repo,
			path: POSTS,
			ref: commit,
			mediaType: { format: 'raw+json' }
		});
		// In the raw format the response is the file itself.
		const result = postsFileSchema.safeParse(JSON.parse(data as unknown as string));
		if (!result.success) {
			throw new ChangeError(`${POSTS} in the repository has errors. Fix them on github.com first.`);
		}
		return result.data;
	}

	async #createBlob(content: string, encoding: 'base64' | 'utf-8'): Promise<string> {
		const { data } = await this.#octokit.rest.git.createBlob({ ...this.#repo, content, encoding });
		return data.sha;
	}

	async #createCommit(
		parent: string,
		message: string,
		files: { path: string; sha: string | null }[]
	): Promise<string> {
		const { git } = this.#octokit.rest;
		const { data: base } = await git.getCommit({ ...this.#repo, commit_sha: parent });
		const { data: tree } = await git.createTree({
			...this.#repo,
			base_tree: base.tree.sha,
			tree: files.map((file) => ({ ...file, mode: '100644' as const, type: 'blob' as const }))
		});
		const { data: commit } = await git.createCommit({
			...this.#repo,
			message,
			tree: tree.sha,
			parents: [parent]
		});
		return commit.sha;
	}

	/** Returns false if someone else moved the branch in the meantime. */
	async #moveBranch(commit: string): Promise<boolean> {
		try {
			await this.#octokit.rest.git.updateRef({
				...this.#repo,
				ref: `heads/${this.#branch}`,
				sha: commit,
				force: false
			});
			return true;
		} catch (error) {
			if ([409, 422].includes(statusOf(error))) return false;
			throw error;
		}
	}
}

/** The HTTP status of GitHub's answer, or 0 if there was none. */
function statusOf(error: unknown): number {
	return error instanceof RequestError && error.response ? error.status : 0;
}

/** Turns any failure into an error whose message can be shown to the owner. */
function explain(error: unknown): Error {
	if (error instanceof ChangeError) return error;
	switch (statusOf(error)) {
		case 0:
			return new Error('Could not reach GitHub. Check your connection and try again.');
		case 401:
			return new Error('GitHub no longer accepts this token. It may have expired.');
		case 403:
		case 429:
			return new Error('GitHub refused the request. Check the token, or wait a few minutes.');
		case 404:
			return new Error('The repository, its branch or content/posts.json was not found.');
		default:
			return new Error(`GitHub answered with an error (${statusOf(error)}). Try again.`);
	}
}

function toBase64(data: Uint8Array<ArrayBuffer>): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(new Blob([data]));
	});
}
