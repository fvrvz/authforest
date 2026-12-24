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
	import {
		AdminAuthPolicySchema,
		type SessionLifetimeUnit
	} from '#schemas/admin-auth-policy.schema';
	import type { PageProps } from './$types';

	const sessionPresets: ReadonlyArray<{
		label: string;
		value: number;
		unit: SessionLifetimeUnit;
	}> = [
		{ label: '30 min', value: 30, unit: 'minutes' },
		{ label: '2 hrs', value: 2, unit: 'hours' },
		{ label: '8 hrs', value: 8, unit: 'hours' },
		{ label: '12 hrs', value: 12, unit: 'hours' },
		{ label: '24 hrs', value: 24, unit: 'hours' },
		{ label: '7 days', value: 7, unit: 'days' }
	];

	let { data }: PageProps = $props();
	const policyForm = superForm(untrack(() => data.form), {
		validators: valibotClient(AdminAuthPolicySchema),
		validationMethod: 'onblur'
	});
	const { form, message, enhance, submitting } = policyForm;

	function applyPreset(value: number, unit: SessionLifetimeUnit): void {
		$form.sessionLifetimeValue = value;
		$form.sessionLifetimeUnit = unit;
	}

	function isActivePreset(value: number, unit: SessionLifetimeUnit): boolean {
		return Number($form.sessionLifetimeValue) === value && $form.sessionLifetimeUnit === unit;
	}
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
		description="Configure sign-in requirements and browser session lifetime for this organization (default fallback: 2 hours)."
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
			<span class="label-with-tip">
				<span class="auth-form-label">Browser session lifetime</span>
				<InfoTip content="How long an AuthForest browser session stays valid before re-authentication is required (5 minutes to 30 days). Applies to SSO and admin sign-in; fallback is 2 hours." />
			</span>

			<div class="preset-row" role="group" aria-label="Session lifetime presets">
				{#each sessionPresets as preset (preset.label)}
					<button
						type="button"
						class="preset-chip"
						class:active={isActivePreset(preset.value, preset.unit)}
						onclick={() => applyPreset(preset.value, preset.unit)}
					>
						{preset.label}
					</button>
				{/each}
			</div>

			<div class="duration-row">
				<Field form={policyForm} name="sessionLifetimeValue">
					<Control>
						{#snippet children({ props })}
							<label class="sr-only" for={props.id}>Custom duration value</label>
							<Input
								{...props}
								name="sessionLifetimeValue"
								type="number"
								min={1}
								max={43200}
								step={1}
								placeholder="2"
								bind:value={$form.sessionLifetimeValue}
							/>
						{/snippet}
					</Control>
					<FieldErrors class="auth-form-errors" />
				</Field>

				<Field form={policyForm} name="sessionLifetimeUnit">
					<Control>
						{#snippet children({ props })}
							<label class="sr-only" for={props.id}>Custom duration unit</label>
							<select
								{...props}
								name="sessionLifetimeUnit"
								class="unit-select"
								bind:value={$form.sessionLifetimeUnit}
							>
								<option value="minutes">Minutes</option>
								<option value="hours">Hours</option>
								<option value="days">Days</option>
							</select>
						{/snippet}
					</Control>
					<FieldErrors class="auth-form-errors" />
				</Field>
			</div>
			<p class="duration-hint">
				Allowed range: 5 minutes to 30 days. Applies to new logins immediately after saving.
			</p>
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

	.preset-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;
		margin-block: 0.5rem 0.65rem;
	}

	.preset-chip {
		border: 1px solid var(--ns-border);
		background: var(--ns-bg);
		color: var(--ns-text);
		border-radius: 999px;
		padding: 0.35rem 0.78rem;
		font-size: 0.82rem;
		font-weight: 600;
		cursor: pointer;
		transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
	}

	.preset-chip:hover {
		border-color: var(--ns-primary);
	}

	.preset-chip.active {
		background: var(--ns-primary);
		border-color: var(--ns-primary);
		color: #ffffff;
	}

	.duration-row {
		display: grid;
		grid-template-columns: minmax(110px, 160px) minmax(130px, 180px);
		gap: 0.6rem;
		align-items: start;
	}

	.unit-select {
		height: 2.5rem;
		padding-inline: 0.7rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-md);
		background: var(--ns-surface);
		color: var(--ns-text);
		font-size: 0.9rem;
	}

	.duration-hint {
		margin: 0.45rem 0 0;
		font-size: 0.78rem;
		color: var(--ns-text-muted);
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	.form-actions {
		display: flex;
		justify-content: flex-end;
	}
</style>
