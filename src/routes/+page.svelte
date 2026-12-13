<script lang="ts">
	import PostRow from '#lib/components/PostRow.svelte';
	import ProfileHeader from '#lib/components/ProfileHeader.svelte';
	import Seo from '#lib/components/Seo.svelte';

	let { data } = $props();
	const site = $derived(data.site);
</script>

<Seo
	{site}
	title="{site.name} · Cryptography notes"
	description={site.tagline}
	path="/"
	jsonLd={{
		'@type': 'Person',
		name: site.fullName || site.name,
		description: site.tagline,
		url: `${site.siteUrl}/`,
		sameAs: Object.values(site.links).filter(Boolean)
	}}
/>

<ProfileHeader {site} />

<main>
	{#if data.posts.length > 0}
		<ol>
			{#each data.posts as post (post.slug)}
				<li><PostRow {post} /></li>
			{/each}
		</ol>
	{:else}
		<p class="empty">Nothing published yet.</p>
	{/if}
</main>

<style>
	main {
		max-width: var(--col);
		margin-inline: auto;
		padding-inline: var(--space-5);
	}

	li {
		border-top: 1px solid var(--border);
	}

	.empty {
		padding-block: var(--space-8);
		border-top: 1px solid var(--border);
		color: var(--text-muted);
		text-align: center;
	}
</style>
