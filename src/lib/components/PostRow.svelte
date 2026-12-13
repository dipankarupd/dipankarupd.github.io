<script lang="ts">
	import { formatDate } from '#lib/format.ts';
	import type { Post } from '#lib/schema.ts';
	import ActionLink from './ActionLink.svelte';

	let { post }: { post: Pick<Post, 'slug' | 'title' | 'date' | 'gist' | 'pdf' | 'paperUrl'> } =
		$props();
</script>

<article>
	<div class="content">
		<p class="meta"><time datetime={post.date}>{formatDate(post.date)}</time></p>
		<h2><a href="/posts/{post.slug}">{post.title}</a></h2>
		<p class="gist">{post.gist}</p>
	</div>
	<div class="actions">
		<ActionLink href={post.pdf} icon="file" label="PDF" context={post.title} />
		{#if post.paperUrl}
			<ActionLink href={post.paperUrl} icon="external" label="Paper" context={post.title} />
		{/if}
	</div>
</article>

<style>
	article {
		position: relative;
		display: flex;
		gap: var(--space-5);
		/* The hover background reaches a little past the text column. */
		margin-inline: calc(-1 * var(--space-4));
		padding: var(--space-5) var(--space-4);
		transition: background-color 120ms;
	}

	.content {
		flex: 1;
		min-width: 0;
	}

	h2 {
		margin-top: var(--space-1);
		font-size: var(--fs-title);
	}

	h2 a {
		color: var(--text);
		text-decoration: none;
	}

	/* Stretched link: the title link covers the whole row, and the actions sit above it. */
	h2 a::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	.gist {
		display: -webkit-box;
		margin-top: var(--space-2);
		overflow: hidden;
		color: var(--text-secondary);
		font-size: var(--fs-small);
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
	}

	.actions {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		align-self: flex-start;
		gap: var(--space-2);
	}

	@media (hover: hover) {
		article:hover {
			background: var(--row-hover);
		}

		article:hover h2 a {
			text-decoration: underline;
		}

		/* The muted gray would drop below 4.5:1 on the hover background. */
		article:hover .meta {
			color: var(--text-secondary);
		}
	}

	@media (max-width: 639.98px) {
		article {
			flex-direction: column;
			gap: var(--space-1);
			padding-bottom: var(--space-3);
		}

		.actions {
			flex-direction: row;
			gap: var(--space-5);
		}
	}
</style>
