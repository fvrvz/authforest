<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import Button from '#components/ui/Button.svelte';
	import AccordionGroup from '#components/ui/AccordionGroup.svelte';
	import AccordionItem from '#components/ui/AccordionItem.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import FormField from '#components/form/FormField.svelte';
	import FormTextareaField from '#components/form/FormTextareaField.svelte';
	import FormUriListField from '#components/form/FormUriListField.svelte';
	import FormCheckboxField from '#components/form/FormCheckboxField.svelte';
	import {
		AdminClientDeleteSchema,
		AdminClientDetailsSchema,
		AdminClientMethodsSchema,
		AdminClientPublicKeySchema,
	} from '#schemas/admin-client.schema';
	import { withFormData } from '#utils/superforms';
	import { confirmBeforeSubmit } from '#utils/confirm-submit';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { AdminClientCardProps } from '#types/admin';

	let { client, forms }: AdminClientCardProps = $props();
	const { confirmations } = getUiServices();

	const detailsForm = superForm(
		untrack(() =>
			withFormData(forms.details, `admin-client-details-${client.clientId}`, {
				clientId: client.clientId,
				clientName: client.clientName,
				redirectUris: client.redirectUris.join('\n'),
				logoutUris: client.logoutUris.join('\n'),
				scopes: client.scopes,
				refresh: client.grantTypes.split(/\s+/).includes('refresh_token')
			})
		),
		{ validators: valibotClient(AdminClientDetailsSchema), validationMethod: 'onblur' }
	);
	const { form: details, enhance: detailsEnhance, submitting: detailsSubmitting } = detailsForm;

	const methodsForm = superForm(
		untrack(() =>
			withFormData(forms.methods, `admin-client-methods-${client.clientId}`, {
				clientId: client.clientId,
				password: client.passwordLoginEnabled,
				passkey: client.passkeyLoginEnabled
			})
		),
		{ validators: valibotClient(AdminClientMethodsSchema), validationMethod: 'onsubmit' }
	);
	const { form: methods, enhance: methodsEnhance, submitting: methodsSubmitting } = methodsForm;

	const publicKeyForm = superForm(
		untrack(() =>
			withFormData(forms.publicKey, `admin-client-public-key-${client.clientId}`, {
				clientId: client.clientId,
				publicKey: ''
			})
		),
		{ validators: valibotClient(AdminClientPublicKeySchema), validationMethod: 'onblur' }
	);
	const {
		form: publicKey,
		enhance: publicKeyEnhance,
		submitting: publicKeySubmitting
	} = publicKeyForm;

	const deleteClientForm = superForm(
		untrack(() =>
			withFormData(forms.deleteClient, `admin-client-delete-${client.clientId}`, {
				clientId: client.clientId,
				confirmation: ''
			})
		),
		{
			validators: valibotClient(AdminClientDeleteSchema),
			validationMethod: 'onsubmit',
			onSubmit: confirmBeforeSubmit(
				confirmations,
				() => ({
					title: 'Delete application?',
					message: `Deleting ${client.clientName} (${client.clientId}) revokes its refresh tokens and cannot be undone.`,
					confirmText: 'Delete application',
					variant: 'danger'
				}),
				(formData) => {
					formData.set('confirmation', client.clientId);
					deleteClientForm.form.update((current) => ({
						...current,
						confirmation: client.clientId
					}));
				}
			)
		}
	);
	const {
		form: deletion,
		enhance: deleteEnhance,
		submitting: deleteSubmitting
	} = deleteClientForm;
</script>

<Card>
	<h2>{client.clientName}</h2>
	<p>{client.clientId}</p>
	<AccordionGroup>
		<AccordionItem title="Application settings">
			<form method="POST" action="?/details" use:detailsEnhance>
			<HiddenInput name="clientId" value={$details.clientId} />
			<FormField form={detailsForm} name="clientName" label="Application name" minlength={2} maxlength={120} />
			<FormUriListField
				form={detailsForm}
				id={`client-${client.clientId}-redirect-uris`}
				name="redirectUris"
				label="Redirect URL"
				description="Where AuthForest sends users after sign-in. Enter the exact callback URL configured in the application. Use HTTPS except for localhost development."
				required
			/>
			<FormUriListField
				form={detailsForm}
				id={`client-${client.clientId}-logout-uris`}
				name="logoutUris"
				label="Post-logout URL"
				description="Allowed destinations after sign-out. Leave blank if the application does not redirect after sign-out."
			/>
			<FormField
				form={detailsForm}
				name="scopes"
				label="Scopes"
				description="Space-separated permissions the application may request. Only allow the scopes it needs."
				maxlength={1024}
			/>
			<FormCheckboxField
				form={detailsForm}
				name="refresh"
				label="Allow refresh tokens"
				description="Required for the offline_access scope."
			/>
			<Button type="submit" loading={$detailsSubmitting}>Save application settings</Button>
			</form>
		</AccordionItem>
	</AccordionGroup>

	<form method="POST" action="?/update" use:methodsEnhance>
		<HiddenInput name="clientId" value={$methods.clientId} />
		<FormCheckboxField form={methodsForm} name="passkey" label="Passkeys" />
		<FormCheckboxField form={methodsForm} name="password" label="Passwords" />
		<Button type="submit" loading={$methodsSubmitting}>Save methods</Button>
	</form>

	{#if client.clientType === 'confidential'}
		<h3>Client authentication</h3>
		<p>
			{client.clientPublicJwk ? 'Public-key authentication is enabled.' : 'Client-secret authentication is enabled.'}
			Saving a public key disables client-secret authentication.
		</p>
		<form method="POST" action="?/publicKey" use:publicKeyEnhance>
			<HiddenInput name="clientId" value={$publicKey.clientId} />
			<FormTextareaField
				form={publicKeyForm}
				name="publicKey"
				label="ES256 public JWK"
				description="Paste the public half of the application's P-256 key pair as JSON. Keep the private key in the application's secret store; never paste it here."
				required
				maxlength={4096}
			/>
			<Button type="submit" loading={$publicKeySubmitting}>Set public key</Button>
		</form>
	{/if}

	<AccordionGroup>
		<AccordionItem title="Delete application">
			<p>This revokes refresh tokens and cannot be undone.</p>
			<form method="POST" action="?/delete" use:deleteEnhance>
				<HiddenInput name="clientId" value={$deletion.clientId} />
				<HiddenInput name="confirmation" value={$deletion.confirmation} />
				<Button type="submit" variant="danger" loading={$deleteSubmitting}>Delete application</Button>
			</form>
		</AccordionItem>
	</AccordionGroup>
</Card>
