<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export interface TabItem {
		value: string;
		label: string;
		badge?: string;
	}

	export interface TabsProps {
		items: TabItem[];
		value?: string;
		ariaLabel?: string;
		onchange?: (value: string) => void;
		children: Snippet<[string]>;
	}
</script>

<script lang="ts">
	let {
		items,
		value = $bindable(''),
		ariaLabel = 'Tabs',
		onchange,
		children
	}: TabsProps = $props();

	const active = $derived(
		items.some((item) => item.value === value) ? value : (items[0]?.value ?? '')
	);

	function select(next: string) {
		if (next === active) return;
		value = next;
		onchange?.(next);
	}

	function handleKeydown(event: KeyboardEvent, index: number) {
		if (items.length === 0) return;
		let nextIndex = -1;
		if (event.key === 'ArrowRight') nextIndex = (index + 1) % items.length;
		else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + items.length) % items.length;
		else if (event.key === 'Home') nextIndex = 0;
		else if (event.key === 'End') nextIndex = items.length - 1;
		if (nextIndex === -1) return;
		event.preventDefault();
		const target = items[nextIndex];
		if (!target) return;
		select(target.value);
		const list = (event.currentTarget as HTMLElement).parentElement;
		const nextBtn = list?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex];
		nextBtn?.focus();
	}
</script>

<div class="ui-tabs">
	<div class="tab-list ui-tab-list" role="tablist" aria-label={ariaLabel}>
		{#each items as item, index (item.value)}
			<button
				type="button"
				role="tab"
				id={`tab-${item.value}`}
				class="tab ui-tab"
				aria-selected={active === item.value}
				aria-controls={`tabpanel-${item.value}`}
				tabindex={active === item.value ? 0 : -1}
				onclick={() => select(item.value)}
				onkeydown={(event) => handleKeydown(event, index)}
			>
				<span>{item.label}</span>
				{#if item.badge}
					<span class="ui-tab-badge">{item.badge}</span>
				{/if}
			</button>
		{/each}
	</div>

	<div class="ui-tab-panels">
		{@render children(active)}
	</div>
</div>

<style>
	.ui-tabs {
		display: grid;
		gap: 1.15rem;
		width: 100%;
	}

	.ui-tab-list {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem;
		border: 0;
		border-block-end: 1px solid var(--ns-border);
		padding-block-end: 0;
		background: transparent;
		box-shadow: none;
		overflow-x: auto;
	}

	.ui-tab {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		min-block-size: 2.65rem;
		padding: 0.55rem 0.95rem;
		margin-block-end: -1px;
		border: 0;
		border-block-end: 2px solid transparent;
		border-radius: var(--ns-radius-sm) var(--ns-radius-sm) 0 0;
		background: transparent;
		box-shadow: none;
		color: var(--ns-muted);
		font: inherit;
		font-size: 0.88rem;
		font-weight: 560;
		white-space: nowrap;
		cursor: pointer;
		transition:
			color 0.15s ease,
			border-color 0.15s ease,
			background-color 0.15s ease;
	}

	.ui-tab::after,
	.ui-tab::before {
		content: none;
	}

	.ui-tab:hover {
		color: var(--ns-text);
		background: color-mix(in srgb, var(--ns-surface-alt) 65%, transparent);
	}

	.ui-tab[aria-selected='true'] {
		color: var(--ns-primary);
		font-weight: 650;
		border-block-end: 2px solid var(--ns-primary);
		background: transparent;
		box-shadow: none;
	}

	.ui-tab:focus-visible {
		outline: 2px solid var(--ns-primary);
		outline-offset: -2px;
	}

	.ui-tab-badge {
		padding: 0.1rem 0.45rem;
		border-radius: 999px;
		background: var(--ns-surface-alt);
		color: var(--ns-muted);
		font-size: 0.72rem;
		font-weight: 650;
	}

	.ui-tab[aria-selected='true'] .ui-tab-badge {
		background: var(--ns-primary-soft);
		color: var(--ns-primary);
	}

	.ui-tab-panels {
		width: 100%;
	}

	.ui-tab-panels > :global([role='tabpanel'][hidden]) {
		display: none;
	}
</style>
