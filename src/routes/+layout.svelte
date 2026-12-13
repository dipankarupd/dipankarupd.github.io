<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import Footer from '#lib/components/Footer.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';

	let { data, children } = $props();
</script>

<svelte:head>
	<link rel="alternate" type="application/rss+xml" title={data.site.name} href="/rss.xml" />
</svelte:head>

<ThemeToggle />

{@render children()}

{#if page.route.id !== '/admin'}
	<Footer site={data.site} />
{/if}
