<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';
	import { createDebouncedStore } from '#utils/debounce';
	import Input from '#components/ui/Input.svelte';

	type Props<T> = {
		caption: string;
		rows: T[];
		getRowKey: (row: T) => string;
		getSearchText: (row: T) => string;
		columnCount: number;
		emptyMessage: string;
		searchPlaceholder?: string;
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
		header,
		row
	}: Props<T> = $props();

	let query = $state('');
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
				{#each filteredRows as entry (getRowKey(entry))}
					{@render row(entry)}
				{:else}
					<tr>
						<td colspan={columnCount}>{emptyMessage}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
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

	td:last-child {
		text-align: end;
	}

	@media (max-width: 48rem) {
		:global(.admin-data-table .ns-table) {
			min-inline-size: 40rem;
		}
	}
</style>
