<script lang="ts">
	import { inspectPdf, type PdfDetails } from './inspect-pdf.ts';

	let { label, onpick }: { label: string; onpick: (details: PdfDetails | undefined) => void } =
		$props();

	let name = $state('');
	let details = $state.raw<PdfDetails>();
	let reading = $state(false);
	let error = $state('');
	let dragging = $state(false);
	let latest: File | undefined;

	async function pick(file: File | undefined) {
		if (!file) return;
		latest = file;
		name = file.name;
		error = '';
		details = undefined;
		reading = true;
		onpick(undefined);
		try {
			const found = await inspectPdf(file);
			if (latest !== file) return; // another file was chosen in the meantime
			details = found;
			onpick(found);
		} catch (problem) {
			if (latest !== file) return;
			error = (problem as Error).message;
		}
		reading = false;
	}

	function drop(event: DragEvent) {
		event.preventDefault();
		dragging = false;
		void pick(event.dataTransfer?.files[0]);
	}
</script>

<label
	class="zone"
	class:dragging
	ondragover={(event) => {
		event.preventDefault();
		dragging = true;
	}}
	ondragleave={() => (dragging = false)}
	ondrop={drop}
>
	{#if details}
		<img src={details.thumbnail} width="160" alt="First page of {name}" />
	{/if}
	<span>
		{label}
		<span class="hint">
			{#if reading}
				Reading {name}…
			{:else if details}
				{name} · {details.pages}
				{details.pages === 1 ? 'page' : 'pages'}
			{:else}
				Drop a PDF here or click to choose one. Up to 20 MB.
			{/if}
		</span>
	</span>
	<input
		class="visually-hidden"
		type="file"
		accept="application/pdf,.pdf"
		onchange={(event) => {
			void pick(event.currentTarget.files?.[0]);
			event.currentTarget.value = ''; // so that the same file can be chosen again
		}}
	/>
</label>
{#if error}<p class="field-error" role="alert">{error}</p>{/if}

<style>
	.zone {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		padding: var(--space-4);
		border: 1px dashed var(--text-muted);
		border-radius: var(--radius);
		cursor: pointer;
	}

	.dragging {
		border-color: var(--accent);
		background: var(--row-hover);
	}

	.zone:focus-within {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.hint {
		display: block;
	}

	img {
		height: auto;
		border: 1px solid var(--border);
	}
</style>
