<script lang="ts">
	let {
		repoName,
		busy,
		error,
		onconnect
	}: {
		repoName: string;
		busy: boolean;
		error: string;
		onconnect: (token: string) => Promise<void>;
	} = $props();

	let token = $state('');

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		// Cleared only afterwards, because browsers offer to save what is in the field.
		await onconnect(token.trim());
		token = '';
	}
</script>

<form onsubmit={submit}>
	<h1>Publish</h1>
	<p class="hint">
		Publishes to {repoName}. The token is sent only to GitHub, and this page forgets it when the tab
		closes. Your browser can save it for you, like a password.
	</p>
	<!-- Password managers file the token under this name. -->
	<input
		class="visually-hidden"
		name="username"
		autocomplete="username"
		value={repoName}
		readonly
		tabindex="-1"
		aria-hidden="true"
	/>
	<label>
		GitHub token
		<input
			type="password"
			name="password"
			bind:value={token}
			autocomplete="current-password"
			required
			disabled={busy}
		/>
	</label>
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	<div>
		<button class="primary" disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button>
	</div>
</form>

<style>
	form {
		max-width: 400px;
		margin-inline: auto;
	}

	h1 {
		font-size: var(--fs-name);
	}
</style>
