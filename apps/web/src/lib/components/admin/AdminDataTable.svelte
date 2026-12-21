<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';
	import Input from '#components/ui/Input.svelte';

	type Props<T> = {
		caption: string;
		rows: T[];
		getRowKey: (row: T) => string;
		getSearchText: (row: T) => string;
		columnCount: number;
		emptyMessage: string;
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
		header,
		row
	}: Props<T> = $props();

	let query = $state('');
	let filteredRows = $derived.by(() => {
		const normalizedQuery = query.trim().toLocaleLowerCase();
		if (!normalizedQuery) return rows;
		return rows.filter((entry) => getSearchText(entry).toLocaleLowerCase().includes(normalizedQuery));
	});
</script>

<div class="admin-data-table">
	<label class="table-search">
		<span>Search {caption.toLocaleLowerCase()}</span>
		<Input type="search" bind:value={query} autocomplete="off" />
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
