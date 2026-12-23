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
</script>

<button
	bind:this={element}
	{...rest}
	{type}
	class={`btn btn-${variant}${size === 'md' ? '' : ` btn-${size}`}${className ? ` ${className}` : ''}`}
	disabled={disabled || loading}
	aria-busy={loading ? 'true' : undefined}
>
	{@render children()}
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
