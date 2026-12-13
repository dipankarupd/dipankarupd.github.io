<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		label,
		hint,
		error,
		children
	}: { label: string; hint?: string; error?: string; children: Snippet } = $props();
</script>

<div>
	<label>
		{label}
		{#if hint}<span class="hint">{hint}</span>{/if}
		{@render children()}
	</label>
	{#if error}<p class="field-error">{label.replace(' *', '')} {error}</p>{/if}
</div>
