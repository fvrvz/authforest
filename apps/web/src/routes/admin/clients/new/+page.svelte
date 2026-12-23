<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import { ArrowLeft } from 'lucide-svelte';
	import Button from '#components/ui/Button.svelte';
	import Callout from '#components/ui/Callout.svelte';
	import FormField from '#components/form/FormField.svelte';
	import FormScopeChipsField from '#components/form/FormScopeChipsField.svelte';
	import FormTextareaField from '#components/form/FormTextareaField.svelte';
	import FormUriListField from '#components/form/FormUriListField.svelte';
	import FormSelectField from '#components/form/FormSelectField.svelte';
	import FormCheckboxField from '#components/form/FormCheckboxField.svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import { AdminClientRegistrationSchema } from '#schemas/admin-client.schema';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const registrationForm = superForm(untrack(() => data.form), {
		validators: valibotClient(AdminClientRegistrationSchema),
		validationMethod: 'onblur'
	});
	const {
		form: registration,
		message,
		enhance,
		submitting
	} = registrationForm;

	const clientTypeOptions = [
		{ value: 'public', label: 'Public' },
		{ value: 'confidential', label: 'Confidential (ES256 public key)' }
	];
</script>

<svelte:head>
	<title>Register application — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="registration-page">
		<AdminPageHeading
			eyebrow={data.organization.slug}
			title="Register an application"
			description="Connect an application to AuthForest by registering its client details and allowed sign-in methods."
		>
			{#snippet actions()}
				<a class="back-link" href="/admin/clients">
					<ArrowLeft size={17} aria-hidden="true" />
					Applications
				</a>
			{/snippet}
		</AdminPageHeading>

		<form class="registration-form" method="POST" action="?/create" use:enhance>
			{#if $message}
				<Callout variant="danger">{$message}</Callout>
			{/if}
			<section class="form-section" aria-labelledby="application-identity-title">
				<div class="section-heading">
					<h2 id="application-identity-title">Application identity</h2>
					<p>Use the client ID configured in the application whenever it already has one.</p>
				</div>
				<FormField
					form={registrationForm}
					name="clientId"
					label="Client ID"
					tooltip="A public identifier for this application, not a secret. A new one is suggested."
					placeholder="e.g. clicure-production"
					autocomplete="off"
					autocapitalize="none"
					spellcheck={false}
					maxlength={128}
				/>
				<FormField
					form={registrationForm}
					name="clientName"
					label="Application name"
					tooltip="A recognizable name shown on the sign-in consent screen."
					placeholder="e.g. CliCure Production"
					minlength={2}
					maxlength={120}
				/>
				<FormSelectField
					form={registrationForm}
					name="clientType"
					label="Client type"
					tooltip="Use public for browser-only or mobile apps. Choose confidential for server-side applications."
					options={clientTypeOptions}
				/>
			</section>

			<section class="form-section" aria-labelledby="redirects-title">
				<div class="section-heading">
					<h2 id="redirects-title">Allowed destinations</h2>
					<p>Exact URL matches are required. Use HTTPS except for localhost development.</p>
				</div>
				<FormUriListField
					form={registrationForm}
					id="client-registration-redirect-uris"
					name="redirectUris"
					label="Redirect URL"
					tooltip="Where AuthForest sends users after sign-in."
					required
				/>
				<FormUriListField
					form={registrationForm}
					id="client-registration-logout-uris"
					name="logoutUris"
					label="Post-logout URL"
					tooltip="Allowed destinations after sign-out. Leave blank if the application does not redirect."
				/>
			</section>

			<section class="form-section" aria-labelledby="sign-in-title">
				<div class="section-heading">
					<h2 id="sign-in-title">Sign-in and permissions</h2>
					<p>Only enable the methods and permissions the application needs.</p>
				</div>
				<FormScopeChipsField
					form={registrationForm}
					name="scopes"
					label="Scopes"
					tooltip="Select permissions this application may request. openid is required; offline_access permits refresh tokens."
				/>
				<FormCheckboxField
					form={registrationForm}
					name="refresh"
					label="Allow refresh tokens"
					tooltip="Required for the offline_access scope."
				/>
				<div class="method-options">
					<FormCheckboxField form={registrationForm} name="password" label="Passwords" />
					<FormCheckboxField form={registrationForm} name="passkey" label="Passkeys" />
				</div>
				<p class="quota-note">
					On Cloudflare Workers Free, password verification may exceed platform limits. Prefer
					passkeys and enroll users before enabling password sign-in.
				</p>
			</section>

			<section class="form-section" aria-labelledby="client-auth-title">
				<div class="section-heading">
					<h2 id="client-auth-title">Client authentication</h2>
					<p>Confidential clients can authenticate with an ES256 public key.</p>
				</div>
				<FormTextareaField
					form={registrationForm}
					name="publicKey"
					label="ES256 public JWK"
					tooltip="For confidential clients, paste only the public half of the application's P-256 key pair. Keep the private key in the application's secret store."
					placeholder={'{"kty":"EC","crv":"P-256","x":"...","y":"..."}'}
					maxlength={4096}
				/>
			</section>

			<div class="form-actions">
				<a class="cancel-link" href="/admin/clients">Cancel</a>
				<Button type="submit" loading={$submitting}>
					Register application
				</Button>
			</div>
		</form>
	</main>
</AdminShell>

<style>
	.registration-page {
		width: 100%;
		padding-block-end: 4rem;
	}

	.registration-form {
		display: grid;
		gap: 1rem;
	}

	.form-section {
		display: grid;
		gap: 1.25rem;
		padding: clamp(1.1rem, 3vw, 1.6rem);
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-lg);
		background: var(--ns-surface);
	}

	.section-heading h2 {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 680;
		letter-spacing: -0.025em;
	}

	.section-heading p,
	.quota-note {
		margin: 0.4rem 0 0;
		color: var(--ns-muted);
		font-size: 0.85rem;
		line-height: 1.55;
	}

	.method-options {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem 2rem;
	}

	.form-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 1rem;
		padding-block-start: 0.5rem;
	}

	.back-link,
	.cancel-link {
		display: inline-flex;
		min-block-size: 2.75rem;
		align-items: center;
		gap: 0.5rem;
		color: var(--ns-primary);
		font-size: 0.88rem;
		font-weight: 650;
		text-decoration: none;
	}

	.back-link:hover,
	.cancel-link:hover {
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}

	.feedback {
		margin: 0;
		color: var(--ns-danger);
	}
</style>
