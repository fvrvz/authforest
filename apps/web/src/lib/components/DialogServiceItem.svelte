<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import type { Component } from 'svelte';
	import { X } from 'lucide-svelte';
	import type { UiServices } from '#lib/ui/ui-services.ts';
	import Button from '#components/ui/Button.svelte';

	type DialogRequest = ReturnType<UiServices['dialogs']['getState']>[number];
	type DialogContentProps = Record<string, unknown> & { onClose: () => void };

	let { request, onClose }: { request: DialogRequest; onClose: (id: string) => void } = $props();
	let dialogElement: HTMLDialogElement;
	let DialogContent = $derived(
		request.component as Component<DialogContentProps> | undefined
	);

	onMount(() => {
		if (!dialogElement.open) dialogElement.showModal();
	});

	onDestroy(() => {
		if (dialogElement?.open) dialogElement.close();
	});

	function closeDialog() {
		dialogElement.close();
	}
</script>

<dialog
	bind:this={dialogElement}
	class="ns-dialog service-dialog"
	aria-labelledby="{request.id}-title"
	aria-describedby={request.description ? `${request.id}-description` : undefined}
	onclose={() => onClose(request.id)}
>
	<header class="dialog-header">
		<h2 id="{request.id}-title">{request.title}</h2>
		<Button variant="ghost" class="btn-icon" aria-label="Close dialog" onclick={closeDialog}>
			<X size={18} aria-hidden="true" />
		</Button>
	</header>
	{#if request.description}
		<p id="{request.id}-description">{request.description}</p>
	{/if}
	{#if DialogContent}
		<DialogContent {...(request.props ?? {})} onClose={closeDialog} />
	{/if}
</dialog>

<style>
	.service-dialog {
		inline-size: min(32rem, calc(100dvw - 2rem));
		padding: 1.25rem;
	}

	.dialog-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 1rem;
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
</style>
