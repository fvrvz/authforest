<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import BrandLockup from '#components/BrandLockup';
	import AdminNav from '#components/AdminNav';
	import AdminClientCard from '#components/admin/AdminClientCard.svelte';
	import AccordionGroup from '#components/ui/AccordionGroup.svelte';
	import AccordionItem from '#components/ui/AccordionItem.svelte';
	import Button from '#components/ui/Button.svelte';
	import FormField from '#components/form/FormField.svelte';
	import FormTextareaField from '#components/form/FormTextareaField.svelte';
	import FormUriListField from '#components/form/FormUriListField.svelte';
	import FormSelectField from '#components/form/FormSelectField.svelte';
	import FormCheckboxField from '#components/form/FormCheckboxField.svelte';
	import { AdminClientRegistrationSchema } from '#schemas/admin-client.schema';
	import type { PageProps } from './$types';

	let { data, form: actionData }: PageProps = $props();

	const registrationForm = superForm(untrack(() => data.forms.registration), {
		validators: valibotClient(AdminClientRegistrationSchema),
		validationMethod: 'onblur'
	});
	const {
		form: registration,
		message: registrationMessage,
		enhance: registrationEnhance,
		submitting: registrationSubmitting
	} = registrationForm;

	const clientTypeOptions = [
		{ value: 'public', label: 'Public' },
		{ value: 'confidential', label: 'Confidential (ES256 public key)' }
	];
</script>

<svelte:head>
	<title>Client sign-in methods — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="client-management">
	<BrandLockup />
	<AdminNav organizationName={data.organization.name} />
	<h1>OAuth clients</h1>
	<p>Register applications and control their sign-in methods.</p>
	<AccordionGroup>
		<AccordionItem
			title="Register an application"
			open={!!$registrationMessage || actionData?.form?.id === data.forms.registration.id}
		>
			<form method="POST" action="?/create" use:registrationEnhance>
			<FormField
				form={registrationForm}
				name="clientId"
				label="Client ID"
				description="A public identifier for this application, not a secret. A new one is suggested; replace it if the application already has a client ID. Use the same ID in the application's configuration."
				autocomplete="off"
				autocapitalize="none"
				spellcheck={false}
				maxlength={128}
			/>
			<FormField
				form={registrationForm}
				name="clientName"
				label="Application name"
				description="A recognizable name shown on the sign-in consent screen, such as CliCure."
				minlength={2}
				maxlength={120}
			/>
			<FormSelectField
				form={registrationForm}
				name="clientType"
				label="Client type"
				description="Choose public for browser-only or mobile apps that cannot keep credentials secret. Choose confidential for server-side apps. New confidential clients require an ES256 public key."
				options={clientTypeOptions}
			/>
			<FormTextareaField
				form={registrationForm}
				name="publicKey"
				label="ES256 public JWK"
				description="For confidential clients, paste the public half of the application's P-256 key pair as JSON. Keep the private key in the application's secret store; never paste it here. Leave this blank for public clients."
				maxlength={4096}
			/>
			<FormUriListField
				form={registrationForm}
				id="client-registration-redirect-uris"
				name="redirectUris"
				label="Redirect URL"
				description="Where AuthForest sends users after sign-in. Enter the exact callback URL configured in the application. Use HTTPS except for localhost development."
				required
			/>
			<FormUriListField
				form={registrationForm}
				id="client-registration-logout-uris"
				name="logoutUris"
				label="Post-logout URL"
				description="Allowed destinations after sign-out. Leave blank if the application does not redirect after sign-out."
			/>
			<FormField
				form={registrationForm}
				name="scopes"
				label="Scopes"
				description="Space-separated permissions the application may request. openid is required; profile and email provide user information. offline_access permits refresh tokens; profile:write permits updating the user's profile. Only allow what the application needs."
				maxlength={1024}
			/>
			<FormCheckboxField
				form={registrationForm}
				name="refresh"
				label="Allow refresh tokens"
				description="Required for the offline_access scope."
			/>
			<FormCheckboxField form={registrationForm} name="password" label="Passwords" />
			<FormCheckboxField form={registrationForm} name="passkey" label="Passkeys" />
			<p>
				Choose how users may sign in to this application. On Cloudflare Workers Free, existing
				password verification may exceed platform limits; enable passkeys and enroll users first.
			</p>
			<Button type="submit" loading={$registrationSubmitting}>Register application</Button>
			</form>
		</AccordionItem>
	</AccordionGroup>

	{#each data.clients as client (client.clientId)}
		<AdminClientCard client={client} forms={data.forms} />
	{/each}
</main>

<style>
	.client-management { max-width: 48rem; margin: 3rem auto; padding: 1.5rem; }
	form { display: grid; gap: 0.75rem; }
	:global(.ns-accordion), form { margin-block: 1rem; }
	.client-management :global(.textarea) { min-block-size: 4rem; }
</style>
