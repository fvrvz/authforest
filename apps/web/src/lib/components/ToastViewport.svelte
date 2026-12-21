<script lang="ts">
	import { X } from 'lucide-svelte';
	import Toast from '@nostyle/svelte/components/Toast.svelte';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import Button from '#components/ui/Button.svelte';

	const { toasts: toastService, toastState } = getUiServices();
	let visibleToasts = $derived($toastState.toasts);
</script>

<div class="toast-viewport" aria-live="polite" aria-relevant="additions">
	{#each visibleToasts as toast (toast.id)}
		<div class="toast-item">
			<Toast variant={toast.variant} title={toast.title}>
				{#if toast.description}
					<p>{toast.description}</p>
				{/if}
			</Toast>
			<Button
				variant="ghost"
				class="btn-icon dismiss-toast"
				aria-label={`Dismiss notification: ${toast.title}`}
				onclick={() => toastService.dismiss(toast.id)}
			>
				<X size={16} aria-hidden="true" />
			</Button>
		</div>
	{/each}
</div>

<style>
	.toast-viewport {
		position: fixed;
		z-index: var(--ns-z-toast);
		inset-block-end: 1rem;
		inset-inline-end: 1rem;
		display: grid;
		inline-size: min(25rem, calc(100dvw - 2rem));
		gap: 0.75rem;
		pointer-events: none;
	}

	.toast-item {
		position: relative;
		pointer-events: auto;
	}

	.toast-item :global(.ns-toast-item) {
		padding-inline-end: 3rem;
	}

	.toast-item p {
		margin: 0.3rem 0 0;
		color: var(--ns-muted);
		font-size: 0.82rem;
		line-height: 1.45;
	}

	:global(.dismiss-toast) {
		position: absolute;
		inset-block-start: 0.55rem;
		inset-inline-end: 0.55rem;
	}

	@media (prefers-reduced-motion: reduce) {
		.toast-item :global(.ns-toast-item) {
			animation-duration: 0.01ms !important;
		}
	}
</style>
