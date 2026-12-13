<script lang="ts">
	import type { Site } from '#lib/schema.ts';
	import Icon from './icons/Icon.svelte';

	let { site }: { site: Pick<Site, 'footer' | 'showRssLink' | 'license'> } = $props();

	// The word "love" in the footer text is drawn as a heart.
	const parts = $derived(site.footer.split(/\blove\b/));
</script>

<footer>
	<p>
		{#each parts as part, index (index)}{#if index > 0}<Icon
					name="heart"
					size={12}
					label="love"
				/>{/if}{part}{/each}
		{#if site.showRssLink}
			<span aria-hidden="true">·</span>
			<a href="/rss.xml" data-sveltekit-reload>RSS</a>
		{/if}
	</p>
	{#if site.license}
		<p>{site.license}</p>
	{/if}
</footer>

<style>
	footer {
		padding: var(--space-8) var(--space-5) var(--space-6);
		color: var(--text-muted);
		font-size: var(--fs-meta);
		text-align: center;
	}

	footer :global(svg) {
		vertical-align: -1px;
	}

	a {
		display: inline-block;
		/* A large tap target without changing how the line looks. */
		margin: -12px -10px;
		padding: 12px 10px;
		color: inherit;
		text-decoration: none;
	}

	a:hover {
		color: var(--text);
		text-decoration: underline;
	}
</style>
