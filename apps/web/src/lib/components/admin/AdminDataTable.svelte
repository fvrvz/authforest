<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';
	import { ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import Button from '#components/ui/Button.svelte';
	import FilterPopover from '#components/ui/FilterPopover.svelte';
	import Input from '#components/ui/Input.svelte';
	import Select from '#components/ui/Select.svelte';
	import { createDebouncedStore } from '#utils/debounce';

	type SortOption<T> = {
		value: string;
		label: string;
		compare: (a: T, b: T) => number;
	};

	type Props<T> = {
		caption: string;
		rows: T[];
		getRowKey: (row: T) => string;
		getSearchText: (row: T) => string;
		columnCount: number;
		emptyMessage: string;
		searchPlaceholder?: string;
		hideSearch?: boolean;
		pageSize?: number;
		sortOptions?: SortOption<T>[];
		activeFilterCount?: number;
		filters?: Snippet<[close: () => void]>;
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
		hideSearch = false,
		pageSize = 20,
		sortOptions = [],
		activeFilterCount = 0,
		filters,
		header,
		row
	}: Props<T> = $props();

	let query = $state('');
	let currentPage = $state(1);
	let sortKey = $state('');
	let sortDir = $state<'asc' | 'desc'>('asc');

	const debounced = createDebouncedStore('', 180);
	const debouncedQuery = debounced.value;

	$effect(() => {
		debounced.set(query);
	});

	let placeholder = $derived(searchPlaceholder ?? `Search ${caption.toLocaleLowerCase()}…`);
	let processedRows = $derived.by(() => {
		const normalizedQuery = $debouncedQuery.trim().toLocaleLowerCase();
		const matching = normalizedQuery
			? rows.filter((entry) => getSearchText(entry).toLocaleLowerCase().includes(normalizedQuery))
			: rows;

		const activeSort = sortOptions.find((opt) => opt.value === sortKey);
		if (!activeSort) return matching;
		const factor = sortDir === 'asc' ? 1 : -1;
		return [...matching].sort((a, b) => activeSort.compare(a, b) * factor);
	});

	let totalPages = $derived(Math.max(1, Math.ceil(processedRows.length / pageSize)));
	let safePage = $derived(Math.min(currentPage, totalPages));
	let startIndex = $derived((safePage - 1) * pageSize);
	let pagedRows = $derived(processedRows.slice(startIndex, startIndex + pageSize));
	let rangeStart = $derived(processedRows.length === 0 ? 0 : startIndex + 1);
	let rangeEnd = $derived(Math.min(startIndex + pageSize, processedRows.length));

	$effect(() => {
		void $debouncedQuery;
		void sortKey;
		void sortDir;
		currentPage = 1;
	});

	let sortSelectOptions = $derived([
		{ value: '', label: 'Default order' },
		...sortOptions.map((o) => ({ value: o.value, label: o.label }))
	]);
</script>

<div class="admin-data-table">
	{#if !hideSearch || sortOptions.length > 0 || filters}
		<div class="table-toolbar">
			{#if !hideSearch}
				<div class="search-wrap">
					<Search size={15} class="search-icon" aria-hidden="true" />
					<Input
						type="search"
						{placeholder}
						aria-label={`Search ${caption.toLocaleLowerCase()}`}
						bind:value={query}
						autocomplete="off"
					/>
				</div>
			{/if}

			<div class="toolbar-actions">
				{#if sortOptions.length > 0}
					<div class="sort-controls">
						<Select
							aria-label={`Sort ${caption.toLocaleLowerCase()}`}
							options={sortSelectOptions}
							bind:value={sortKey}
						/>
						<AdminTooltip content={sortDir === 'asc' ? 'Ascending — click for descending' : 'Descending — click for ascending'}>
							<Button
								type="button"
								variant="secondary"
								class="btn-icon toolbar-icon-btn"
								disabled={!sortKey}
								aria-label={`Toggle sort direction (${sortDir === 'asc' ? 'ascending' : 'descending'})`}
								onclick={() => (sortDir = sortDir === 'asc' ? 'desc' : 'asc')}
							>
								<ArrowUpDown size={15} aria-hidden="true" />
							</Button>
						</AdminTooltip>
					</div>
				{/if}

				{#if filters}
					<FilterPopover activeCount={activeFilterCount} label={`Filter ${caption.toLocaleLowerCase()}`}>
						{#snippet children(close)}
							{@render filters(close)}
						{/snippet}
					</FilterPopover>
				{/if}
			</div>
		</div>
	{/if}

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

	{#if processedRows.length > pageSize}
		<nav class="table-pagination" aria-label={`${caption} pagination`}>
			<p class="pagination-summary">
				Showing {rangeStart}–{rangeEnd} of {processedRows.length}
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
		gap: 0.85rem;
	}

	.table-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.65rem;
	}

	.search-wrap {
		position: relative;
		flex: 1 1 18rem;
		max-inline-size: 26rem;
		display: flex;
		align-items: center;
	}

	.search-wrap :global(.search-icon) {
		position: absolute;
		inset-inline-start: 0.75rem;
		color: var(--ns-muted);
		pointer-events: none;
	}

	.search-wrap :global(.input) {
		box-sizing: border-box;
		inline-size: 100%;
		min-block-size: 2.6rem;
		padding-inline-start: 2.3rem;
	}

	.toolbar-actions,
	.sort-controls {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
	}

	.sort-controls :global(.select) {
		min-block-size: 2.6rem;
	}

	:global(.toolbar-icon-btn) {
		min-block-size: 2.6rem;
		inline-size: 2.6rem;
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
