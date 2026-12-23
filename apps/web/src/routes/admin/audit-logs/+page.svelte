<script lang="ts">
	import { Download } from 'lucide-svelte';
	import AdminDataTable from '#components/admin/AdminDataTable.svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import Button from '#components/ui/Button.svelte';
	import Select from '#components/ui/Select.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const resourceTypes = [
		{ value: '', label: 'All resources' },
		{ value: 'client', label: 'Applications' },
		{ value: 'user', label: 'Users' },
		{ value: 'role', label: 'Roles' },
		{ value: 'group', label: 'Groups' },
		{ value: 'session', label: 'Sessions' },
		{ value: 'auth_policy', label: 'Sign-in policy' },
		{ value: 'auth_decision', label: 'Auth decisions' },
		{ value: 'webhook', label: 'Webhooks' },
		{ value: 'organization', label: 'Organization' },
		{ value: 'passkey', label: 'Passkeys' }
	];

	let activeFilterCount = $derived(
		(data.filters.resourceType ? 1 : 0) + (data.filters.action ? 1 : 0)
	);

	const sortOptions = [
		{ value: 'time', label: 'Time', compare: (a: (typeof data.events)[number], b: (typeof data.events)[number]) => a.createdAt.localeCompare(b.createdAt) },
		{ value: 'action', label: 'Action', compare: (a: (typeof data.events)[number], b: (typeof data.events)[number]) => a.action.localeCompare(b.action) },
		{ value: 'resource', label: 'Resource', compare: (a: (typeof data.events)[number], b: (typeof data.events)[number]) => a.resourceType.localeCompare(b.resourceType) }
	];

	function eventSearchText(event: (typeof data.events)[number]) {
		return [
			event.action,
			event.resourceType,
			event.resourceId ?? '',
			event.actorUsername ?? '',
			event.actorEmail ?? '',
			event.metadataJson
		].join(' ');
	}

	function formatTimestamp(iso: string) {
		const ms = Date.parse(iso);
		if (!Number.isFinite(ms)) return iso;
		return new Intl.DateTimeFormat(undefined, {
			dateStyle: 'medium',
			timeStyle: 'medium'
		}).format(new Date(ms));
	}

	function csvCell(value: string) {
		const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
		return `"${safe.replace(/"/g, '""')}"`;
	}

	function exportCsv() {
		const headers = ['time', 'action', 'actor_username', 'actor_email', 'resource_type', 'resource_id', 'metadata'];
		const rows = data.events.map((event) =>
			[
				event.createdAt,
				event.action,
				event.actorUsername ?? 'System',
				event.actorEmail ?? '',
				event.resourceType,
				event.resourceId ?? '',
				event.metadataJson
			]
				.map(csvCell)
				.join(',')
		);
		const csv = [headers.join(','), ...rows].join('\n');
		const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = `audit-logs-${data.organization.slug}.csv`;
		link.click();
		URL.revokeObjectURL(url);
	}

	function cursorHref(nextCursor: string) {
		const params = new URLSearchParams();
		if (data.filters.resourceType) params.set('resourceType', data.filters.resourceType);
		if (data.filters.action) params.set('action', data.filters.action);
		params.set('cursor', nextCursor);
		return `/admin/audit-logs?${params.toString()}`;
	}

	function formatMetadata(json: string) {
		if (!json || json === '{}') return '—';
		try {
			const parsed = JSON.parse(json) as Record<string, unknown>;
			const entries = Object.entries(parsed).filter(([, value]) => value !== null && value !== undefined);
			if (entries.length === 0) return '—';
			return entries.map(([key, value]) => `${key}: ${String(value)}`).join(', ');
		} catch {
			return json;
		}
	}
</script>

<svelte:head>
	<title>Audit logs — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="audit-page">
		<AdminPageHeading
			eyebrow={data.organization.slug}
			title="Audit logs"
			description="Administrative actions recorded for this organization. Secrets and tokens are never stored."
		>
			{#snippet actions()}
				<Button variant="secondary" disabled={data.events.length === 0} onclick={exportCsv}>
					<Download size={16} aria-hidden="true" />
					Export CSV
				</Button>
			{/snippet}
		</AdminPageHeading>

		<AdminDataTable
			caption="Organization audit log"
			rows={data.events}
			getRowKey={(event) => event.id}
			getSearchText={eventSearchText}
			{sortOptions}
			{activeFilterCount}
			columnCount={5}
			emptyMessage="No audit events recorded yet."
		>
			{#snippet filters(close)}
				<form method="GET" action="/admin/audit-logs" class="popover-filter-form" onsubmit={close}>
					<label class="filter-field">
						<span>Resource</span>
						<Select name="resourceType" options={resourceTypes} value={data.filters.resourceType} />
					</label>
					<div class="filter-actions">
						{#if activeFilterCount > 0}
							<a class="clear-link" href="/admin/audit-logs" onclick={close}>Clear</a>
						{/if}
						<Button type="submit" size="sm">Apply</Button>
					</div>
				</form>
			{/snippet}
			{#snippet header()}
				<tr>
					<th scope="col">Time</th>
					<th scope="col">Action</th>
					<th scope="col">Actor</th>
					<th scope="col">Resource</th>
					<th scope="col">Details</th>
				</tr>
			{/snippet}
			{#snippet row(event)}
				<tr>
					<td class="mono">{formatTimestamp(event.createdAt)}</td>
					<th scope="row">
						<code class="action-chip">{event.action}</code>
					</th>
					<td>
						<div class="cell-primary">{event.actorUsername ?? 'System'}</div>
						{#if event.actorEmail}
							<div class="cell-secondary">{event.actorEmail}</div>
						{/if}
					</td>
					<td>
						<div class="cell-primary">{event.resourceType}</div>
						{#if event.resourceId}
							<div class="cell-secondary mono">{event.resourceId}</div>
						{/if}
					</td>
					<td class="details-cell">{formatMetadata(event.metadataJson)}</td>
				</tr>
			{/snippet}
		</AdminDataTable>

		{#if data.filters.cursor || data.hasMore}
			<nav class="cursor-nav" aria-label="Audit log cursor pagination">
				{#if data.filters.cursor}
					<a class="btn btn-secondary" href="/admin/audit-logs">Back to latest</a>
				{:else}
					<span></span>
				{/if}
				{#if data.hasMore && data.nextCursor}
					<a class="btn btn-secondary" href={cursorHref(data.nextCursor)}>Load older events</a>
				{/if}
			</nav>
		{/if}
	</main>
</AdminShell>

<style>
	.audit-page {
		padding-block-end: 4rem;
	}

	.popover-filter-form {
		display: grid;
		gap: 0.85rem;
	}

	.filter-field {
		display: grid;
		gap: 0.35rem;
		font-size: 0.82rem;
		font-weight: 600;
	}

	.filter-actions {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.75rem;
	}

	.clear-link {
		font-size: 0.82rem;
		font-weight: 600;
		color: var(--ns-primary);
		text-decoration: none;
	}

	.clear-link:hover {
		text-decoration: underline;
	}

	.cell-primary {
		font-weight: 600;
	}

	.cell-secondary {
		color: var(--ns-muted);
		font-size: 0.78rem;
		margin-block-start: 0.15rem;
	}

	.mono {
		font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
		font-size: 0.8rem;
		white-space: nowrap;
	}

	.action-chip {
		font-size: 0.78rem;
		padding: 0.15rem 0.45rem;
		border-radius: var(--ns-radius-sm);
		border: 1px solid var(--ns-border);
		background: var(--ns-surface-alt);
	}

	.details-cell {
		color: var(--ns-muted);
		font-size: 0.82rem;
		max-inline-size: 20rem;
		overflow-wrap: anywhere;
	}

	.cursor-nav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-block-start: 1.25rem;
	}

	.cursor-nav a {
		text-decoration: none;
	}
</style>
