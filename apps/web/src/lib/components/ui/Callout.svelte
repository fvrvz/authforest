<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type CalloutVariant = 'info' | 'success' | 'warning' | 'danger';

	export type CalloutProps = {
		variant?: CalloutVariant;
		title?: string;
		children?: Snippet;
	};
</script>

<script lang="ts">
	import Alert from '@nostyle/svelte/components/Alert.svelte';

	let { variant = 'info', title = '', children }: CalloutProps = $props();
</script>

<div class="callout" data-variant={variant}>
	<Alert {variant} {title}>
		{@render children?.()}
	</Alert>
</div>

<style>
	.callout {
		--_callout-accent: var(--ns-primary);
		--_callout-icon: var(--ns-primary);
	}

	.callout[data-variant='warning'] {
		--_callout-accent: #b7791f;
		--_callout-icon: #9a5c08;
	}

	.callout[data-variant='success'] {
		--_callout-accent: var(--ns-success, #2f855a);
		--_callout-icon: var(--ns-success, #2f855a);
	}

	.callout[data-variant='danger'] {
		--_callout-accent: var(--ns-danger);
		--_callout-icon: var(--ns-danger);
	}

	.callout :global(.alert) {
		padding: 1rem 1.1rem;
		border: 0;
		border-inline-start: 3px solid var(--_callout-accent);
		border-radius: 0;
		background: color-mix(in srgb, var(--_callout-accent) 8%, transparent);
		color: var(--ns-text);
		font-size: 0.9rem;
	}

	.callout :global(.ns-alert-body),
	.callout :global(.ns-alert-body > div:last-child) {
		display: flex;
		align-items: flex-start;
		gap: 0.85rem;
	}

	.callout :global(.ns-alert-body > div:last-child) {
		flex: 1;
	}

	.callout :global(svg) {
		flex: 0 0 auto;
		margin-block-start: 0.12rem;
		color: var(--_callout-icon);
	}

	.callout :global(p) {
		margin: 0;
		font-size: 0.9rem;
		line-height: 1.55;
	}

	.callout :global(strong) {
		margin-inline-end: 0.25rem;
	}

	:global(:root[data-theme='dark']) .callout[data-variant='warning'] {
		--_callout-icon: #f0bf72;
	}

	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme='light'])) .callout[data-variant='warning'] {
			--_callout-icon: #f0bf72;
		}
	}
</style>
