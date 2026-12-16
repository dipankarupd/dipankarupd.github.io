<script lang="ts">
	import { onMount } from 'svelte';
	import type { Change } from '#lib/admin/changes.ts';
	import { GitHub, type Progress } from '#lib/admin/github.ts';
	import ConnectForm from '#lib/admin/ConnectForm.svelte';
	import ManageList from '#lib/admin/ManageList.svelte';
	import PostEditor from '#lib/admin/PostEditor.svelte';
	import { waitUntilLive } from '#lib/admin/wait-until-live.ts';
	import type { PostsFile } from '#lib/schema.ts';
	import '#lib/admin/admin.css';

	// Session storage is emptied when the tab closes. The token is kept nowhere else.
	const TOKEN_KEY = 'github-token';

	let { data } = $props();
	const repoName = $derived(`${data.repo.owner}/${data.repo.name}`);

	let github = $state.raw<GitHub>();
	let posts = $state.raw<PostsFile>();
	let connecting = $state(true);
	let connectError = $state('');

	let progress = $state<Progress>();
	let result = $state<{ ok: boolean; text: string; url?: string }>();
	/** Stops watching for the previous change when there is a newer one. */
	let watching: AbortController | undefined;
	/** Changing this replaces the form with an empty one after a publish. */
	let formVersion = $state(0);

	const slugs = $derived(posts?.items.map(({ slug }) => slug) ?? []);

	onMount(async () => {
		const token = sessionStorage.getItem(TOKEN_KEY);
		if (token) await connect(token);
		connecting = false;
	});

	async function connect(token: string) {
		connecting = true;
		connectError = '';
		try {
			const client = new GitHub(token, data.repo);
			if (await client.canPublish()) {
				posts = await client.readPosts();
				github = client;
				sessionStorage.setItem(TOKEN_KEY, token);
			} else {
				sessionStorage.removeItem(TOKEN_KEY);
				connectError = "This token can't publish to the repository. Check its permissions.";
			}
		} catch (error) {
			connectError = (error as Error).message;
		}
		connecting = false;
	}

	function forgetToken() {
		sessionStorage.removeItem(TOKEN_KEY);
		watching?.abort();
		github = undefined;
		posts = undefined;
		result = undefined;
	}

	/** Returns whether the change was published. */
	async function publish(change: Change, done: string, slug?: string) {
		if (!github || progress) return false;
		result = undefined;
		try {
			const published = await github.commit(change, (step) => (progress = step));
			posts = published.posts;
			void showWhenLive(published.commit, done, slug);
			return true;
		} catch (error) {
			result = { ok: false, text: (error as Error).message };
			return false;
		} finally {
			progress = undefined;
		}
	}

	async function showWhenLive(commit: string, done: string, slug?: string) {
		watching?.abort();
		const { signal } = (watching = new AbortController());
		const path = slug ? `/posts/${slug}` : undefined;
		result = {
			ok: true,
			text: `${done} The site is being rebuilt, which takes a minute or two. This message changes when it is online.`
		};
		const live = await waitUntilLive(commit, path ? ['/', path] : ['/'], signal);
		if (signal.aborted) return;
		result = live
			? { ok: true, text: `${done} It is online now.`, url: data.site.siteUrl + (path ?? '/') }
			: {
					ok: false,
					text: `${done} But it is not online after five minutes. A red cross on this page means that the rebuild failed. Open it and choose "Re-run jobs".`,
					url: `https://github.com/${repoName}/actions`
				};
	}

	async function publishNew(change: Change, slug: string) {
		if (await publish(change, 'Published.', slug)) formVersion++;
	}
</script>

<svelte:head>
	<title>Publish</title>
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

<!-- Closing the tab in the middle of an upload asks for confirmation. -->
<svelte:window onbeforeunload={(event) => progress && event.preventDefault()} />

<main class="admin">
	{#if !github}
		<ConnectForm {repoName} busy={connecting} error={connectError} onconnect={connect} />
	{:else}
		<div class="bar">
			<strong>{repoName}</strong>
			<a href={data.site.siteUrl}>View site</a>
			<button type="button" onclick={forgetToken} disabled={!!progress}>Forget token</button>
		</div>

		<div class="status" role="status">
			{#if progress}
				<p class="panel">{progress}</p>
			{:else if result}
				<div class="panel" class:error={!result.ok}>
					<p class="text">{result.text}</p>
					{#if result.url}<p><a href={result.url}>{result.url}</a></p>{/if}
				</div>
			{/if}
		</div>

		<fieldset disabled={!!progress}>
			<h2>New post</h2>
			{#key formVersion}
				<PostEditor takenSlugs={slugs} onsave={publishNew} />
			{/key}

			<h2>Manage</h2>
			<ManageList
				posts={posts?.items ?? []}
				onsave={(change, slug) => publish(change, 'Saved.', slug)}
				ondelete={(change) => publish(change, 'Deleted.')}
			/>
		</fieldset>
	{/if}
</main>

<style>
	main {
		max-width: var(--col);
		margin-inline: auto;
		/* The top leaves room for the theme button. */
		padding: var(--space-8) var(--space-5);
	}

	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		padding-bottom: var(--space-4);
		border-bottom: 1px solid var(--border);
	}

	strong {
		margin-right: auto;
		font-weight: 600;
	}

	/* Stays in view, because publishing can be started from far down the page. */
	.status {
		position: sticky;
		top: 0;
		z-index: 2;
		background: var(--bg);
	}

	.text {
		white-space: pre-line;
	}

	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	h2 {
		margin: var(--space-6) 0 var(--space-3);
		font-size: var(--fs-title);
	}
</style>
