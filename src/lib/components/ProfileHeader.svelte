<script lang="ts">
	import type { Site } from '#lib/schema.ts';
	import Icon from './icons/Icon.svelte';

	let { site }: { site: Pick<Site, 'name' | 'tagline' | 'links'> } = $props();

	const links = $derived(
		(
			[
				['scholar', 'Scholar', site.links.scholar],
				['linkedin', 'LinkedIn', site.links.linkedin],
				['github', 'GitHub', site.links.github]
			] as const
		).filter(([, , href]) => href)
	);
</script>

<header>
	<picture>
		<source srcset="/img/generated/profile-224.webp" type="image/webp" />
		<img
			src="/img/generated/profile-224.jpg"
			width="112"
			height="112"
			alt="Photo of {site.name}"
			fetchpriority="high"
		/>
	</picture>
	<h1>{site.name}</h1>
	<p>{site.tagline}</p>
	{#if links.length > 0}
		<ul>
			{#each links as [icon, label, href] (icon)}
				<li>
					<a {href} target="_blank" rel="noopener me">
						<Icon name={icon} />
						<span>{label}<span class="visually-hidden"> (opens in new tab)</span></span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</header>

<style>
	header {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		max-width: var(--col);
		margin-inline: auto;
		padding: var(--space-8) var(--space-5) var(--space-5);
		text-align: center;
	}

	img {
		display: block;
		border-radius: 50%;
		background: var(--border);
	}

	h1 {
		margin-top: var(--space-4);
		font-size: var(--fs-name);
	}

	p {
		margin-top: var(--space-2);
		color: var(--text-secondary);
		text-wrap: balance;
	}

	ul {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		column-gap: var(--space-5);
		margin-top: var(--space-2);
	}

	a {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		color: var(--text-secondary);
		font-size: var(--fs-meta);
		text-decoration: none;
	}

	a:hover {
		color: var(--text);
	}

	@media (min-width: 640px) {
		header {
			min-height: 30vh;
			padding-block: var(--space-7) var(--space-5);
		}
	}
</style>
