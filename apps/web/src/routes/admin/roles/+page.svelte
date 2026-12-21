<script lang="ts">
	import { Pencil, Plus } from 'lucide-svelte';
	import AdminDeleteRoleForm from '#components/admin/AdminDeleteRoleForm.svelte';
	import AdminDataTable from '#components/admin/AdminDataTable.svelte';
	import AdminCreateRoleDialogContent from '#components/admin/AdminCreateRoleDialogContent.svelte';
	import AdminEditRoleDialogContent from '#components/admin/AdminEditRoleDialogContent.svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import Button from '#components/ui/Button.svelte';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const { dialogs } = getUiServices();

	function openCreateRoleDialog() {
		dialogs.open({
			title: 'Create a role',
			description: 'Add an organization-scoped role for managing application access.',
			component: AdminCreateRoleDialogContent,
			props: { formData: data.forms.createRole }
		});
	}

	function openEditRoleDialog(role: (typeof data.roles)[number]) {
		dialogs.open({
			title: `Edit ${role.name}`,
			description: 'Update this custom role. Existing assignments are preserved.',
			component: AdminEditRoleDialogContent,
			props: { formData: data.forms.updateRole, role }
		});
	}

	function roleSearchText(role: (typeof data.roles)[number]) {
		return [role.name, role.description ?? '', role.assignedUsers].join(' ');
	}

	function isBuiltInRole(role: (typeof data.roles)[number]) {
		return role.isSystem || ['admin', 'user'].includes(role.name);
	}
</script>

<svelte:head>
	<title>Roles — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="roles-page">
		<AdminPageHeading
			eyebrow={data.organization.slug}
			title="Roles"
			description="Define organization-level access roles and review where each role is assigned."
		>
			{#snippet actions()}
				<Button onclick={openCreateRoleDialog}>
					<Plus size={17} aria-hidden="true" />
					Create role
				</Button>
			{/snippet}
		</AdminPageHeading>

		<AdminDataTable
			caption="Organization roles"
			rows={data.roles}
			getRowKey={(role) => role.id}
			getSearchText={roleSearchText}
			columnCount={4}
			emptyMessage="No roles match this search."
		>
			{#snippet header()}
				<tr>
					<th scope="col">Role</th>
					<th scope="col">Description</th>
					<th scope="col">Assignments</th>
					<th scope="col">Actions</th>
				</tr>
			{/snippet}
			{#snippet row(role)}
				<tr>
					<th scope="row">
						<span class="role-name">{role.name}</span>
						{#if isBuiltInRole(role)}
							<span class="role-badge">Built-in</span>
						{/if}
					</th>
					<td>{role.description || 'No description provided.'}</td>
					<td>{role.assignedUsers}</td>
					<td>
						<div class="row-actions" role="group" aria-label={`Actions for ${role.name}`}>
							{#if !isBuiltInRole(role)}
								<AdminTooltip content={`Edit ${role.name}`}>
									<Button
										variant="ghost"
										class="btn-icon"
										aria-label={`Edit ${role.name}`}
										onclick={() => openEditRoleDialog(role)}
									>
										<Pencil size={16} aria-hidden="true" />
									</Button>
								</AdminTooltip>
								<AdminDeleteRoleForm
									roleId={role.id}
									roleName={role.name}
									assignedUsers={role.assignedUsers}
									formData={data.forms.deleteRole}
								/>
							{/if}
						</div>
					</td>
				</tr>
			{/snippet}
		</AdminDataTable>
	</main>
</AdminShell>

<style>
	.roles-page {
		padding-block-end: 4rem;
	}

	.role-name {
		font-weight: 650;
	}

	.role-badge {
		display: block;
		margin-block-start: 0.2rem;
		color: var(--ns-muted);
		font-size: 0.75rem;
	}

	.row-actions {
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
		white-space: nowrap;
	}
</style>
