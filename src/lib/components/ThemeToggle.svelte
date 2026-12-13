<script lang="ts">
	import Icon from './icons/Icon.svelte';
</script>

<!-- static/theme.js does the work. Without JavaScript the button stays hidden. -->
<button class="theme-toggle" type="button" aria-label="Switch between light and dark mode">
	<span class="moon"><Icon name="moon" size={20} /></span>
	<span class="sun"><Icon name="sun" size={20} /></span>
</button>

<style>
	button {
		position: absolute;
		top: var(--space-2);
		right: var(--space-2);
		z-index: 3;
		display: none;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: none;
		color: var(--text-secondary);
		cursor: pointer;
	}

	button:hover {
		background: var(--row-hover);
		color: var(--text);
	}

	span {
		display: none;
	}

	:global([data-theme]) button {
		display: grid;
	}

	/* Shows what the button switches to. */
	:global([data-theme='light']) .moon,
	:global([data-theme='dark']) .sun {
		display: grid;
	}
</style>
