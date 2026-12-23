<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';
	import { ChevronLeft, ChevronRight } from 'lucide-svelte';
	import Button from '#components/ui/Button.svelte';
	import Input from '#components/ui/Input.svelte';
	import { createDebouncedStore } from '#utils/debounce';

	type Props<T> = {
		caption: string;
		rows: T[];
		getRowKey: (row: T) => string;
		getSearchText: (row: T) => string;
		columnCount: number;
		emptyMessage: string;
		searchPlaceholder?: string;
		pageSize?: number;
		header: Snippet;
		row: Snippet<[T]>;
	};

	let {
		caption,
		rows,
		getRowKey,
		getSearchText,
		columnCount,
		emptyMessage,
		searchPlaceholder,
		pageSize = 20,
		header,
		row
	}: Props<T> = $props();

	let query = $state('');
	let currentPage = $state(1);
	const debounced = createDebouncedStore('', 180);
	const debouncedQuery = debounced.value;

	$effect(() => {
		debounced.set(query);
	});

	let placeholder = $derived(searchPlaceholder ?? `Filter ${caption.toLocaleLowerCase()}…`);
	let filteredRows = $derived.by(() => {
		const normalizedQuery = $debouncedQuery.trim().toLocaleLowerCase();
		if (!normalizedQuery) return rows;
		return rows.filter((entry) => getSearchText(entry).toLocaleLowerCase().includes(normalizedQuery));
	});

	let totalPages = $derived(Math.max(1, Math.ceil(filteredRows.length / pageSize)));
	let safePage = $derived(Math.min(currentPage, totalPages));
	let startIndex = $derived((safePage - 1) * pageSize);
	let pagedRows = $derived(filteredRows.slice(startIndex, startIndex + pageSize));
	let rangeStart = $derived(filteredRows.length === 0 ? 0 : startIndex + 1);
	let rangeEnd = $derived(Math.min(startIndex + pageSize, filteredRows.length));

	$effect(() => {
		void $debouncedQuery;
		currentPage = 1;
	});
</script>

<div class="admin-data-table">
	<label class="table-search">
		<span>Search {caption.toLocaleLowerCase()}</span>
		<Input type="search" {placeholder} bind:value={query} autocomplete="off" />
	</label>

	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="ns-table-wrap table-scroll-region" tabindex="0" role="region" aria-label={`${caption} table`}>
		<table class="ns-table">
			<caption>{caption}</caption>
			<thead>
				{@render header()}
			</thead>
			<tbody>
				{#each pagedRows as entry (getRowKey(entry))}
					{@render row(entry)}
				{:else}
					<tr>
						<td class="empty-cell" colspan={columnCount}>{emptyMessage}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	{#if filteredRows.length > pageSize}
		<nav class="table-pagination" aria-label={`${caption} pagination`}>
			<p class="pagination-summary">
				Showing {rangeStart}–{rangeEnd} of {filteredRows.length}
			</p>
			<div class="pagination-controls">
				<Button
					variant="secondary"
					size="sm"
					disabled={safePage <= 1}
					onclick={() => (currentPage = Math.max(1, safePage - 1))}
				>
					<ChevronLeft size={15} aria-hidden="true" />
					Previous
				</Button>
				<span class="page-indicator">Page {safePage} of {totalPages}</span>
				<Button
					variant="secondary"
					size="sm"
					disabled={safePage >= totalPages}
					onclick={() => (currentPage = Math.min(totalPages, safePage + 1))}
				>
					Next
					<ChevronRight size={15} aria-hidden="true" />
				</Button>
			</div>
		</nav>
	{/if}
</div>

<style>
	.admin-data-table {
		display: grid;
		gap: 0.8rem;
	}

	.table-search {
		display: grid;
		max-inline-size: 24rem;
		gap: 0.35rem;
		color: var(--ns-muted);
		font-size: 0.82rem;
		font-weight: 600;
	}

	.table-search :global(.input) {
		box-sizing: border-box;
		inline-size: 100%;
		min-block-size: 2.6rem;
	}

	.table-scroll-region {
		max-inline-size: 100%;
		overflow: auto;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-md);
		background: var(--ns-surface);
	}

	:global(.admin-data-table .ns-table) {
		inline-size: 100%;
		min-inline-size: 44rem;
	}

	caption {
		position: absolute;
		inline-size: 1px;
		block-size: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	td {
		vertical-align: middle;
	}

	td:last-child:not(.empty-cell) {
		text-align: end;
	}

	td.empty-cell {
		padding-block: 2rem;
		color: var(--ns-muted);
		text-align: center;
	}

	.table-pagination {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}

	.pagination-summary,
	.page-indicator {
		margin: 0;
		color: var(--ns-muted);
		font-size: 0.82rem;
	}

	.pagination-controls {
		display: inline-flex;
		align-items: center;
		gap: 0.65rem;
	}

	@media (max-width: 48rem) {
		:global(.admin-data-table .ns-table) {
			min-inline-size: 40rem;
		}
	}
</style>
