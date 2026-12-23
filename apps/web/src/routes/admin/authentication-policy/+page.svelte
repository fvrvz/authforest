<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { Control, Field, FieldErrors, Label } from 'formsnap';
	import { superForm } from 'sveltekit-superforms';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import Callout from '#components/ui/Callout.svelte';
	import Button from '#components/ui/Button.svelte';
	import InfoTip from '#components/ui/InfoTip.svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import FormCheckboxField from '#components/form/FormCheckboxField.svelte';
	import Input from '#components/ui/Input.svelte';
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
			<Callout variant={page.status >= 400 ? 'danger' : 'success'}>{$message}</Callout>
		{/if}

		<FormCheckboxField
			form={policyForm}
			name="passwordAllowed"
			label="Allow password sign-in"
			tooltip="Allow members to authenticate with their AuthForest password, where the application also permits passwords."
		/>
		<FormCheckboxField
			form={policyForm}
			name="passkeyAllowed"
			label="Allow passkey sign-in"
			tooltip="Allow members to authenticate with a registered passkey, where the application also permits passkeys."
		/>
		<FormCheckboxField
			form={policyForm}
			name="requireVerifiedEmail"
			label="Require verified email"
			tooltip="Do not issue an authorization code until the member's email address is verified."
		/>
		<FormCheckboxField
			form={policyForm}
			name="requireMfa"
			label="Require multi-factor authentication (TOTP)"
			tooltip="Require enrolled authenticator app or recovery code verification. Make sure administrators enroll under Settings → Security (MFA) before enabling."
		/>
		<div class="auth-form-field">
			<Field form={policyForm} name="sessionLifetimeHours">
				<Control>
					{#snippet children({ props })}
						<span class="label-with-tip">
							<Label class="auth-form-label">SSO session lifetime (hours)</Label>
							<InfoTip content="Maximum duration (1–720 hours) that an organization browser SSO session remains valid before re-authentication is required." />
						</span>
						<Input
							{...props}
							name="sessionLifetimeHours"
							type="number"
							min={1}
							max={720}
							step={1}
							placeholder="12"
							bind:value={$form.sessionLifetimeHours}
						/>
					{/snippet}
				</Control>
				<FieldErrors class="auth-form-errors" />
			</Field>
		</div>
		<Callout variant="info">
			Administrators can enroll an authenticator app and recovery codes under
			<a href="/admin/settings?tab=security">Settings → Security (MFA)</a>.
			When MFA is enrolled, admin sign-in prompts for a 6-digit TOTP or backup recovery code.
		</Callout>

		<div class="form-actions">
			<Button type="submit" loading={$submitting}>Save authentication policy</Button>
		</div>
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

	.label-with-tip {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}

	.form-actions {
		display: flex;
		justify-content: flex-end;
	}
</style>
