<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import type { UiServices } from '#lib/ui/ui-services.ts';
	import Button from '#components/ui/Button.svelte';

	type ConfirmRequest = ReturnType<UiServices['confirmations']['getState']>[number];

	let {
		request,
		onResolve,
	}: {
		request: ConfirmRequest;
		onResolve: (id: string, confirmed: boolean) => void;
	} = $props();
	let dialogElement: HTMLDialogElement;
	let resolved = false;

	onMount(() => {
		if (!dialogElement.open) dialogElement.showModal();
	});

	onDestroy(() => {
		if (dialogElement?.open) dialogElement.close();
	});

	function resolve(confirmed: boolean) {
		if (resolved) return;
		resolved = true;
		dialogElement.close();
		onResolve(request.id, confirmed);
	}

	function handleClose() {
		if (resolved) return;
		resolved = true;
		onResolve(request.id, false);
	}
</script>

<dialog
	bind:this={dialogElement}
	class="ns-dialog confirm-dialog"
	aria-labelledby="{request.id}-title"
	aria-describedby="{request.id}-message"
	onclose={handleClose}
>
	<h2 id="{request.id}-title">{request.title}</h2>
	<p id="{request.id}-message">{request.message}</p>
	<div class="confirm-actions">
		<Button variant="secondary" autofocus onclick={() => resolve(false)}>
			{request.cancelText ?? 'Cancel'}
		</Button>
		<Button
			variant={request.variant === 'danger' ? 'danger' : 'primary'}
			onclick={() => resolve(true)}
		>
			{request.confirmText ?? 'Confirm'}
		</Button>
	</div>
</dialog>

<style>
	.confirm-dialog {
		inline-size: min(32rem, calc(100dvw - 2rem));
		padding: 1.25rem;
	}

	h2 {
		margin: 0;
		font-size: 1.15rem;
		letter-spacing: -0.03em;
	}

	p {
		margin: 1rem 0 0;
		color: var(--ns-muted);
		font-size: 0.9rem;
		line-height: 1.6;
	}

	.confirm-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.75rem;
		margin-block-start: 1.5rem;
	}
</style>
