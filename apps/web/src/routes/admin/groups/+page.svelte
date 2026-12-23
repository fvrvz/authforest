<script lang="ts">
	import { Pencil, Plus, Shield, Users } from 'lucide-svelte';
	import AdminCreateGroupDialogContent from '#components/admin/AdminCreateGroupDialogContent.svelte';
	import AdminDataTable from '#components/admin/AdminDataTable.svelte';
	import AdminDeleteGroupForm from '#components/admin/AdminDeleteGroupForm.svelte';
	import AdminEditGroupDialogContent from '#components/admin/AdminEditGroupDialogContent.svelte';
	import AdminGroupMembersDialogContent from '#components/admin/AdminGroupMembersDialogContent.svelte';
	import AdminGroupRolesDialogContent from '#components/admin/AdminGroupRolesDialogContent.svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import Button from '#components/ui/Button.svelte';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const { dialogs } = getUiServices();

	function openCreateGroupDialog() {
		dialogs.open({
			title: 'Create a group',
			description: 'Organize members inside this organization into named groups.',
			component: AdminCreateGroupDialogContent,
			props: { formData: data.forms.createGroup }
		});
	}

	function openEditGroupDialog(group: (typeof data.groups)[number]) {
		dialogs.open({
			title: `Edit ${group.name}`,
			description: 'Update this group name or description. Existing members are preserved.',
			component: AdminEditGroupDialogContent,
			props: { formData: data.forms.updateGroup, group }
		});
	}

	function openMembersDialog(group: (typeof data.groups)[number]) {
		dialogs.open({
			title: `Members of ${group.name}`,
			description: 'Add or remove active organization members in this group.',
			component: AdminGroupMembersDialogContent,
			props: {
				group,
				members: data.members,
				addMemberFormData: data.forms.addMember,
				removeMemberFormData: data.forms.removeMember
			}
		});
	}

	function openRolesDialog(group: (typeof data.groups)[number]) {
		dialogs.open({
			title: `Mapped roles for ${group.name}`,
			description:
				'Members of this group automatically inherit these roles in OIDC org_roles claims.',
			component: AdminGroupRolesDialogContent,
			props: {
				group,
				roles: data.roles,
				addRoleFormData: data.forms.addRole,
				removeRoleFormData: data.forms.removeRole
			}
		});
	}

	function groupSearchText(group: (typeof data.groups)[number]) {
		return [group.name, group.description ?? '', group.memberCount].join(' ');
	}
</script>

<svelte:head>
	<title>Groups — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="groups-page">
		<AdminPageHeading
			eyebrow={data.organization.slug}
			title="Groups"
			description="Organize members within this organization into named groups. Group names are emitted as the org_groups claim in OIDC access and ID tokens."
		>
			{#snippet actions()}
				<Button onclick={openCreateGroupDialog}>
					<Plus size={17} aria-hidden="true" />
					Create group
				</Button>
			{/snippet}
		</AdminPageHeading>

		<AdminDataTable
			caption="Organization groups"
			rows={data.groups}
			getRowKey={(group) => group.id}
			getSearchText={groupSearchText}
			columnCount={5}
			emptyMessage="No groups yet. Create a group to organize members."
		>
			{#snippet header()}
				<tr>
					<th scope="col">Group</th>
					<th scope="col">Description</th>
					<th scope="col">Members</th>
					<th scope="col">Mapped roles</th>
					<th scope="col">Actions</th>
				</tr>
			{/snippet}
			{#snippet row(group)}
				<tr>
					<th scope="row">
						<span class="group-name">{group.name}</span>
					</th>
					<td>{group.description || 'No description provided.'}</td>
					<td>{group.memberCount}</td>
					<td>{group.roleCount}</td>
					<td>
						<div class="row-actions" role="group" aria-label={`Actions for ${group.name}`}>
							<AdminTooltip content={`Manage mapped roles for ${group.name}`}>
								<Button
									variant="ghost"
									class="btn-icon"
									aria-label={`Manage mapped roles for ${group.name}`}
									onclick={() => openRolesDialog(group)}
								>
									<Shield size={16} aria-hidden="true" />
								</Button>
							</AdminTooltip>
							<AdminTooltip content={`Manage members of ${group.name}`}>
								<Button
									variant="ghost"
									class="btn-icon"
									aria-label={`Manage members of ${group.name}`}
									onclick={() => openMembersDialog(group)}
								>
									<Users size={16} aria-hidden="true" />
								</Button>
							</AdminTooltip>
							<AdminTooltip content={`Edit ${group.name}`}>
								<Button
									variant="ghost"
									class="btn-icon"
									aria-label={`Edit ${group.name}`}
									onclick={() => openEditGroupDialog(group)}
								>
									<Pencil size={16} aria-hidden="true" />
								</Button>
							</AdminTooltip>
							<AdminDeleteGroupForm
								groupId={group.id}
								groupName={group.name}
								memberCount={group.memberCount}
								formData={data.forms.deleteGroup}
							/>
						</div>
					</td>
				</tr>
			{/snippet}
		</AdminDataTable>
	</main>
</AdminShell>

<style>
	.groups-page {
		padding-block-end: 4rem;
	}

	.group-name {
		font-weight: 650;
	}

	.row-actions {
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
		white-space: nowrap;
	}
</style>
