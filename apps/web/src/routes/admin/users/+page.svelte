<script lang="ts">
	import { UserRoundPlus } from 'lucide-svelte';
	import AdminShell from '#components/AdminShell';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminDataTable from '#components/admin/AdminDataTable.svelte';
	import AdminUserTableRow from '#components/admin/AdminUserTableRow.svelte';
	import AdminCreateUserDialogContent from '#components/admin/AdminCreateUserDialogContent.svelte';
	import EnrollmentLinkDialogContent from '#components/admin/EnrollmentLinkDialogContent.svelte';
	import Button from '#components/ui/Button.svelte';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { AdminUser } from '#types/admin';
	import type { PageProps } from './$types';

	let { data, form: actionData }: PageProps = $props();
	const { dialogs } = getUiServices();
	let lastEnrollmentLink = '';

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
	<AdminDataTable
		caption="Organization users"
		rows={data.users}
		getRowKey={(user) => user.id}
		getSearchText={userSearchText}
		columnCount={5}
		emptyMessage="No users match this search."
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
</main>
</AdminShell>

<style>
	.management {
		width: 100%;
		margin: 0;
		padding-block-end: 4rem;
	}
</style>
