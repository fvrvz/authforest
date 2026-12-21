<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import { ArrowLeft, Building2 } from 'lucide-svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import Button from '#components/ui/Button.svelte';
	import FormField from '#components/form/FormField.svelte';
	import { AdminCreateOrganizationSchema } from '#schemas/admin-organization.schema';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const formController = superForm(untrack(() => data.form), {
		validators: valibotClient(AdminCreateOrganizationSchema),
		validationMethod: 'onblur'
	});
	const { enhance, submitting } = formController;
</script>

<svelte:head>
	<title>Create organization — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="organization-create-page">
		<AdminPageHeading
			eyebrow="Platform administration"
			title="Create organization"
			description="Create an identity-provider tenant. You will be added as its initial administrator."
		>
			{#snippet actions()}
				<a class="back-link" href="/admin/overview">
					<ArrowLeft size={17} aria-hidden="true" />
					Back to overview
				</a>
			{/snippet}
		</AdminPageHeading>

		<form class="organization-form" method="POST" action="?/create" use:enhance>
			<FormField
				form={formController}
				name="name"
				label="Organization name"
				description="The name shown in the admin console and sign-in context."
				autocomplete="organization"
				minlength={2}
				maxlength={120}
			/>
			<FormField
				form={formController}
				name="slug"
				label="Organization URL"
				description="Lowercase letters, numbers, and internal hyphens. This becomes the permanent organization URL."
				autocomplete="off"
				autocapitalize="none"
				spellcheck={false}
				maxlength={63}
			/>
			<div class="form-actions">
				<Button type="submit" loading={$submitting}>
					<Building2 size={17} aria-hidden="true" />
					Create organization
				</Button>
				<a class="cancel-link" href="/admin/overview">Cancel</a>
			</div>
		</form>
	</main>
</AdminShell>

<style>
	.organization-create-page {
		padding-block-end: 4rem;
	}

	.organization-form {
		display: grid;
		max-inline-size: 40rem;
		gap: 1.1rem;
		margin-block-start: 2rem;
		padding: clamp(1rem, 3vw, 1.5rem);
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-md);
		background: var(--ns-surface);
	}

	.form-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1rem;
		margin-block-start: 0.4rem;
	}

	.back-link,
	.cancel-link {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		font-size: 0.88rem;
		text-decoration: none;
	}

	.cancel-link {
		color: var(--ns-muted);
	}
</style>
