<script lang="ts">
	import { goto } from '$app/navigation';
	import { untrack } from 'svelte';
	import { Search, UserRoundPlus } from 'lucide-svelte';
	import AdminShell from '#components/AdminShell';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminDataTable from '#components/admin/AdminDataTable.svelte';
	import AdminUserTableRow from '#components/admin/AdminUserTableRow.svelte';
	import AdminCreateUserDialogContent from '#components/admin/AdminCreateUserDialogContent.svelte';
	import EnrollmentLinkDialogContent from '#components/admin/EnrollmentLinkDialogContent.svelte';
	import ServerPagination from '#components/admin/ServerPagination.svelte';
	import Button from '#components/ui/Button.svelte';
	import FilterPopover from '#components/ui/FilterPopover.svelte';
	import Input from '#components/ui/Input.svelte';
	import Select from '#components/ui/Select.svelte';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { AdminUser } from '#types/admin';
	import type { PageProps } from './$types';

	let { data, form: actionData }: PageProps = $props();
	const { dialogs } = getUiServices();
	let lastEnrollmentLink = '';

	let search = $state(untrack(() => data.filters.q));
	let roleFilter = $state(untrack(() => data.filters.roleId));

	const roleOptions = $derived([
		{ value: '', label: 'All roles' },
		...data.roles.map((role) => ({ value: role.id, label: role.name }))
	]);

	function navigateWithFilters(next: { q?: string; roleId?: string; page?: number }) {
		const params = new URLSearchParams();
		const q = (next.q ?? search).trim();
		const roleId = next.roleId ?? roleFilter;
		const page = next.page ?? 1;
		if (q) params.set('q', q);
		if (roleId) params.set('roleId', roleId);
		if (page > 1) params.set('page', String(page));
		const query = params.toString();
		goto(query ? `/admin/users?${query}` : '/admin/users');
	}

	function applySearch(event: SubmitEvent) {
		event.preventDefault();
		navigateWithFilters({ q: search, page: 1 });
	}

	function clearFilters() {
		search = '';
		roleFilter = '';
		goto('/admin/users');
	}

	const activeFilterCount = $derived(data.filters.roleId ? 1 : 0);

	function openCreateUserDialog() {
		dialogs.open({
			title: 'Create a passkey-first user',
			description: 'The new user starts without a password. Share the one-time enrollment link privately.',
			component: AdminCreateUserDialogContent,
			props: { formData: data.forms.createUser }
		});
	}

	function userSearchText(user: AdminUser) {
		const roleNames = data.roles
			.filter((role) => user.roleIds.includes(role.id))
			.map((role) => role.name);
		return [user.username, user.email, user.firstName, user.lastName, ...roleNames].join(' ');
	}

	$effect(() => {
		const link = actionData?.enrollmentLink;
		if (!link || link === lastEnrollmentLink) return;
		lastEnrollmentLink = link;
		dialogs.open({
			title: 'Enrollment link',
			description: 'Share this link privately. It can be used once and expires in ten minutes.',
			component: EnrollmentLinkDialogContent,
			props: { link }
		});
	});
</script>

<svelte:head>
	<title>Users — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="management">
		<AdminPageHeading
			eyebrow={data.organization.slug}
			title="Users"
			description="Manage organization members, assigned roles, profiles, and passkey-first enrollment."
		>
			{#snippet actions()}
				<Button onclick={openCreateUserDialog}>
					<UserRoundPlus size={17} aria-hidden="true" />
					Create user
				</Button>
			{/snippet}
		</AdminPageHeading>

		<form class="server-toolbar" onsubmit={applySearch}>
			<div class="search-wrap">
				<Search size={15} class="search-icon" aria-hidden="true" />
				<Input
					type="search"
					autocomplete="off"
					aria-label="Search users"
					placeholder="Search username, email, or name…"
					bind:value={search}
				/>
			</div>
			<Button type="submit" variant="outline" size="sm">Search</Button>
			<FilterPopover activeCount={activeFilterCount} label="Filter users">
				<div class="filter-fields">
					<label class="filter-label">
						<span>Role</span>
						<Select
							options={roleOptions}
							bind:value={roleFilter}
							onchange={() => navigateWithFilters({ roleId: roleFilter, page: 1 })}
						/>
					</label>
					{#if data.filters.q || data.filters.roleId}
						<Button type="button" variant="ghost" size="sm" onclick={clearFilters}>
							Clear filters
						</Button>
					{/if}
				</div>
			</FilterPopover>
		</form>

		<AdminDataTable
			caption="Organization users"
			rows={data.users}
			getRowKey={(user) => user.id}
			getSearchText={userSearchText}
			hideSearch
			columnCount={5}
			emptyMessage="No users match your criteria."
		>
			{#snippet header()}
				<tr>
					<th scope="col">User</th>
					<th scope="col">Email</th>
					<th scope="col">Roles</th>
					<th scope="col">Passkeys</th>
					<th scope="col">Actions</th>
				</tr>
			{/snippet}
			{#snippet row(user)}
				<AdminUserTableRow
					{user}
					roles={data.roles}
					currentAdminId={data.currentAdminId}
					organizationName={data.organization.name}
					canManageGlobalProfile={data.isPlatformAdmin}
					canManagePasskeys={data.isPlatformAdmin}
					forms={data.forms}
				/>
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
	.management {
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
		min-inline-size: 13rem;
	}

	.filter-label {
		display: grid;
		gap: 0.35rem;
		font-size: 0.82rem;
		font-weight: 600;
		color: var(--ns-muted);
	}
</style>
