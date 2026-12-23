<script lang="ts">
	import { goto } from '$app/navigation';
	import { untrack } from 'svelte';
	import { AppWindow, ArrowRight, Copy, Plus, Search } from 'lucide-svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import Callout from '#components/ui/Callout.svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import ServerPagination from '#components/admin/ServerPagination.svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import Button from '#components/ui/Button.svelte';
	import FilterPopover from '#components/ui/FilterPopover.svelte';
	import Input from '#components/ui/Input.svelte';
	import Select from '#components/ui/Select.svelte';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const { toasts } = getUiServices();

	let search = $state(untrack(() => data.filters.q));
	let typeFilter = $state(untrack(() => data.filters.type));

	const typeOptions = [
		{ value: '', label: 'All types' },
		{ value: 'confidential', label: 'Confidential' },
		{ value: 'public', label: 'Public' }
	];

	function navigateWithFilters(next: { q?: string; type?: string; page?: number }) {
		const params = new URLSearchParams();
		const q = (next.q ?? search).trim();
		const type = next.type ?? typeFilter;
		const page = next.page ?? 1;
		if (q) params.set('q', q);
		if (type) params.set('type', type);
		if (page > 1) params.set('page', String(page));
		const query = params.toString();
		goto(query ? `/admin/clients?${query}` : '/admin/clients');
	}

	function applySearch(event: SubmitEvent) {
		event.preventDefault();
		navigateWithFilters({ q: search, page: 1 });
	}

	function clearFilters() {
		search = '';
		typeFilter = '';
		goto('/admin/clients');
	}

	const activeFilterCount = $derived(data.filters.type ? 1 : 0);
	const hasFilters = $derived(Boolean(data.filters.q || data.filters.type));

	async function copyClientId(event: MouseEvent, clientId: string) {
		event.preventDefault();
		event.stopPropagation();
		try {
			await navigator.clipboard.writeText(clientId);
			toasts.push({
				title: 'Copied',
				description: `Copied client ID ${clientId}.`,
				variant: 'success',
				durationMs: 3000
			});
		} catch {
			toasts.push({
				title: 'Copy failed',
				description: 'Select and copy the client ID manually.',
				variant: 'danger',
				durationMs: 4000
			});
		}
	}
</script>

<svelte:head>
	<title>Applications — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="client-management">
		<AdminPageHeading
			eyebrow="Identity clients"
			title="Applications"
			description="Manage the applications that use this organization for sign-in."
		>
			{#snippet actions()}
				<a class="register-link btn btn-primary" href="/admin/clients/new">
					<Plus size={17} aria-hidden="true" />
					Register application
				</a>
			{/snippet}
		</AdminPageHeading>

		{#if data.deleted}
			<Callout variant="success">Application deleted and its refresh tokens revoked.</Callout>
		{/if}

		{#if data.pagination.total > 0 || hasFilters}
			<form class="server-toolbar" onsubmit={applySearch}>
				<div class="search-wrap">
					<Search size={15} class="search-icon" aria-hidden="true" />
					<Input
						type="search"
						autocomplete="off"
						aria-label="Search applications"
						placeholder="Filter by name or client ID…"
						bind:value={search}
					/>
				</div>
				<Button type="submit" variant="outline" size="sm">Search</Button>
				<FilterPopover activeCount={activeFilterCount} label="Filter applications">
					<div class="filter-fields">
						<label class="filter-label">
							<span>Client type</span>
							<Select
								options={typeOptions}
								bind:value={typeFilter}
								onchange={() => navigateWithFilters({ type: typeFilter, page: 1 })}
							/>
						</label>
						{#if hasFilters}
							<Button type="button" variant="ghost" size="sm" onclick={clearFilters}>
								Clear filters
							</Button>
						{/if}
					</div>
				</FilterPopover>
			</form>

			{#if data.clients.length > 0}
				<ul class="application-list" aria-label="Registered applications">
					{#each data.clients as client (client.clientId)}
						<li>
							<Card className="application-card">
								<div class="application-row">
									<a
										class="application-link"
										href={`/admin/clients/${encodeURIComponent(client.clientId)}`}
									>
										<span class="application-icon">
											<AppWindow size={21} strokeWidth={1.7} aria-hidden="true" />
										</span>
										<span class="application-copy">
											<span class="application-name">{client.clientName}</span>
											<code>{client.clientId}</code>
											<span class="application-methods">
												{#if client.passkeyLoginEnabled}Passkeys{/if}
												{#if client.passkeyLoginEnabled && client.passwordLoginEnabled} · {/if}
												{#if client.passwordLoginEnabled}Passwords{/if}
											</span>
										</span>
										<span class="application-meta">
											<span class="client-kind">{client.clientType}</span>
											<span class="open-action">
												Open settings
												<ArrowRight size={16} aria-hidden="true" />
											</span>
										</span>
									</a>
									<div class="copy-action">
										<AdminTooltip content={`Copy ${client.clientId}`}>
											<Button
												type="button"
												variant="ghost"
												class="btn-icon"
												aria-label={`Copy client ID for ${client.clientName}`}
												onclick={(event) => copyClientId(event, client.clientId)}
											>
												<Copy size={16} aria-hidden="true" />
											</Button>
										</AdminTooltip>
									</div>
								</div>
							</Card>
						</li>
					{/each}
				</ul>
				<ServerPagination
					page={data.pagination.page}
					pageSize={data.pagination.pageSize}
					total={data.pagination.total}
					onpagechange={(nextPage) => navigateWithFilters({ page: nextPage })}
				/>
			{:else}
				<Card className="empty-state">
					<h2>No matching applications</h2>
					<p>Try a different name, client ID, or application type.</p>
				</Card>
			{/if}
		{:else}
			<Card className="empty-state">
				<AppWindow size={24} strokeWidth={1.7} aria-hidden="true" />
				<h2>No applications yet</h2>
				<p>Register an application to connect it to AuthForest sign-in.</p>
				<a class="register-link btn btn-primary" href="/admin/clients/new">
					<Plus size={17} aria-hidden="true" />
					Register your first application
				</a>
			</Card>
		{/if}
	</main>
</AdminShell>

<style>
	.client-management {
		width: 100%;
		margin: 0;
		padding-block-end: 4rem;
	}

	.register-link {
		display: inline-flex;
		min-block-size: 2.8rem;
		align-items: center;
		justify-content: center;
		gap: 0.55rem;
		text-decoration: none;
	}

	.server-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.65rem;
		margin-block-end: 1rem;
	}

	.search-wrap {
		position: relative;
		display: flex;
		align-items: center;
		flex: 1 1 16rem;
		max-inline-size: 26rem;
	}

	.filter-fields {
		display: grid;
		gap: 0.75rem;
		min-inline-size: 13rem;
	}

	.filter-label {
		display: grid;
		gap: 0.35rem;
		font-size: 0.82rem;
		font-weight: 600;
		color: var(--ns-muted);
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

	.application-list {
		display: grid;
		gap: 0.8rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	:global(.application-card) {
		padding: 0;
		transition:
			border-color var(--ns-duration-fast) var(--ns-ease),
			translate var(--ns-duration-fast) var(--ns-ease);
	}

	.application-row {
		display: flex;
		align-items: center;
		padding-inline-end: 0.65rem;
	}

	.application-link {
		flex: 1;
		min-inline-size: 0;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 1rem;
		padding: 1.15rem;
		color: inherit;
		text-decoration: none;
	}

	.copy-action {
		flex-shrink: 0;
	}

	.application-link:focus-visible {
		outline: 3px solid var(--ns-primary);
		outline-offset: 3px;
		border-radius: var(--ns-radius-lg);
	}

	.application-list li:hover :global(.application-card) {
		border-color: var(--ns-primary-border);
		translate: 0 -1px;
	}

	.application-icon {
		display: grid;
		inline-size: 2.8rem;
		block-size: 2.8rem;
		place-items: center;
		border-radius: var(--ns-radius-md);
		background: var(--ns-primary-soft);
		color: var(--ns-primary);
	}

	.application-copy {
		display: grid;
		min-inline-size: 0;
		gap: 0.25rem;
	}

	.application-name {
		font-size: 1rem;
		font-weight: 680;
		letter-spacing: -0.02em;
	}

	code {
		overflow-wrap: anywhere;
		color: var(--ns-muted);
		font-size: 0.76rem;
	}

	.application-methods {
		color: var(--ns-muted);
		font-size: 0.8rem;
	}

	.application-meta {
		display: grid;
		justify-items: end;
		gap: 0.75rem;
	}

	.client-kind {
		padding: 0.25rem 0.55rem;
		border: 1px solid var(--ns-border);
		border-radius: 999px;
		color: var(--ns-muted);
		font-size: 0.7rem;
		font-weight: 650;
		text-transform: capitalize;
	}

	.open-action {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		color: var(--ns-primary);
		font-size: 0.82rem;
		font-weight: 650;
	}

	:global(.empty-state) {
		display: grid;
		justify-items: start;
		gap: 0.7rem;
		padding: clamp(1.25rem, 4vw, 2rem);
	}

	:global(.empty-state > svg) {
		color: var(--ns-primary);
	}

	:global(.empty-state h2),
	:global(.empty-state p) {
		margin: 0;
	}

	:global(.empty-state h2) {
		font-size: 1.2rem;
		letter-spacing: -0.025em;
	}

	:global(.empty-state p) {
		color: var(--ns-muted);
		line-height: 1.6;
	}

	@media (max-width: 40rem) {
		.application-link {
			grid-template-columns: auto minmax(0, 1fr);
		}

		.application-meta {
			grid-column: 2;
			display: flex;
			align-items: center;
			justify-content: space-between;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		:global(.application-card) {
			transition: none;
		}
	}
</style>
