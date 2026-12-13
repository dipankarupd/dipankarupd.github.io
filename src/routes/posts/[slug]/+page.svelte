<script lang="ts">
	import { formatDate } from '#lib/format.ts';
	import ActionLink from '#lib/components/ActionLink.svelte';
	import PdfReader from '#lib/components/PdfReader.svelte';
	import Seo from '#lib/components/Seo.svelte';

	let { data } = $props();
	const site = $derived(data.site);
	const post = $derived(data.post);
	const author = $derived(site.fullName || site.name);
	const url = $derived(`${site.siteUrl}/posts/${post.slug}`);
	const pdfUrl = $derived(site.siteUrl + post.pdf);
</script>

<Seo
	{site}
	title="{post.title} · {site.name}"
	description={post.gist}
	path="/posts/{post.slug}"
	published={post.date}
	jsonLd={{
		'@type': 'ScholarlyArticle',
		headline: post.title,
		author: { '@type': 'Person', name: author, url: `${site.siteUrl}/` },
		datePublished: post.date,
		dateModified: post.updated ?? post.date,
		abstract: post.gist,
		url,
		encoding: { '@type': 'MediaObject', contentUrl: pdfUrl, encodingFormat: 'application/pdf' }
	}}
/>

<svelte:head>
	<!-- Read by Google Scholar. -->
	<meta name="citation_title" content={post.title} />
	<meta name="citation_author" content={author} />
	<meta name="citation_publication_date" content={post.date.replaceAll('-', '/')} />
	<meta name="citation_pdf_url" content={pdfUrl} />
</svelte:head>

<main>
	<header>
		<a class="back" href="/">← All writing</a>
		<p class="meta">
			<time datetime={post.date}>{formatDate(post.date)}</time>
			· {post.pages}
			{post.pages === 1 ? 'page' : 'pages'}
			{#if post.updated}
				· Updated <time datetime={post.updated}>{formatDate(post.updated)}</time>
			{/if}
		</p>
		<h1>{post.title}</h1>
		<p class="gist">{post.gist}</p>
		<div class="actions">
			<ActionLink href={post.pdf} icon="file" label="Open PDF" />
			<ActionLink href={post.pdf} icon="download" label="Download" download="{post.slug}.pdf" />
			{#if post.paperUrl}
				<ActionLink href={post.paperUrl} icon="external" label="Paper" />
			{/if}
		</div>
	</header>

	{#key post.pdf}
		<PdfReader url={post.pdf} pages={post.pages} ratio={data.ratio} />
	{/key}
</main>

<style>
	header {
		max-width: var(--col);
		margin-inline: auto;
		padding: var(--space-5) var(--space-5) var(--space-5);
	}

	.back {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		margin-bottom: var(--space-5);
		color: var(--text-secondary);
		font-size: var(--fs-small);
		text-decoration: none;
	}

	.back:hover {
		color: var(--text);
		text-decoration: underline;
	}

	h1 {
		margin-top: var(--space-1);
		font-size: var(--fs-name);
		text-wrap: balance;
	}

	.gist {
		margin-top: var(--space-3);
		color: var(--text-secondary);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		column-gap: var(--space-5);
		row-gap: var(--space-1);
		margin-top: var(--space-4);
	}
</style>
