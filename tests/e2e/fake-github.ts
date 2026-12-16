import type { Page } from '@playwright/test';
import type { PostsFile } from '../../src/lib/schema.ts';

type Tree = Record<string, string>; // path → blob

/** Just enough of GitHub's API to publish to, with real branch, commit and tree behavior. */
export class FakeGitHub {
	token = 'good-token';
	canWrite = true;
	/** What the repository claims, which for real read-only tokens can still be true. */
	claimsPush = true;
	/** How many times another commit arrives just before ours is accepted. */
	interruptions = 0;

	/** Every request after connecting, e.g. "POST git/blobs". */
	calls: string[] = [];
	messages: string[] = [];
	#blobs = new Map<string, string>();
	#trees = new Map<string, Tree>();
	#commits = new Map<string, { tree: string; parent?: string }>();
	#head: string;
	#ids = 0;

	constructor(posts: PostsFile) {
		const files: Tree = { 'content/posts.json': this.#blob(JSON.stringify(posts)) };
		for (const item of posts.items) {
			files[`static${item.pdf}`] = this.#blob('old pdf');
		}
		this.#head = this.#commit(files);
	}

	get head(): string {
		return this.#head;
	}

	get files(): Tree {
		return this.#trees.get(this.#commits.get(this.#head)!.tree)!;
	}

	get posts(): PostsFile {
		return JSON.parse(this.read('content/posts.json'));
	}

	read(path: string): string {
		return this.#blobs.get(this.files[path]!)!;
	}

	async install(page: Page) {
		await page.route('https://api.github.com/**', async (route) => {
			const request = route.request();
			const cors = {
				'access-control-allow-origin': '*',
				'access-control-allow-headers': '*, authorization',
				'access-control-allow-methods': '*'
			};
			if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });

			const path = decodeURIComponent(new URL(request.url()).pathname);
			const resource = path.replace('/repos/test-owner/test-repo', '').replace(/^\//, '');
			const authorized = request.headers().authorization === `token ${this.token}`;
			const [status, body, type = 'application/json; charset=utf-8'] = authorized
				? this.#answer(request.method(), resource, request.postDataJSON())
				: [401, { message: 'Bad credentials' }];
			await route.fulfill({
				status,
				headers: { ...cors, 'content-type': type },
				body: typeof body === 'string' ? body : JSON.stringify(body)
			});
		});
	}

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	#answer(method: string, resource: string, body: any): [number, unknown, string?] {
		this.calls.push(`${method} ${resource}`.trim());
		if (method !== 'GET' && !this.canWrite) return [403, { message: 'Resource not accessible' }];

		if (resource === '') return [200, { permissions: { push: this.claimsPush } }];
		if (resource === 'git/ref/heads/main') return [200, { object: { sha: this.#head } }];
		if (resource === 'contents/content/posts.json') {
			const type = 'application/vnd.github.raw+json; charset=utf-8';
			return [200, this.read('content/posts.json'), type];
		}
		if (method === 'GET' && resource.startsWith('git/commits/')) {
			return [200, { tree: { sha: this.#commits.get(resource.split('/')[2]!)!.tree } }];
		}
		if (resource === 'git/blobs') {
			const content =
				body.encoding === 'base64'
					? Buffer.from(body.content, 'base64').toString('latin1')
					: body.content;
			return [201, { sha: this.#blob(content) }];
		}
		if (resource === 'git/trees') {
			const files = { ...this.#trees.get(body.base_tree) };
			for (const { path, sha } of body.tree) {
				if (sha !== null) files[path] = sha;
				else if (path in files) delete files[path];
				else return [422, { message: 'GitRPC::BadObjectState' }];
			}
			return [201, { sha: this.#tree(files) }];
		}
		if (method === 'POST' && resource === 'git/commits') {
			const sha = this.#id('commit');
			this.#commits.set(sha, { tree: body.tree, parent: body.parents[0] });
			this.messages.push(body.message);
			return [201, { sha }];
		}
		if (method === 'PATCH' && resource === 'git/refs/heads/main') {
			if (this.interruptions > 0) {
				this.interruptions--;
				const posts = this.posts;
				posts.items.push({ ...posts.items[0]!, slug: `interruption-${this.interruptions}` });
				this.#head = this.#commit({
					...this.files,
					'content/posts.json': this.#blob(JSON.stringify(posts))
				});
			}
			if (body.force !== false || this.#commits.get(body.sha)?.parent !== this.#head) {
				return [422, { message: 'Update is not a fast forward' }];
			}
			this.#head = body.sha;
			return [200, { object: { sha: body.sha } }];
		}
		return [404, { message: 'Not Found' }];
	}

	#id(kind: string) {
		return `${kind}-${++this.#ids}`;
	}

	#blob(content: string) {
		const sha = this.#id('blob');
		this.#blobs.set(sha, content);
		return sha;
	}

	#tree(files: Tree) {
		const sha = this.#id('tree');
		this.#trees.set(sha, files);
		return sha;
	}

	#commit(files: Tree) {
		const sha = this.#id('commit');
		this.#commits.set(sha, { tree: this.#tree(files), parent: this.#head });
		return sha;
	}
}
