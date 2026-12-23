<script lang="ts" module>
	export type InfoTipPosition = 'top' | 'bottom' | 'left' | 'right';

	export type InfoTipProps = {
		content: string;
		label?: string;
		position?: InfoTipPosition;
	};
</script>

<script lang="ts">
	import { Info } from 'lucide-svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';

	let { content, label = 'More information', position = 'top' }: InfoTipProps = $props();
</script>

<AdminTooltip {content} {position}>
	<span class="info-tip" role="img" aria-label={label}>
		<Info size={14} aria-hidden="true" />
	</span>
</AdminTooltip>

<style>
	.info-tip {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		inline-size: 1rem;
		block-size: 1rem;
		line-height: 0;
		color: var(--ns-muted);
		cursor: help;
		vertical-align: middle;
	}

	.info-tip:hover {
		color: var(--ns-primary);
	}
</style>
