<script lang="ts">
	import type { Site } from '#lib/schema.ts';

	let {
		site,
		title,
		description,
		path,
		published,
		jsonLd
	}: {
		site: Pick<Site, 'name' | 'siteUrl'>;
		title: string;
		description: string;
		path: string;
		/** Set on articles only. */
		published?: string;
		jsonLd: Record<string, unknown>;
	} = $props();

	const url = $derived(site.siteUrl + path);
	const image = $derived(`${site.siteUrl}/img/og.png`);
	// Escaping "<" keeps any text in the data from closing the script element.
	const data = $derived(
		JSON.stringify({ '@context': 'https://schema.org', ...jsonLd }).replaceAll('<', '\\u003c')
	);
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={url} />
	<meta property="og:site_name" content={site.name} />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:type" content={published ? 'article' : 'website'} />
	<meta property="og:url" content={url} />
	<meta property="og:image" content={image} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	{#if published}
		<meta property="article:published_time" content={published} />
	{/if}
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={image} />
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- escaped above -->
	{@html `<script type="application/ld+json">${data}</` + 'script>'}
</svelte:head>
