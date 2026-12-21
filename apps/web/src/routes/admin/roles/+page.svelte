<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import AdminDeleteRoleForm from '#components/admin/AdminDeleteRoleForm.svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import Button from '#components/ui/Button.svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import FormField from '#components/form/FormField.svelte';
	import { AdminCreateRoleSchema } from '#schemas/admin-user.schema';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const createRoleForm = superForm(untrack(() => data.forms.createRole), {
		validators: valibotClient(AdminCreateRoleSchema),
		validationMethod: 'onblur'
	});
	const { form, enhance, submitting } = createRoleForm;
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
		/>

		<section class="create-role" aria-labelledby="create-role-title">
			<h2 id="create-role-title">Create a role</h2>
			<form method="POST" action="?/createRole" use:enhance>
				<FormField form={createRoleForm} name="name" label="Role name" maxlength={64} />
				<FormField form={createRoleForm} name="description" label="Description" maxlength={500} />
				<Button type="submit" loading={$submitting}>Create role</Button>
			</form>
		</section>

		<section class="role-list" aria-labelledby="role-list-title">
			<h2 id="role-list-title">Organization roles</h2>
			{#each data.roles as role (role.id)}
				<Card className="role-card">
					<div class="role-copy">
						<div class="role-title">
							<h3>{role.name}</h3>
							{#if role.isSystem || ['admin', 'user'].includes(role.name)}
								<span class="role-badge">Built-in</span>
							{/if}
						</div>
						<p>{role.description || 'No description provided.'}</p>
						<span class="assignment-count">
							{role.assignedUsers} {role.assignedUsers === 1 ? 'assignment' : 'assignments'}
						</span>
					</div>
					{#if !role.isSystem && !['admin', 'user'].includes(role.name)}
						<AdminDeleteRoleForm
							roleId={role.id}
							roleName={role.name}
							formData={data.forms.deleteRole}
						/>
					{/if}
				</Card>
			{/each}
		</section>
	</main>
</AdminShell>

<style>
	.roles-page {
		padding-block-end: 4rem;
	}

	.create-role,
	.role-list {
		margin-block-start: 2rem;
	}

	.create-role h2,
	.role-list h2 {
		margin-block-end: 1rem;
		font-size: 1.15rem;
	}

	.create-role form {
		display: grid;
		gap: 0.75rem;
		max-inline-size: 42rem;
	}

	.role-list {
		display: grid;
		gap: 0.75rem;
	}

	:global(.role-card) {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 1.1rem 1.25rem;
	}

	.role-copy {
		min-inline-size: 0;
	}

	.role-title {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.6rem;
	}

	.role-title h3 {
		margin: 0;
		font-size: 1rem;
	}

	.role-copy p {
		margin: 0.35rem 0;
		color: var(--ns-muted);
	}

	.role-badge,
	.assignment-count {
		color: var(--ns-muted);
		font-size: 0.8rem;
	}

	@media (max-width: 36rem) {
		:global(.role-card) {
			align-items: flex-start;
			flex-direction: column;
		}
	}
</style>
