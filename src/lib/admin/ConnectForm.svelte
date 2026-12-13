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
		onconnect: (token: string) => void;
	} = $props();

	let token = $state('');

	function submit(event: SubmitEvent) {
		event.preventDefault();
		onconnect(token.trim());
		token = '';
	}
</script>

<form onsubmit={submit}>
	<h1>Publish</h1>
	<p class="hint">
		Publishes to {repoName}. The token is kept only until this tab closes, and is sent only to
		GitHub.
	</p>
	<label>
		GitHub token
		<input type="password" bind:value={token} autocomplete="off" required disabled={busy} />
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
