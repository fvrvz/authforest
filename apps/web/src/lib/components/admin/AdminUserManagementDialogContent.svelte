<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import Button from '#components/ui/Button.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import FormField from '#components/form/FormField.svelte';
	import AdminDeletePasskeyForm from '#components/admin/AdminDeletePasskeyForm.svelte';
	import AdminRemoveRoleForm from '#components/admin/AdminRemoveRoleForm.svelte';
	import {
		AdminUpdateUserProfileSchema,
		AdminUserRoleSchema
	} from '#schemas/admin-user.schema';
	import { withFormData } from '#utils/superforms';
	import Select from '@nostyle/svelte/components/Select.svelte';
	import type { AdminRole, AdminUser, AdminUserManagementProps } from '#types/admin';

	let {
		user,
		roles,
		currentAdminId,
		organizationName,
		canManageGlobalProfile,
		canManagePasskeys,
		forms,
		onClose
	}: AdminUserManagementProps & { onClose: () => void } = $props();

	const profileForm = superForm(
		untrack(() =>
			withFormData(forms.updateUser, `admin-user-update-${user.id}`, {
				userId: user.id,
				email: user.email,
				firstName: user.firstName,
				lastName: user.lastName
			})
		),
		{
			validators: valibotClient(AdminUpdateUserProfileSchema),
			validationMethod: 'onblur',
			onResult: ({ result }) => {
				if (result.type === 'success') onClose();
			}
		}
	);
	const { form: profile, enhance: profileEnhance, submitting: profileSubmitting } = profileForm;

	const assignableRoles = $derived(roles.filter((role) => !user.roleIds.includes(role.id)));
	const userRoleForm = superForm(
		untrack(() =>
			withFormData(forms.userRole, `admin-user-role-assign-${user.id}`, {
				userId: user.id,
				roleId: roles.find((role) => !user.roleIds.includes(role.id))?.id ?? ''
			})
		),
		{
			validators: valibotClient(AdminUserRoleSchema),
			validationMethod: 'onblur',
			onResult: ({ result }) => {
				if (result.type === 'success') onClose();
			}
		}
	);
	const {
		form: assignment,
		enhance: assignmentEnhance,
		submitting: assignmentSubmitting,
		errors: assignmentErrors,
		message: assignmentMessage
	} = userRoleForm;

	const assignedRoles = $derived(roles.filter((role) => user.roleIds.includes(role.id)));
	const roleOptions = $derived(
		assignableRoles.map((role: AdminRole) => ({ value: role.id, label: role.name }))
	);
</script>

<div class="user-management-dialog">
	{#if canManageGlobalProfile}
		<section aria-labelledby="user-profile-heading">
			<h3 id="user-profile-heading">Profile</h3>
			<form method="POST" action="?/update" use:profileEnhance>
				<HiddenInput name="userId" value={$profile.userId} />
				<FormField
					form={profileForm}
					name="email"
					label="Email"
					type="email"
					autocomplete="email"
					maxlength={160}
				/>
				<FormField form={profileForm} name="firstName" label="First name" maxlength={80} />
				<FormField form={profileForm} name="lastName" label="Last name" maxlength={80} />
				<Button type="submit" loading={$profileSubmitting}>Save profile</Button>
			</form>
		</section>
	{/if}

	<section aria-labelledby="user-roles-heading">
		<h3 id="user-roles-heading">Organization roles</h3>
		{#if assignedRoles.length}
			<ul class="role-list">
				{#each assignedRoles as role (role.id)}
					<li>
						<span>{role.name}</span>
						{#if !(user.id === currentAdminId && role.name === 'admin')}
							<AdminRemoveRoleForm
								userId={user.id}
								username={user.username}
								roleId={role.id}
								roleName={role.name}
								formData={forms.userRole}
							/>
						{/if}
					</li>
				{/each}
			</ul>
		{:else}
			<p class="muted">No organization roles are assigned.</p>
		{/if}

		{#if assignableRoles.length}
			<form class="assign-role-form" method="POST" action="?/assignRole" use:assignmentEnhance>
				<HiddenInput name="userId" value={$assignment.userId} />
				<Select
					label="Assign role"
					options={roleOptions}
					bind:value={$assignment.roleId}
				/>
				<HiddenInput name="roleId" value={$assignment.roleId} />
				{#if $assignmentErrors.roleId?.[0]}
					<p class="field-error" role="alert">{$assignmentErrors.roleId[0]}</p>
				{/if}
				{#if $assignmentMessage}
					<p class="form-message" role="status">{$assignmentMessage}</p>
				{/if}
				<Button type="submit" loading={$assignmentSubmitting}>Assign role</Button>
			</form>
		{:else}
			<p class="muted">This user already has every available role.</p>
		{/if}
	</section>

	<section aria-labelledby="user-passkeys-heading">
		<h3 id="user-passkeys-heading">Passkeys</h3>
		{#if canManagePasskeys}
			<p class="muted">{user.passkeys.length} registered</p>
			{#if user.passkeys.length}
				<ul class="passkey-list">
					{#each user.passkeys as passkey (passkey.id)}
						<li>
							<span>Registered {passkey.createdAt.slice(0, 10)}</span>
							<AdminDeletePasskeyForm
								passkeyId={passkey.id}
								username={user.username}
								createdAt={passkey.createdAt.slice(0, 10)}
								formData={forms.deletePasskey}
							/>
						</li>
					{/each}
				</ul>
			{/if}
			<p class="muted">Use the key action in the user table to issue a new enrollment link.</p>
		{:else}
			<p class="muted">Only platform administrators can manage global passkeys.</p>
		{/if}
	</section>

	<p class="account-note">
		Removing a user from {organizationName} does not delete their global account or other memberships.
	</p>
</div>

<style>
	.user-management-dialog {
		display: grid;
		gap: 1.25rem;
	}

	section {
		display: grid;
		gap: 0.65rem;
	}

	h3 {
		margin: 0;
		font-size: 0.98rem;
	}

	section form {
		display: grid;
		gap: 0.75rem;
	}

	.role-list,
	.passkey-list {
		display: grid;
		gap: 0.35rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.role-list li,
	.passkey-list li {
		display: flex;
		min-block-size: 2.5rem;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding-inline: 0.75rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-sm);
	}

	.role-list li :global(form),
	.passkey-list li :global(form) {
		margin: 0;
	}

	.assign-role-form {
		margin-block-start: 0.5rem;
	}

	.field-error {
		margin: 0;
		color: var(--ns-danger);
		font-size: 0.8rem;
	}

	.form-message,
	.muted,
	.account-note {
		margin: 0;
		color: var(--ns-muted);
		font-size: 0.84rem;
		line-height: 1.5;
	}

	.account-note {
		padding-block-start: 0.75rem;
		border-block-start: 1px solid var(--ns-border);
	}
</style>
