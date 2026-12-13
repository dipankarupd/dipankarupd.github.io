<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { PdfPages } from '#lib/pdf-pages.ts';
	import { loadPdfjs, openPdf } from '#lib/pdfjs.ts';
	import './pdf-text-layer.css';

	let {
		url,
		pages,
		ratio
	}: {
		url: string;
		/** Page count, so that space for every page is reserved before the PDF has loaded. */
		pages: number;
		/** Width / height of the first page. */
		ratio: number;
	} = $props();

	let actualPages = $state<number>();
	let status = $state<'loading' | 'ready' | 'error'>('loading');
	let container: HTMLElement;

	const count = $derived(actualPages ?? pages);

	onMount(() => {
		let stopped = false;
		let task: ReturnType<typeof openPdf> | undefined;
		let renderer: PdfPages | undefined;

		async function start() {
			const pdfjs = await loadPdfjs();
			if (stopped) return;
			task = openPdf(pdfjs, { url });
			const document = await task.promise;
			actualPages = document.numPages;
			await tick();
			if (stopped) return;
			const slots = [...container.querySelectorAll<HTMLElement>('.page')];
			renderer = new PdfPages(pdfjs, document, slots, () => (status = 'ready'));
		}

		start().catch((error) => {
			if (stopped) return;
			console.error(error);
			status = 'error';
		});

		return () => {
			stopped = true;
			renderer?.destroy();
			void task?.destroy();
		};
	});
</script>

<section aria-label="Document" bind:this={container}>
	{#if status === 'error'}
		<div class="message" role="alert">
			<p>Couldn't load this PDF.</p>
			<p><a class="prominent" href={url}>Open PDF directly</a></p>
		</div>
	{:else}
		<noscript>
			<!-- Without JavaScript the empty pages would never fill in. -->
			<style>
				.pdf-pages {
					display: none;
				}
			</style>
			<p class="message"><a class="prominent" href={url}>Open the PDF</a></p>
		</noscript>
		<div class="pdf-pages">
			{#each { length: count }, index (index)}
				<div
					class="page"
					role="group"
					aria-label="Page {index + 1} of {count}"
					style:aspect-ratio={ratio}
				>
					{#if index === 0 && status === 'loading'}
						<span class="loading">Loading…</span>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</section>

<style>
	section {
		padding: var(--space-5) var(--space-2);
		background: var(--reader-bg);
	}

	.page {
		position: relative;
		width: 100%;
		max-width: var(--col-reader);
		margin: 0 auto var(--space-4);
		/* Pages stay white in dark mode: inverting a PDF ruins its figures. */
		background: #fff;
		box-shadow: var(--page-edge);
	}

	.page:last-child {
		margin-bottom: 0;
	}

	.page :global(canvas) {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
	}

	.loading {
		position: absolute;
		inset: var(--space-6) 0 auto;
		color: #737373; /* always on white, so not a theme color */
		font-size: var(--fs-meta);
		text-align: center;
	}

	.message {
		padding-block: var(--space-7);
		text-align: center;
	}

	.prominent {
		display: inline-block;
		margin-top: var(--space-3);
		padding: 10px var(--space-4);
		border: 1px solid currentColor;
		border-radius: var(--radius);
		font-weight: 600;
		text-decoration: none;
	}
</style>
