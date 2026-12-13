<svelte:head>
	<title>Page not found</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main>
	<h1>Page not found</h1>
	<p>There is nothing at this address.</p>
	<p><a href="/">← All writing</a></p>
</main>

<style>
	main {
		max-width: var(--col);
		margin-inline: auto;
		padding: calc(2 * var(--space-8)) var(--space-5) 0;
		text-align: center;
	}

	h1 {
		font-size: var(--fs-name);
	}

	p {
		margin-top: var(--space-3);
		color: var(--text-secondary);
	}

	a {
		display: inline-block;
		padding-block: var(--space-2);
	}
</style>
