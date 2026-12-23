<script lang="ts">
	import type { ComponentProps, Snippet } from 'svelte';
	import Tooltip from '@nostyle/svelte/components/Tooltip.svelte';
	import { viewportTooltip } from '#utils/viewport-tooltip';

	type TooltipPosition = NonNullable<ComponentProps<typeof Tooltip>['position']>;

	let {
		content,
		position = 'top',
		children
	}: {
		content: string;
		position?: TooltipPosition;
		children: Snippet;
	} = $props();
</script>

<span class="admin-tooltip" data-adaptive-tooltip data-position={position} use:viewportTooltip>
	<Tooltip {content} {position} arrow={false}>
		{@render children()}
	</Tooltip>
</span>

<style>
	.admin-tooltip {
		display: inline-flex;
		align-items: center;
		vertical-align: middle;
	}

	:global(.admin-tooltip .ns-tooltip-anchor) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	:global(.admin-tooltip .ns-tooltip-anchor > span:first-child) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		line-height: 0;
	}

	:global(.admin-tooltip .ns-floating-tooltip) {
		box-sizing: border-box;
		max-inline-size: min(16rem, calc(100vw - 1rem));
		overflow-wrap: anywhere;
		white-space: normal;
		line-height: 1.4;
	}
</style>
