<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import Button from '#components/ui/Button.svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import AccordionGroup from '#components/ui/AccordionGroup.svelte';
	import AccordionItem from '#components/ui/AccordionItem.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import FormField from '#components/form/FormField.svelte';
	import FormSelectField from '#components/form/FormSelectField.svelte';
	import AdminDeletePasskeyForm from '#components/admin/AdminDeletePasskeyForm.svelte';
	import AdminRemoveRoleForm from '#components/admin/AdminRemoveRoleForm.svelte';
	import {
		AdminDeleteUserSchema,
		AdminInviteUserSchema,
		AdminUpdateUserProfileSchema,
		AdminUserRoleSchema,
	} from '#schemas/admin-user.schema';
	import { withFormData } from '#utils/superforms';
	import { confirmBeforeSubmit } from '#utils/confirm-submit';
	import { getUiServices } from '#lib/ui/ui-services.ts';

	import type { AdminUserCardProps } from '#types/admin';

	let {
		user,
		roles,
		currentAdminId,
		organizationName,
		canManageGlobalProfile,
		canManagePasskeys,
		forms
	}: AdminUserCardProps = $props();
	const { confirmations } = getUiServices();

	const profileForm = superForm(
		untrack(() =>
			withFormData(forms.updateUser, `admin-user-update-${user.id}`, {
				userId: user.id,
				email: user.email,
				firstName: user.firstName,
				lastName: user.lastName
			})
		),
		{ validators: valibotClient(AdminUpdateUserProfileSchema), validationMethod: 'onblur' }
	);
	const {
		form: profile,
		enhance: profileEnhance,
		submitting: profileSubmitting
	} = profileForm;

	const assignRoleForm = superForm(
		untrack(() =>
			withFormData(forms.userRole, `admin-user-role-assign-${user.id}`, {
				userId: user.id,
				roleId: roles[0]?.id ?? ''
			})
		),
		{ validators: valibotClient(AdminUserRoleSchema), validationMethod: 'onblur' }
	);
	const {
		form: assignment,
		enhance: assignmentEnhance,
		submitting: assignmentSubmitting
	} = assignRoleForm;

	const inviteForm = superForm(
		untrack(() => withFormData(forms.inviteUser, `admin-user-invite-${user.id}`, { userId: user.id })),
		{ validators: valibotClient(AdminInviteUserSchema) }
	);
	const { form: invite, enhance: inviteEnhance, submitting: inviteSubmitting } = inviteForm;

	const deleteUserForm = superForm(
		untrack(() =>
			withFormData(forms.deleteUser, `admin-user-delete-${user.id}`, {
				userId: user.id,
				confirmation: ''
			})
		),
		{
			validators: valibotClient(AdminDeleteUserSchema),
			validationMethod: 'onsubmit',
			onSubmit: confirmBeforeSubmit(
				confirmations,
				() => ({
					title: 'Remove user from organization?',
					message: `Removing ${user.username} from ${organizationName} revokes access to its applications and refresh tokens. Their global account and other organization memberships remain.`,
					confirmText: 'Remove user',
					variant: 'danger'
				}),
				(formData) => {
					formData.set('confirmation', user.username);
					deleteUserForm.form.update((current) => ({
						...current,
						confirmation: user.username
					}));
				}
			)
		}
	);
	const {
		form: deletion,
		enhance: deleteEnhance,
		submitting: deleteSubmitting
	} = deleteUserForm;
</script>

<Card>
	<h2>{user.username}</h2>
	<p>{user.email}</p>
	{#if canManageGlobalProfile}
		<AccordionGroup>
			<AccordionItem title="Edit profile">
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
			</AccordionItem>
		</AccordionGroup>
	{:else}
		<p>Global account profile details are managed by platform administrators.</p>
	{/if}

	<h3>Roles</h3>
	<ul>
		{#each roles.filter((role) => user.roleIds.includes(role.id)) as role (role.id)}
			<li>
				{role.name}
				{#if !(user.id === currentAdminId && role.name === 'admin')}
					<AdminRemoveRoleForm
						userId={user.id}
						roleId={role.id}
						roleName={role.name}
						formData={forms.userRole}
					/>
				{/if}
			</li>
		{/each}
	</ul>
	<form method="POST" action="?/assignRole" use:assignmentEnhance>
		<HiddenInput name="userId" value={$assignment.userId} />
		<FormSelectField
			form={assignRoleForm}
			name="roleId"
			label="Assign role"
			options={roles.map((role) => ({ value: role.id, label: role.name }))}
		/>
		<Button type="submit" loading={$assignmentSubmitting}>Assign role</Button>
	</form>

	{#if canManagePasskeys}
		<h3>Passkeys</h3>
		<p>{user.passkeys.length} registered</p>
		<form method="POST" action="?/invite" use:inviteEnhance>
			<HiddenInput name="userId" value={$invite.userId} />
			<Button type="submit" loading={$inviteSubmitting}>Create enrollment link</Button>
		</form>
		{#if user.passkeys.length}
			<AccordionGroup>
				{#each user.passkeys as passkey (passkey.id)}
					<AccordionItem title={`Passkey registered ${passkey.createdAt.slice(0, 10)}`}>
						<p>Removing the last platform administrator passkey may prevent platform access.</p>
						<AdminDeletePasskeyForm passkeyId={passkey.id} formData={forms.deletePasskey} />
					</AccordionItem>
				{/each}
			</AccordionGroup>
		{/if}
	{:else}
		<p>Passkeys are global credentials; only platform administrators can manage them.</p>
	{/if}

	<AccordionGroup>
		<AccordionItem title="Organization membership">
			<p>
				This removes the user from {organizationName}; it does not delete their global AuthForest
				account or memberships in other organizations.
			</p>
			<form method="POST" action="?/delete" use:deleteEnhance>
				<HiddenInput name="userId" value={$deletion.userId} />
				<HiddenInput name="confirmation" value={$deletion.confirmation} />
				<Button type="submit" variant="danger" loading={$deleteSubmitting}>
					Remove from organization
				</Button>
			</form>
		</AccordionItem>
	</AccordionGroup>
</Card>
