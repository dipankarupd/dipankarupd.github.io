<script lang="ts">
	import type { Site } from '#lib/schema.ts';
	import Icon from './icons/Icon.svelte';

	let { site }: { site: Pick<Site, 'footer' | 'license'> } = $props();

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
</style>
