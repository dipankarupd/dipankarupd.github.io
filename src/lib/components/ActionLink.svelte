<script lang="ts">
	import Icon, { type IconName } from './icons/Icon.svelte';

	let {
		href,
		icon,
		label,
		context,
		download
	}: {
		href: string;
		icon: IconName;
		label: string;
		/** What the link is for, read out by screen readers when the label alone is ambiguous. */
		context?: string;
		/** Saves the file under this name instead of opening it in a new tab. */
		download?: string;
	} = $props();
</script>

<a
	{href}
	{download}
	target={download ? undefined : '_blank'}
	rel={download ? undefined : 'noopener'}
>
	<Icon name={icon} size={16} />
	<span>
		{label}{#if context}<span class="visually-hidden">: {context}</span>{/if}{#if !download}<span
				class="visually-hidden"
			>
				(opens in new tab)
			</span>{/if}
	</span>
</a>

<style>
	a {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: var(--fs-meta);
		line-height: 1.5;
		text-decoration: none;
		white-space: nowrap;
	}

	a:hover {
		text-decoration: underline;
	}

	@media (max-width: 639.98px) {
		a {
			min-width: 44px;
			min-height: 44px;
		}
	}
</style>
