<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { X } from 'lucide-svelte';
	import type { UiServices } from '#lib/ui/ui-services.ts';
	import AdminNavLinks from '#components/AdminNavLinks';
	import Button from '#components/ui/Button.svelte';

	type DrawerRequest = ReturnType<UiServices['drawers']['getState']>[number];

	let {
		request,
		onClose,
	}: {
		request: DrawerRequest;
		onClose: (id: string) => void;
	} = $props();
	let dialogElement: HTMLDialogElement;

	onMount(() => {
		if (!dialogElement.open) dialogElement.showModal();
	});

	onDestroy(() => {
		if (dialogElement?.open) dialogElement.close();
	});

	function closeDrawer() {
		dialogElement.close();
	}
</script>

<dialog
	bind:this={dialogElement}
	class={`ns-dialog service-drawer drawer-${request.side}`}
	aria-labelledby="{request.id}-title"
	aria-describedby={request.description ? `${request.id}-description` : undefined}
	onclick={(event) => {
		if (event.target === dialogElement) closeDrawer();
	}}
	onclose={() => onClose(request.id)}
>
	<header class="drawer-header">
		<h2 id="{request.id}-title">{request.title}</h2>
		<Button
			variant="ghost"
			class="btn-icon"
			aria-label="Close administration menu"
			onclick={closeDrawer}
		>
			<X size={18} aria-hidden="true" />
		</Button>
	</header>
	{#if request.description}
		<p id="{request.id}-description">{request.description}</p>
	{/if}
	<AdminNavLinks orientation="vertical" onNavigate={closeDrawer} />
</dialog>

<style>
	.service-drawer {
		position: fixed;
		inset-block: 0;
		inline-size: min(24rem, calc(100dvw - 2rem));
		block-size: 100dvh;
		max-block-size: none;
		margin: 0;
		padding: 1.25rem;
		border-block: 0;
		border-radius: 0;
	}

	.drawer-left {
		inset-inline-start: 0;
		margin-inline-end: auto;
	}

	.drawer-right {
		inset-inline-end: 0;
		margin-inline-start: auto;
	}

	.service-drawer::backdrop {
		background: rgb(0 0 0 / 0.5);
	}

	.drawer-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 1rem;
		margin-block-end: 1.5rem;
	}

	h2 {
		margin: 0;
		font-size: 1.15rem;
		letter-spacing: -0.03em;
	}
</style>
