<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	export type ButtonVariant =
		| 'primary'
		| 'secondary'
		| 'outline'
		| 'ghost'
		| 'success'
		| 'warning'
		| 'danger';
	export type ButtonSize = 'sm' | 'md' | 'lg';

	export type ButtonProps = Omit<HTMLButtonAttributes, 'children' | 'class'> & {
		children: Snippet;
		variant?: ButtonVariant;
		size?: ButtonSize;
		loading?: boolean;
		class?: string;
		element?: HTMLButtonElement;
	};
</script>

<script lang="ts">
	import Spinner from '@nostyle/svelte/components/Spinner.svelte';

	let {
		children,
		type = 'button',
		variant = 'primary',
		size = 'md',
		loading = false,
		disabled = false,
		class: className,
		element = $bindable(),
		...rest
	}: ButtonProps = $props();

	const isIconOnly = $derived(Boolean(className && /\bbtn-icon\b/.test(className)));
</script>

<button
	bind:this={element}
	{...rest}
	{type}
	class={`btn btn-${variant}${size === 'md' ? '' : ` btn-${size}`}${className ? ` ${className}` : ''}`}
	disabled={disabled || loading}
	aria-busy={loading ? 'true' : undefined}
>
	{#if loading}
		<Spinner size="sm" color="current" variant="ring" label="Loading" />
		{#if !isIconOnly}
			{@render children()}
		{/if}
	{:else}
		{@render children()}
	{/if}
</button>

<style>
	button {
		inline-size: fit-content;
		max-inline-size: 100%;
	}

	button.btn-icon {
		inline-size: 2.75rem;
	}
</style>
