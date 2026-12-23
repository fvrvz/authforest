<script lang="ts" module>
	export interface ServerPaginationProps {
		page: number;
		pageSize: number;
		total: number;
		onpagechange: (nextPage: number) => void;
	}
</script>

<script lang="ts">
	import { ChevronLeft, ChevronRight } from 'lucide-svelte';
	import Button from '#components/ui/Button.svelte';

	let { page, pageSize, total, onpagechange }: ServerPaginationProps = $props();

	const totalPages = $derived(Math.max(1, Math.ceil(total / pageSize)));
	const start = $derived(total === 0 ? 0 : (page - 1) * pageSize + 1);
	const end = $derived(Math.min(total, page * pageSize));
</script>

{#if total > 0}
	<nav class="server-pagination" aria-label="Pagination">
		<span class="pagination-summary">
			Showing <strong>{start}–{end}</strong> of <strong>{total}</strong>
		</span>
		<div class="pagination-controls">
			<Button
				type="button"
				variant="outline"
				size="sm"
				disabled={page <= 1}
				onclick={() => onpagechange(page - 1)}
			>
				<ChevronLeft size={15} aria-hidden="true" />
				Previous
			</Button>
			<span class="page-indicator">
				Page {page} of {totalPages}
			</span>
			<Button
				type="button"
				variant="outline"
				size="sm"
				disabled={page >= totalPages}
				onclick={() => onpagechange(page + 1)}
			>
				Next
				<ChevronRight size={15} aria-hidden="true" />
			</Button>
		</div>
	</nav>
{/if}

<style>
	.server-pagination {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding-block-start: 0.85rem;
	}

	.pagination-summary {
		color: var(--ns-muted);
		font-size: 0.84rem;
	}

	.pagination-summary strong {
		color: var(--ns-text);
		font-weight: 650;
	}

	.pagination-controls {
		display: flex;
		align-items: center;
		gap: 0.65rem;
	}

	.page-indicator {
		color: var(--ns-muted);
		font-size: 0.84rem;
		font-variant-numeric: tabular-nums;
	}
</style>
