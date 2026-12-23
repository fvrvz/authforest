<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type FilterPopoverProps = {
		label?: string;
		activeCount?: number;
		open?: boolean;
		children: Snippet<[close: () => void]>;
	};
</script>

<script lang="ts">
	import { SlidersHorizontal } from 'lucide-svelte';
	import { fade } from 'svelte/transition';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import Button from '#components/ui/Button.svelte';

	let {
		label = 'Filters',
		activeCount = 0,
		open = $bindable(false),
		children
	}: FilterPopoverProps = $props();

	let anchorEl: HTMLDivElement | undefined = $state();

	function close() {
		open = false;
	}

	function handleWindowPointerDown(event: PointerEvent) {
		if (!open || !anchorEl) return;
		if (!anchorEl.contains(event.target as Node)) {
			open = false;
		}
	}

	function handleWindowKeyDown(event: KeyboardEvent) {
		if (open && event.key === 'Escape') {
			open = false;
		}
	}
</script>

<svelte:window onpointerdown={handleWindowPointerDown} onkeydown={handleWindowKeyDown} />

<div class="ns-popover-anchor filter-popover-anchor" bind:this={anchorEl}>
	<AdminTooltip content={activeCount > 0 ? `${label} (${activeCount} active)` : label}>
		<Button
			type="button"
			variant={activeCount > 0 ? 'primary' : 'secondary'}
			class="btn-icon filter-trigger"
			aria-label={label}
			aria-haspopup="dialog"
			aria-expanded={open}
			onclick={() => (open = !open)}
		>
			<SlidersHorizontal size={16} aria-hidden="true" />
			{#if activeCount > 0}
				<span class="filter-count" aria-hidden="true">{activeCount}</span>
			{/if}
		</Button>
	</AdminTooltip>

	{#if open}
		<div
			class="ns-floating-popover card filter-popover-panel"
			role="dialog"
			aria-label={label}
			transition:fade={{ duration: 140 }}
		>
			{@render children(close)}
		</div>
	{/if}
</div>

<style>
	.filter-popover-anchor {
		position: relative;
		display: inline-flex;
	}

	:global(.filter-trigger) {
		position: relative;
		min-block-size: 2.6rem;
		inline-size: 2.6rem;
	}

	.filter-count {
		position: absolute;
		inset-block-start: -0.25rem;
		inset-inline-end: -0.25rem;
		display: grid;
		min-inline-size: 1.1rem;
		block-size: 1.1rem;
		place-items: center;
		padding-inline: 0.2rem;
		border-radius: 999px;
		background: var(--ns-text);
		color: var(--ns-bg);
		font-size: 0.65rem;
		font-weight: 700;
		line-height: 1;
	}

	.filter-popover-panel {
		position: absolute;
		inset-block-start: calc(100% + 0.45rem);
		inset-inline-end: 0;
		z-index: 40;
		display: grid;
		gap: 0.85rem;
		min-inline-size: min(18rem, calc(100vw - 2rem));
		padding: 1rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-md);
		background: var(--ns-surface);
		box-shadow: 0 12px 32px rgb(0 0 0 / 16%);
	}
</style>
