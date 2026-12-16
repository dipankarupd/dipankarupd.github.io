<script lang="ts">
	import { formatDate } from '#lib/format.ts';
	import type { Post } from '#lib/schema.ts';
	import { deletePost, type Change } from './changes.ts';
	import PostEditor from './PostEditor.svelte';

	let {
		posts,
		onsave,
		ondelete
	}: {
		posts: Post[];
		onsave: (change: Change, slug: string) => Promise<boolean>;
		ondelete: (change: Change) => Promise<boolean>;
	} = $props();

	let open = $state<{ slug: string; action: 'edit' | 'delete' }>();
	let typedSlug = $state('');

	function toggle(slug: string, action: 'edit' | 'delete') {
		typedSlug = '';
		open = open?.slug === slug && open.action === action ? undefined : { slug, action };
	}

	const close = () => (open = undefined);

	async function save(change: Change, slug: string) {
		if (await onsave(change, slug)) close();
	}

	async function remove(event: SubmitEvent, slug: string) {
		event.preventDefault();
		if (typedSlug === slug && (await ondelete(deletePost(slug)))) close();
	}
</script>

{#if posts.length === 0}
	<p class="hint">Nothing published yet.</p>
{/if}

<ul>
	{#each posts as post (post.slug)}
		{@const action = open?.slug === post.slug ? open.action : undefined}
		<li>
			<div class="row">
				<div class="summary">
					<p class="meta">{formatDate(post.date)}</p>
					<p class="name">{post.title}</p>
				</div>
				<button
					type="button"
					aria-expanded={action === 'edit'}
					onclick={() => toggle(post.slug, 'edit')}
				>
					Edit<span class="visually-hidden">: {post.title}</span>
				</button>
				<button
					type="button"
					aria-expanded={action === 'delete'}
					onclick={() => toggle(post.slug, 'delete')}
				>
					Delete<span class="visually-hidden">: {post.title}</span>
				</button>
			</div>

			{#if action === 'edit'}
				<div class="panel"><PostEditor {post} onsave={save} oncancel={close} /></div>
			{:else if action === 'delete'}
				<form class="panel" onsubmit={(event) => remove(event, post.slug)}>
					<label>
						Type the slug to delete this post
						<span class="hint">{post.slug}</span>
						<input bind:value={typedSlug} autocomplete="off" />
					</label>
					<div class="buttons">
						<button class="primary" disabled={typedSlug !== post.slug}>Delete for good</button>
						<button type="button" onclick={close}>Cancel</button>
					</div>
				</form>
			{/if}
		</li>
	{/each}
</ul>

<style>
	li {
		padding-block: var(--space-3);
		border-top: 1px solid var(--border);
	}

	.row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.summary {
		flex: 1;
		min-width: 0;
	}

	.name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.panel {
		border-color: var(--border);
	}
</style>
