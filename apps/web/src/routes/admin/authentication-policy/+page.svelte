<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import Alert from '@nostyle/svelte/components/Alert.svelte';
	import Button from '#components/ui/Button.svelte';
	import BrandLockup from '#components/BrandLockup';
	import AdminNav from '#components/AdminNav';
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

<main class="policy-page">
	<BrandLockup />
	<AdminNav organizationName={data.organization.name} />

	<header>
		<p class="eyebrow">{data.organization.slug}</p>
		<h1>Authentication policy</h1>
		<p>
			These settings apply when members sign in to this organization’s applications. They do not
			change administrator-console sign-in.
		</p>
	</header>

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

<style>
	.policy-page {
		width: min(100% - 2rem, 48rem);
		margin-inline: auto;
		padding-block: 2rem 4rem;
	}

	header {
		margin-block: 2rem;
	}

	.eyebrow {
		margin-block-end: 0.5rem;
		color: var(--ns-muted);
		font-size: 0.8rem;
	}

	header > p:last-child {
		color: var(--ns-muted);
		line-height: 1.55;
	}

	form {
		display: grid;
		gap: 1.25rem;
		padding: 1.5rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-lg);
		background: var(--ns-surface);
	}

	h1,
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
