<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import { KeyRound, Pencil } from 'lucide-svelte';
	import Button from '#components/ui/Button.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import AdminRemoveUserForm from '#components/admin/AdminRemoveUserForm.svelte';
	import AdminUserManagementDialogContent from '#components/admin/AdminUserManagementDialogContent.svelte';
	import { AdminInviteUserSchema } from '#schemas/admin-user.schema';
	import { withFormData } from '#utils/superforms';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { AdminUserManagementProps } from '#types/admin';

	let {
		user,
		roles,
		currentAdminId,
		organizationName,
		canManageGlobalProfile,
		canManagePasskeys,
		forms
	}: AdminUserManagementProps = $props();

	const { dialogs } = getUiServices();
	const roleNames = $derived(
		roles.filter((role) => user.roleIds.includes(role.id)).map((role) => role.name)
	);
	const inviteForm = superForm(
		untrack(() =>
			withFormData(forms.inviteUser, `admin-user-invite-${user.id}`, { userId: user.id })
		),
		{
			validators: valibotClient(AdminInviteUserSchema)
		}
	);
	const { form: invite, enhance: inviteEnhance, submitting: inviteSubmitting } = inviteForm;

	function openManagementDialog() {
		dialogs.open({
			title: user.username,
			description: 'Manage profile details, organization roles, and passkeys.',
			component: AdminUserManagementDialogContent,
			props: {
				user,
				roles,
				currentAdminId,
				organizationName,
				canManageGlobalProfile,
				canManagePasskeys,
				forms
			}
		});
	}
</script>

<tr>
	<th scope="row">
		<span class="username">{user.username}</span>
		{#if user.firstName || user.lastName}
			<span class="secondary">{[user.firstName, user.lastName].filter(Boolean).join(' ')}</span>
		{/if}
	</th>
	<td>{user.email}</td>
	<td>
		{#if roleNames.length}
			<div class="role-tags">
				{#each roleNames as roleName (roleName)}
					<span class="role-tag">{roleName}</span>
				{/each}
			</div>
		{:else}
			<span class="secondary">No roles</span>
		{/if}
	</td>
	<td>{user.passkeys.length}</td>
	<td>
		<div class="row-actions" role="group" aria-label={`Actions for ${user.username}`}>
			<AdminTooltip content={`Manage ${user.username}`}>
				<Button
					variant="ghost"
					class="btn-icon"
					aria-label={`Manage ${user.username}`}
					onclick={openManagementDialog}
				>
					<Pencil size={16} aria-hidden="true" />
				</Button>
			</AdminTooltip>
			{#if canManagePasskeys}
				<form method="POST" action="?/invite" use:inviteEnhance>
					<HiddenInput name="userId" value={$invite.userId} />
					<AdminTooltip content={`Create enrollment link for ${user.username}`}>
						<Button
							type="submit"
							variant="ghost"
							class="btn-icon"
							aria-label={`Create enrollment link for ${user.username}`}
							loading={$inviteSubmitting}
						>
							<KeyRound size={16} aria-hidden="true" />
						</Button>
					</AdminTooltip>
				</form>
			{/if}
			<AdminRemoveUserForm
				userId={user.id}
				username={user.username}
				{organizationName}
				{roleNames}
				passkeyCount={user.passkeys.length}
				formData={forms.deleteUser}
			/>
		</div>
	</td>
</tr>

<style>
	th[scope='row'] {
		min-inline-size: 9rem;
		text-align: start;
	}

	.username,
	.secondary {
		display: block;
	}

	.username {
		font-weight: 650;
	}

	.secondary {
		margin-block-start: 0.2rem;
		color: var(--ns-muted);
		font-size: 0.8rem;
	}

	.role-tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
	}

	.role-tag {
		padding: 0.15rem 0.45rem;
		border: 1px solid var(--ns-border);
		border-radius: 999px;
		color: var(--ns-muted);
		font-size: 0.75rem;
		white-space: nowrap;
	}

	.row-actions {
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
		white-space: nowrap;
	}

	.row-actions form {
		display: inline-flex;
		margin: 0;
	}
</style>
