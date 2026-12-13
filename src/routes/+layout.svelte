<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import Footer from '#lib/components/Footer.svelte';

	let { data, children } = $props();
</script>

<svelte:head>
	<link rel="alternate" type="application/rss+xml" title={data.site.name} href="/rss.xml" />
</svelte:head>

{@render children()}

{#if page.route.id !== '/admin'}
	<Footer site={data.site} />
{/if}
