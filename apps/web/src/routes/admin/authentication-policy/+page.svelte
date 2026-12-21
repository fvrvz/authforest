<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import Alert from '@nostyle/svelte/components/Alert.svelte';
	import Button from '#components/ui/Button.svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import FormCheckboxField from '#components/form/FormCheckboxField.svelte';
	import { AdminAuthPolicySchema } from '#schemas/admin-auth-policy.schema';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const policyForm = superForm(untrack(() => data.form), {
		validators: valibotClient(AdminAuthPolicySchema),
		validationMethod: 'onblur'
	});
	const { form, message, enhance, submitting } = policyForm;
</script>

<svelte:head>
	<title>Authentication policy — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
<main class="policy-page">
	<AdminPageHeading
		eyebrow={data.organization.slug}
		title="Sign-in policy"
		description="These settings apply when members sign in to this organization’s applications. They do not change administrator-console sign-in."
	/>

	<form method="POST" action="?/save" use:enhance aria-labelledby="policy-title">
		<h2 id="policy-title">Sign-in requirements</h2>
		{#if $message}
			<p class="feedback" role="status">{$message}</p>
		{/if}

		<FormCheckboxField
			form={policyForm}
			name="passwordAllowed"
			label="Allow password sign-in"
			description="Allow members to authenticate with their AuthForest password, where the application also permits passwords."
		/>
		<FormCheckboxField
			form={policyForm}
			name="passkeyAllowed"
			label="Allow passkey sign-in"
			description="Allow members to authenticate with a registered passkey, where the application also permits passkeys."
		/>
		<FormCheckboxField
			form={policyForm}
			name="requireVerifiedEmail"
			label="Require verified email"
			description="Do not issue an authorization code until the member’s email address is verified."
		/>
		<Alert variant="info">
			Multi-factor authentication is not configurable yet because AuthForest does not currently
			provide a second-factor challenge flow. Tenant-wide session lifetime is also not configurable
			until AuthForest has an enforced browser SSO session boundary.
		</Alert>

		<Button type="submit" loading={$submitting}>Save authentication policy</Button>
	</form>
</main>
</AdminShell>

<style>
	.policy-page {
		width: 100%;
		margin: 0;
		padding-block-end: 4rem;
	}

	form {
		display: grid;
		gap: 1.25rem;
		padding: 1.5rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-lg);
		background: var(--ns-surface);
	}

	h2 {
		margin-block-start: 0;
	}

	h2 {
		margin-block-end: 0;
		font-size: 1.15rem;
	}

	.feedback {
		margin: 0;
		color: var(--ns-muted);
	}
</style>
