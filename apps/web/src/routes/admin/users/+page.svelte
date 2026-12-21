<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import AdminShell from '#components/AdminShell';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminUserCard from '#components/admin/AdminUserCard.svelte';
	import AdminDeleteRoleForm from '#components/admin/AdminDeleteRoleForm.svelte';
	import EnrollmentLinkDialogContent from '#components/admin/EnrollmentLinkDialogContent.svelte';
	import AccordionGroup from '#components/ui/AccordionGroup.svelte';
	import AccordionItem from '#components/ui/AccordionItem.svelte';
	import Button from '#components/ui/Button.svelte';
	import FormField from '#components/form/FormField.svelte';
	import { AdminCreateRoleSchema, AdminCreateUserSchema } from '#schemas/admin-user.schema';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { PageProps } from './$types';

	let { data, form: actionData }: PageProps = $props();
	const { dialogs } = getUiServices();
	let lastEnrollmentLink = '';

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

	const createUserForm = superForm(untrack(() => data.forms.createUser), {
		validators: valibotClient(AdminCreateUserSchema),
		validationMethod: 'onblur'
	});
	const {
		form: newUser,
		enhance: createUserEnhance,
		submitting: createUserSubmitting
	} = createUserForm;

	const createRoleForm = superForm(untrack(() => data.forms.createRole), {
		validators: valibotClient(AdminCreateRoleSchema),
		validationMethod: 'onblur'
	});
	const {
		form: newRole,
		enhance: createRoleEnhance,
		submitting: createRoleSubmitting
	} = createRoleForm;
</script>

<svelte:head>
	<title>Users and roles — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name}>
<main class="management">
	<AdminPageHeading
		eyebrow={data.organization.slug}
		title="People and roles"
		description="Manage organization memberships, assigned roles, and passkey-first enrollment."
	/>
	<AccordionGroup>
		<AccordionItem
			title="Create a passkey-first user"
			open={actionData?.form?.id === data.forms.createUser.id}
		>
			<p>The user will not have a password. Share the generated enrollment link privately.</p>
			<form method="POST" action="?/create" use:createUserEnhance>
				<FormField form={createUserForm} name="username" label="Username" autocomplete="off" minlength={3} maxlength={64} />
				<FormField form={createUserForm} name="email" label="Email" type="email" autocomplete="off" maxlength={160} />
				<FormField form={createUserForm} name="firstName" label="First name" maxlength={80} />
				<FormField form={createUserForm} name="lastName" label="Last name" maxlength={80} />
				<Button type="submit" loading={$createUserSubmitting}>Create user and enrollment link</Button>
			</form>
		</AccordionItem>
	</AccordionGroup>

	{#each data.users as user (user.id)}
		<AdminUserCard
			{user}
			roles={data.roles}
			currentAdminId={data.currentAdminId}
			organizationName={data.organization.name}
			canManageGlobalProfile={data.isPlatformAdmin}
			canManagePasskeys={data.isPlatformAdmin}
			forms={data.forms}
		/>
	{/each}

	<section aria-labelledby="roles-title">
		<h2 id="roles-title">Roles</h2>
		<form method="POST" action="?/createRole" use:createRoleEnhance>
			<FormField form={createRoleForm} name="name" label="Role name" maxlength={64} />
			<FormField form={createRoleForm} name="description" label="Description" maxlength={500} />
			<Button type="submit" loading={$createRoleSubmitting}>Create role</Button>
		</form>
		{#each data.roles as role (role.id)}
			<h3>{role.name}</h3>
			<p>{role.description}</p>
			{#if role.name !== 'admin' && role.name !== 'user'}
				<AccordionGroup>
					<AccordionItem title="Delete role">
					<p>Remove all role assignments before deleting this role.</p>
					<AdminDeleteRoleForm
						roleId={role.id}
						roleName={role.name}
						formData={data.forms.deleteRole}
					/>
					</AccordionItem>
				</AccordionGroup>
			{/if}
		{/each}
	</section>
</main>
</AdminShell>

<style>
	.management { width: 100%; margin: 0; padding-block-end: 4rem; }
	form { display: grid; gap: 0.75rem; margin-block: 1rem; }
	:global(.ns-accordion) { margin-block: 1rem; }
</style>
