<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { untrack } from 'svelte';
	import { AppWindow, Search, Trash2, UserX } from 'lucide-svelte';
	import AdminDataTable from '#components/admin/AdminDataTable.svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import ServerPagination from '#components/admin/ServerPagination.svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import Button from '#components/ui/Button.svelte';
	import FilterPopover from '#components/ui/FilterPopover.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import Input from '#components/ui/Input.svelte';
	import Select from '#components/ui/Select.svelte';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const { confirmations, toasts } = getUiServices();

	let search = $state(untrack(() => data.filters.q));
	let clientFilter = $state(untrack(() => data.filters.clientId));

	const clientOptions = $derived([
		{ value: '', label: 'All applications' },
		...data.clients.map((client) => ({ value: client.clientId, label: client.clientName }))
	]);

	function navigateWithFilters(next: { q?: string; clientId?: string; page?: number }) {
		const params = new URLSearchParams();
		const q = (next.q ?? search).trim();
		const clientId = next.clientId ?? clientFilter;
		const page = next.page ?? 1;
		if (q) params.set('q', q);
		if (clientId) params.set('clientId', clientId);
		if (page > 1) params.set('page', String(page));
		const query = params.toString();
		goto(query ? `/admin/sessions?${query}` : '/admin/sessions');
	}

	function applySearch(event: SubmitEvent) {
		event.preventDefault();
		navigateWithFilters({ q: search, page: 1 });
	}

	function clearFilters() {
		search = '';
		clientFilter = '';
		goto('/admin/sessions');
	}

	const activeFilterCount = $derived((data.filters.clientId ? 1 : 0));

	function sessionSearchText(session: (typeof data.sessions)[number]) {
		return [session.username, session.email, session.clientName, session.clientId, session.scope].join(' ');
	}

	function formatTimestamp(iso: string) {
		const ms = Date.parse(iso);
		if (!Number.isFinite(ms)) return iso;
		return new Intl.DateTimeFormat(undefined, {
			dateStyle: 'medium',
			timeStyle: 'short'
		}).format(new Date(ms));
	}

	function enhanceWithConfirm(prompt: { title: string; message: string; confirmText: string }) {
		return async ({ cancel }: { cancel: () => void }) => {
			const confirmed = await confirmations.ask({ ...prompt, variant: 'danger' });
			if (!confirmed) {
				cancel();
				return;
			}
			return async ({
				result,
				update
			}: {
				result: { type: string; data?: Record<string, unknown> };
				update: () => Promise<void>;
			}) => {
				await update();
				const form = result.data?.form as { message?: string } | undefined;
				const text = typeof form?.message === 'string' ? form.message : undefined;
				if (result.type === 'success') {
					toasts.push({
						title: 'Action completed',
						description: text ?? 'Sessions updated.',
						variant: 'success',
						durationMs: 5000
					});
				} else if (result.type === 'failure') {
					toasts.push({
						title: 'Action could not be completed',
						description: text ?? 'Could not revoke session.',
						variant: 'danger',
						durationMs: 8000
					});
				}
			};
		};
	}
</script>

<svelte:head>
	<title>Sessions — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="sessions-page">
		<AdminPageHeading
			eyebrow={data.organization.slug}
			title="Sessions"
			description="Inspect and revoke active refresh-token sessions issued for applications in this organization."
		/>

		<form class="server-toolbar" onsubmit={applySearch}>
			<div class="search-wrap">
				<Search size={15} class="search-icon" aria-hidden="true" />
				<Input
					type="search"
					autocomplete="off"
					aria-label="Search sessions"
					placeholder="Search user, email, application, or scope…"
					bind:value={search}
				/>
			</div>
			<Button type="submit" variant="outline" size="sm">Search</Button>
			<FilterPopover activeCount={activeFilterCount} label="Filter sessions">
				<div class="filter-fields">
					<label class="filter-label">
						<span>Application</span>
						<Select
							options={clientOptions}
							bind:value={clientFilter}
							onchange={() => navigateWithFilters({ clientId: clientFilter, page: 1 })}
						/>
					</label>
					{#if data.filters.q || data.filters.clientId}
						<Button type="button" variant="ghost" size="sm" onclick={clearFilters}>
							Clear filters
						</Button>
					{/if}
				</div>
			</FilterPopover>
		</form>

		<AdminDataTable
			caption="Active sessions"
			rows={data.sessions}
			getRowKey={(session) => session.jti}
			getSearchText={sessionSearchText}
			hideSearch
			columnCount={5}
			emptyMessage="No active sessions match your criteria."
		>
			{#snippet header()}
				<tr>
					<th scope="col">User</th>
					<th scope="col">Application</th>
					<th scope="col">Scope</th>
					<th scope="col">Expires</th>
					<th scope="col">Actions</th>
				</tr>
			{/snippet}
			{#snippet row(session)}
				<tr>
					<th scope="row">
						<div class="cell-primary">{session.username}</div>
						<div class="cell-secondary">{session.email}</div>
					</th>
					<td>
						<div class="cell-primary">{session.clientName}</div>
						<div class="cell-secondary">{session.clientId}</div>
					</td>
					<td><code class="scope-chip">{session.scope}</code></td>
					<td>
						<div class="cell-primary">{formatTimestamp(session.expiresAt)}</div>
						<div class="cell-secondary">Issued {formatTimestamp(session.issuedAt)}</div>
					</td>
					<td>
						<div class="row-actions" role="group" aria-label={`Actions for ${session.username}`}>
							<form
								method="POST"
								action="?/revokeSession"
								use:enhance={enhanceWithConfirm({
									title: 'Revoke this session?',
									message: `End ${session.username}'s active session for ${session.clientName}?`,
									confirmText: 'Revoke session'
								})}
							>
								<HiddenInput name="jti" value={session.jti} />
								<AdminTooltip content="Revoke this session">
									<Button
										type="submit"
										variant="ghost"
										class="btn-icon danger-action"
										aria-label={`Revoke session for ${session.username} on ${session.clientName}`}
									>
										<Trash2 size={16} aria-hidden="true" />
									</Button>
								</AdminTooltip>
							</form>
							<form
								method="POST"
								action="?/revokeUserSessions"
								use:enhance={enhanceWithConfirm({
									title: `Revoke all sessions for ${session.username}?`,
									message: 'This signs the user out of all applications in this organization.',
									confirmText: 'Revoke user sessions'
								})}
							>
								<HiddenInput name="userId" value={session.userId} />
								<AdminTooltip content={`Revoke all sessions for ${session.username}`}>
									<Button
										type="submit"
										variant="ghost"
										class="btn-icon danger-action"
										aria-label={`Revoke all sessions for ${session.username}`}
									>
										<UserX size={16} aria-hidden="true" />
									</Button>
								</AdminTooltip>
							</form>
							<form
								method="POST"
								action="?/revokeClientSessions"
								use:enhance={enhanceWithConfirm({
									title: `Revoke all sessions for ${session.clientName}?`,
									message: 'All users will need to re-authenticate with this application.',
									confirmText: 'Revoke app sessions'
								})}
							>
								<HiddenInput name="clientId" value={session.clientId} />
								<AdminTooltip content={`Revoke all sessions for ${session.clientName}`}>
									<Button
										type="submit"
										variant="ghost"
										class="btn-icon danger-action"
										aria-label={`Revoke all sessions for ${session.clientName}`}
									>
										<AppWindow size={16} aria-hidden="true" />
									</Button>
								</AdminTooltip>
							</form>
						</div>
					</td>
				</tr>
			{/snippet}
		</AdminDataTable>

		<ServerPagination
			page={data.pagination.page}
			pageSize={data.pagination.pageSize}
			total={data.pagination.total}
			onpagechange={(nextPage) => navigateWithFilters({ page: nextPage })}
		/>
	</main>
</AdminShell>

<style>
	.sessions-page {
		padding-block-end: 4rem;
	}

	.server-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.65rem;
		margin-block-end: 0.9rem;
	}

	.search-wrap {
		position: relative;
		display: flex;
		align-items: center;
		flex: 1 1 16rem;
		max-inline-size: 26rem;
	}

	.search-wrap :global(.search-icon) {
		position: absolute;
		inset-inline-start: 0.75rem;
		color: var(--ns-muted);
		pointer-events: none;
	}

	.search-wrap :global(input) {
		padding-inline-start: 2.25rem;
	}

	.filter-fields {
		display: grid;
		gap: 0.75rem;
		min-inline-size: 14rem;
	}

	.filter-label {
		display: grid;
		gap: 0.35rem;
		font-size: 0.82rem;
		font-weight: 600;
		color: var(--ns-muted);
	}

	.cell-primary {
		font-weight: 600;
	}

	.cell-secondary {
		color: var(--ns-muted);
		font-size: 0.78rem;
		margin-block-start: 0.15rem;
	}

	.scope-chip {
		font-size: 0.78rem;
		color: var(--ns-muted);
	}

	.row-actions {
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
		white-space: nowrap;
	}

	.row-actions form {
		margin: 0;
	}
</style>
