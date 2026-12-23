<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import { ArrowLeft, KeyRound, RefreshCw, ShieldCheck, Trash2 } from 'lucide-svelte';
	import Callout from '#components/ui/Callout.svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import Button from '#components/ui/Button.svelte';
	import CopyButton from '#components/ui/CopyButton.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import InfoTip from '#components/ui/InfoTip.svelte';
	import Tabs, { type TabItem } from '#components/ui/Tabs.svelte';
	import FormField from '#components/form/FormField.svelte';
	import FormScopeChipsField from '#components/form/FormScopeChipsField.svelte';
	import FormTextareaField from '#components/form/FormTextareaField.svelte';
	import FormUriListField from '#components/form/FormUriListField.svelte';
	import FormCheckboxField from '#components/form/FormCheckboxField.svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import ClientQuickstartTab from '#components/admin/ClientQuickstartTab.svelte';
	import {
		AdminClientDeleteSchema,
		AdminClientDetailsSchema,
		AdminClientMethodsSchema,
		AdminClientPublicKeySchema,
		AdminClientSecretRotateSchema
	} from '#schemas/admin-client.schema';
	import { withFormData } from '#utils/superforms';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const { confirmations, toasts } = getUiServices();
	const deletePhrase = $derived(`DELETE ${data.client.clientId}`);

	function resolveTab(raw: string | null): string {
		if (raw === 'credentials' || raw === 'sign-in' || raw === 'quickstart') return raw;
		return 'general';
	}

	let activeTab = $state(untrack(() => resolveTab(page.url.searchParams.get('tab'))));

	function handleTabChange(next: string) {
		const url = new URL(page.url.href);
		if (next === 'general') url.searchParams.delete('tab');
		else url.searchParams.set('tab', next);
		window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
	}

	let generatedSecret = $state<string | null>(null);

	const detailsForm = superForm(
		untrack(() =>
			withFormData(data.forms.details, `admin-client-details-${data.client.clientId}`, {
				clientId: data.client.clientId,
				clientName: data.client.clientName,
				redirectUris: data.client.redirectUris.join('\n'),
				logoutUris: data.client.logoutUris.join('\n'),
				scopes: data.client.scopes,
				refresh: data.client.grantTypes.split(/\s+/).includes('refresh_token')
			})
		),
		{
			validators: valibotClient(AdminClientDetailsSchema),
			validationMethod: 'onblur',
			onResult({ result }) {
				if (result.type === 'success') {
					toasts.push({
						title: 'Saved',
						description: 'Application details updated.',
						variant: 'success',
						durationMs: 3000
					});
				}
			}
		}
	);
	const {
		form: details,
		enhance: detailsEnhance,
		submitting: detailsSubmitting,
		message: detailsMessage,
		tainted: detailsTainted
	} = detailsForm;

	const methodsForm = superForm(
		untrack(() =>
			withFormData(data.forms.methods, `admin-client-methods-${data.client.clientId}`, {
				clientId: data.client.clientId,
				password: data.client.passwordLoginEnabled,
				passkey: data.client.passkeyLoginEnabled
			})
		),
		{
			validators: valibotClient(AdminClientMethodsSchema),
			validationMethod: 'onsubmit',
			onResult({ result }) {
				if (result.type === 'success') {
					toasts.push({
						title: 'Saved',
						description: 'Allowed sign-in methods updated.',
						variant: 'success',
						durationMs: 3000
					});
				}
			}
		}
	);
	const {
		form: methods,
		enhance: methodsEnhance,
		submitting: methodsSubmitting,
		message: methodsMessage,
		tainted: methodsTainted
	} = methodsForm;

	const publicKeyForm = superForm(
		untrack(() =>
			withFormData(data.forms.publicKey, `admin-client-public-key-${data.client.clientId}`, {
				clientId: data.client.clientId,
				publicKey: ''
			})
		),
		{
			validators: valibotClient(AdminClientPublicKeySchema),
			validationMethod: 'onblur',
			onResult({ result }) {
				if (result.type === 'success') {
					generatedSecret = null;
					toasts.push({
						title: 'Public key saved',
						description: 'private_key_jwt authentication is now active.',
						variant: 'success',
						durationMs: 4000
					});
				}
			}
		}
	);
	const {
		form: publicKey,
		enhance: publicKeyEnhance,
		submitting: publicKeySubmitting,
		message: publicKeyMessage
	} = publicKeyForm;

	const rotateSecretForm = superForm(
		untrack(() =>
			withFormData(
				data.forms.rotateSecret,
				`admin-client-rotate-secret-${data.client.clientId}`,
				{ clientId: data.client.clientId }
			)
		),
		{
			validators: valibotClient(AdminClientSecretRotateSchema),
			validationMethod: 'onsubmit',
			async onSubmit({ cancel }) {
				const confirmed = await confirmations.ask({
					title: data.client.publicKeyConfigured
						? 'Switch to client secret authentication?'
						: data.client.secretConfigured
							? 'Rotate client secret?'
							: 'Generate client secret?',
					message: data.client.publicKeyConfigured
						? 'This removes the configured ES256 public JWK and activates a new client secret.'
						: 'Any application using the previous secret will fail token exchange until updated.',
					confirmText: data.client.secretConfigured && !data.client.publicKeyConfigured
						? 'Rotate secret'
						: 'Generate secret',
					variant: 'danger'
				});
				if (!confirmed) cancel();
			},
			onResult({ result }) {
				if (
					result.type === 'success' &&
					result.data &&
					typeof result.data.generatedSecret === 'string'
				) {
					generatedSecret = result.data.generatedSecret;
					toasts.push({
						title: 'Client secret generated',
						description: 'Copy it now; it will not be shown again.',
						variant: 'warning',
						durationMs: 6000
					});
				}
			}
		}
	);
	const {
		form: rotateSecret,
		enhance: rotateSecretEnhance,
		submitting: rotateSecretSubmitting,
		message: rotateSecretMessage
	} = rotateSecretForm;

	const deleteClientForm = superForm(
		untrack(() =>
			withFormData(data.forms.deleteClient, `admin-client-delete-${data.client.clientId}`, {
				clientId: data.client.clientId,
				confirmation: ''
			})
		),
		{ validators: valibotClient(AdminClientDeleteSchema), validationMethod: 'onsubmit' }
	);
	const {
		form: deletion,
		enhance: deleteEnhance,
		submitting: deleteSubmitting
	} = deleteClientForm;

	let deleteDialog: HTMLDialogElement;

	function openDeleteDialog() {
		if (!deleteDialog.open) deleteDialog.showModal();
	}

	function closeDeleteDialog() {
		deleteDialog.close();
	}

	const tabItems = $derived<TabItem[]>([
		{
			value: 'general',
			label: 'General',
			badge: detailsForm.isTainted($detailsTainted) ? 'Unsaved' : undefined
		},
		{
			value: 'credentials',
			label: 'Credentials',
			badge:
				data.client.authMode === 'private_key_jwt'
					? 'JWK'
					: data.client.authMode === 'client_secret'
						? 'Secret'
						: 'PKCE'
		},
		{
			value: 'sign-in',
			label: 'Sign-in methods',
			badge: methodsForm.isTainted($methodsTainted) ? 'Unsaved' : undefined
		},
		{
			value: 'quickstart',
			label: 'Quickstart'
		}
	]);
</script>

<svelte:head>
	<title>{data.client.clientName} settings — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="application-settings">
		<AdminPageHeading
			eyebrow={data.organization.slug}
			title={data.client.clientName}
			description="Configure this application's identity, credentials, and sign-in methods."
		>
			{#snippet actions()}
				<a class="back-link" href="/admin/clients">
					<ArrowLeft size={17} aria-hidden="true" />
					Applications
				</a>
			{/snippet}
		</AdminPageHeading>

		{#if data.created}
			<Callout variant="success">
				Application registered. Review its settings and credentials below.
			</Callout>
		{/if}

		<Tabs
			items={tabItems}
			bind:value={activeTab}
			ariaLabel="Application settings sections"
			onchange={handleTabChange}
		>
			{#snippet children(currentTab)}
				<div
					role="tabpanel"
					id="tabpanel-general"
					aria-labelledby="tab-general"
					hidden={currentTab !== 'general'}
					class="tab-panel"
				>
					<section class="settings-section" aria-labelledby="application-details-title">
						<div class="section-heading">
							<div class="section-icon">
								<KeyRound size={19} aria-hidden="true" />
							</div>
							<div>
								<h2 id="application-details-title">Application details</h2>
								<p>Identifiers, redirect destinations, and requested permissions.</p>
							</div>
						</div>

						{#if $detailsMessage}
							<Callout variant={page.status >= 400 ? 'danger' : 'success'}>
								{$detailsMessage}
							</Callout>
						{/if}

						<form class="settings-form" method="POST" action="?/details" use:detailsEnhance>
							<HiddenInput name="clientId" value={$details.clientId} />
							<FormField
								form={detailsForm}
								name="clientName"
								label="Application name"
								placeholder="e.g. CliCure Production"
								minlength={2}
								maxlength={120}
							/>
							<FormUriListField
								form={detailsForm}
								id={`client-${data.client.clientId}-redirect-uris`}
								name="redirectUris"
								label="Redirect URL"
								tooltip="Where AuthForest sends users after sign-in. Use the exact callback URL configured in the application."
								required
							/>
							<FormUriListField
								form={detailsForm}
								id={`client-${data.client.clientId}-logout-uris`}
								name="logoutUris"
								label="Post-logout URL"
								tooltip="Allowed destinations after sign-out. Leave blank if the application has no post-logout redirect."
							/>
							<FormScopeChipsField
								form={detailsForm}
								name="scopes"
								label="Scopes"
								tooltip="Space-separated OAuth/OIDC scopes this application may request. openid is always required."
							/>
							<FormCheckboxField
								form={detailsForm}
								name="refresh"
								label="Allow refresh tokens"
								tooltip="Required when requesting the offline_access scope so sessions can renew tokens without re-authenticating."
							/>
							<div class="form-actions">
								<Button type="submit" loading={$detailsSubmitting}>
									Save application details
								</Button>
							</div>
						</form>
					</section>

					<Card className="danger-zone">
						<div>
							<h2>Delete application</h2>
							<p>
								This permanently removes the application and revokes its refresh tokens. This action
								cannot be undone.
							</p>
						</div>
						<Button variant="danger" onclick={openDeleteDialog}>
							<Trash2 size={17} aria-hidden="true" />
							Delete application
						</Button>
					</Card>
				</div>

				<div
					role="tabpanel"
					id="tabpanel-credentials"
					aria-labelledby="tab-credentials"
					hidden={currentTab !== 'credentials'}
					class="tab-panel"
				>
					<section class="settings-section" aria-labelledby="client-identifiers-title">
						<div class="section-heading">
							<div class="section-icon">
								<KeyRound size={19} aria-hidden="true" />
							</div>
							<div>
								<h2 id="client-identifiers-title">Client identifiers</h2>
								<p>Use these values when configuring your application's OIDC client.</p>
							</div>
						</div>

						<div class="credential-grid">
							<div class="credential-box">
								<div class="credential-meta">
									<span class="label-with-tip">
										<span>Client ID</span>
										<InfoTip content="Public identifier sent as client_id in authorize and token requests." />
									</span>
									<span class="client-type-pill">
										{data.client.clientType === 'confidential' ? 'Confidential' : 'Public'}
									</span>
								</div>
								<div class="credential-value-row">
									<code>{data.client.clientId}</code>
									<CopyButton
										value={data.client.clientId}
										label="Copy client ID"
										successMessage="Client ID copied to clipboard."
									/>
								</div>
							</div>

							<div class="credential-box">
								<span class="credential-label label-with-tip">
									<span>Active authentication</span>
									<InfoTip content="Confidential clients authenticate using either an ES256 public JWK (private_key_jwt) or a SHA-256 hashed client secret. Public clients use PKCE S256." />
								</span>
								<p class="credential-status">
									{#if data.client.authMode === 'private_key_jwt'}
										ES256 public JWK (<code>private_key_jwt</code>)
									{:else if data.client.authMode === 'client_secret'}
										Client secret (<code>client_secret_basic</code> / <code>post</code>)
									{:else}
										Public client with PKCE (<code>S256</code>)
									{/if}
								</p>
							</div>
						</div>
					</section>

					{#if data.client.clientType === 'confidential'}
						{#if generatedSecret}
							<Callout variant="warning">
								<div class="secret-reveal">
									<strong>Copy your new client secret now.</strong>
									<p>
										For security, AuthForest stores only a one-way SHA-256 hash. This value will not
										be shown again after you leave this page.
									</p>
									<div class="secret-value-row">
										<code>{generatedSecret}</code>
										<CopyButton
											value={generatedSecret}
											label="Copy client secret"
											successMessage="Client secret copied to clipboard."
										/>
									</div>
								</div>
							</Callout>
						{/if}

						<section class="settings-section" aria-labelledby="client-secret-title">
							<div class="section-heading">
								<div class="section-icon">
									<RefreshCw size={19} aria-hidden="true" />
								</div>
								<div>
									<h2 id="client-secret-title">Client secret</h2>
									<p>
										Generate a high-entropy secret hashed with Workers-safe SHA-256.
										{#if data.client.publicKeyConfigured}
											Generating a secret will disable public-key authentication.
										{:else if data.client.secretConfigured}
											Rotating replaces the existing secret immediately.
										{/if}
									</p>
								</div>
							</div>

							{#if $rotateSecretMessage && !generatedSecret}
								<Callout variant={page.status >= 400 ? 'danger' : 'success'}>
									{$rotateSecretMessage}
								</Callout>
							{/if}

							<form
								class="settings-form"
								method="POST"
								action="?/rotateSecret"
								use:rotateSecretEnhance
							>
								<HiddenInput name="clientId" value={$rotateSecret.clientId} />
								<div class="form-actions">
									<Button type="submit" variant="secondary" loading={$rotateSecretSubmitting}>
										<RefreshCw size={16} aria-hidden="true" />
										{data.client.secretConfigured && !data.client.publicKeyConfigured
											? 'Rotate client secret'
											: 'Generate client secret'}
									</Button>
								</div>
							</form>
						</section>

						<section class="settings-section" aria-labelledby="client-authentication-title">
							<div class="section-heading">
								<div class="section-icon">
									<ShieldCheck size={19} aria-hidden="true" />
								</div>
								<div>
									<h2 id="client-authentication-title">ES256 public JWK</h2>
									<p>
										{data.client.publicKeyConfigured
											? 'Public-key authentication is active.'
											: 'Use asymmetric private_key_jwt authentication instead of a shared secret.'}
										Saving a public key disables client-secret authentication.
									</p>
								</div>
							</div>

							{#if $publicKeyMessage}
								<Callout variant={page.status >= 400 ? 'danger' : 'success'}>
									{$publicKeyMessage}
								</Callout>
							{/if}

							<form class="settings-form" method="POST" action="?/publicKey" use:publicKeyEnhance>
								<HiddenInput name="clientId" value={$publicKey.clientId} />
								<FormTextareaField
									form={publicKeyForm}
									name="publicKey"
									label="ES256 public JWK"
									tooltip="Paste only the public half of the application's P-256 key pair (kty: EC, crv: P-256, x, y). Never include the private 'd' parameter."
									placeholder={'{"kty":"EC","crv":"P-256","x":"...","y":"..."}'}
									required
									maxlength={4096}
								/>
								<div class="form-actions">
									<Button type="submit" loading={$publicKeySubmitting}>Save public key</Button>
								</div>
							</form>
						</section>
					{:else}
						<Callout variant="info">
							Public clients authenticate with PKCE (<code>S256</code>) and do not use a client
							secret or ES256 key pair.
						</Callout>
					{/if}
				</div>

				<div
					role="tabpanel"
					id="tabpanel-sign-in"
					aria-labelledby="tab-sign-in"
					hidden={currentTab !== 'sign-in'}
					class="tab-panel"
				>
					<section class="settings-section" aria-labelledby="sign-in-methods-title">
						<div class="section-heading">
							<div class="section-icon">
								<ShieldCheck size={19} aria-hidden="true" />
							</div>
							<div>
								<h2 id="sign-in-methods-title">Allowed sign-in methods</h2>
								<p>These methods are also constrained by the organization-wide sign-in policy.</p>
							</div>
						</div>

						{#if $methodsMessage}
							<Callout variant={page.status >= 400 ? 'danger' : 'success'}>
								{$methodsMessage}
							</Callout>
						{/if}

						<form class="settings-form" method="POST" action="?/update" use:methodsEnhance>
							<HiddenInput name="clientId" value={$methods.clientId} />
							<FormCheckboxField form={methodsForm} name="passkey" label="Passkeys" />
							<FormCheckboxField form={methodsForm} name="password" label="Passwords" />
							<div class="form-actions">
								<Button type="submit" loading={$methodsSubmitting}>Save sign-in methods</Button>
							</div>
						</form>
					</section>
				</div>

				<div
					role="tabpanel"
					id="tabpanel-quickstart"
					aria-labelledby="tab-quickstart"
					hidden={currentTab !== 'quickstart'}
					class="tab-panel"
				>
					<ClientQuickstartTab
						issuer={data.issuer}
						clientId={data.client.clientId}
						scopes={data.client.scopes}
						redirectUris={data.client.redirectUris}
						logoutUris={data.client.logoutUris}
						authMode={data.client.authMode}
					/>
				</div>
			{/snippet}
		</Tabs>

		<dialog
			bind:this={deleteDialog}
			class="ns-dialog application-delete-dialog"
			aria-labelledby="delete-application-title"
			aria-describedby="delete-application-description"
		>
			<h2 id="delete-application-title">Delete {data.client.clientName}?</h2>
			<p id="delete-application-description">
				This permanently removes the application and revokes its refresh tokens. To continue, type
				<code>{deletePhrase}</code> below.
			</p>
			<form class="delete-form" method="POST" action="?/delete" use:deleteEnhance>
				<HiddenInput name="clientId" value={$deletion.clientId} />
				<FormField
					form={deleteClientForm}
					name="confirmation"
					label="Confirmation phrase"
					description={`Type ${deletePhrase} exactly as shown.`}
					autocomplete="off"
					autocapitalize="characters"
					spellcheck={false}
					maxlength={135}
				/>
				<div class="dialog-actions">
					<Button variant="secondary" autofocus onclick={closeDeleteDialog}>Cancel</Button>
					<Button
						type="submit"
						variant="danger"
						disabled={$deletion.confirmation !== deletePhrase}
						loading={$deleteSubmitting}
					>
						Delete application
					</Button>
				</div>
			</form>
		</dialog>
	</main>
</AdminShell>

<style>
	.application-settings {
		display: grid;
		gap: 1rem;
		width: 100%;
		padding-block-end: 4rem;
	}

	.tab-panel {
		display: grid;
		gap: 1rem;
		width: 100%;
	}

	.tab-panel[hidden] {
		display: none;
	}

	.back-link {
		display: inline-flex;
		min-block-size: 2.75rem;
		align-items: center;
		gap: 0.5rem;
		color: var(--ns-primary);
		font-size: 0.88rem;
		font-weight: 650;
		text-decoration: none;
	}

	.back-link:hover {
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}

	.settings-section {
		display: grid;
		gap: 1.25rem;
		padding: clamp(1.1rem, 3vw, 1.6rem);
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-lg);
		background: var(--ns-surface);
	}

	.section-heading {
		display: flex;
		align-items: flex-start;
		gap: 0.85rem;
	}

	.section-icon {
		display: grid;
		inline-size: 2.5rem;
		block-size: 2.5rem;
		flex: 0 0 auto;
		place-items: center;
		border-radius: var(--ns-radius-md);
		background: var(--ns-primary-soft);
		color: var(--ns-primary);
	}

	.section-heading h2,
	:global(.danger-zone h2) {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 680;
		letter-spacing: -0.025em;
	}

	.section-heading p,
	:global(.danger-zone p) {
		margin: 0.4rem 0 0;
		color: var(--ns-muted);
		font-size: 0.85rem;
		line-height: 1.55;
	}

	.credential-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: 0.85rem;
	}

	.credential-box {
		display: grid;
		gap: 0.45rem;
		padding: 0.9rem 1rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-md);
		background: var(--ns-surface-alt);
	}

	.credential-meta {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	.credential-meta > span:first-child,
	.credential-label {
		color: var(--ns-muted);
		font-size: 0.73rem;
		font-weight: 650;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.label-with-tip {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}

	.client-type-pill {
		padding: 0.15rem 0.5rem;
		border-radius: 999px;
		background: var(--ns-primary-soft);
		color: var(--ns-primary);
		font-size: 0.72rem;
		font-weight: 650;
	}

	.credential-value-row,
	.secret-value-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	.credential-value-row code,
	.secret-value-row code {
		overflow-wrap: anywhere;
		font-size: 0.86rem;
		font-weight: 560;
	}

	.credential-status {
		margin: 0;
		font-size: 0.88rem;
		line-height: 1.45;
	}

	.secret-reveal {
		display: grid;
		gap: 0.45rem;
	}

	.secret-reveal p {
		margin: 0;
		font-size: 0.84rem;
		line-height: 1.45;
	}

	.secret-value-row {
		padding: 0.55rem 0.75rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-sm);
		background: var(--ns-surface);
	}

	.settings-form,
	.delete-form {
		display: grid;
		gap: 1.15rem;
	}

	.form-actions {
		display: flex;
		justify-content: flex-end;
	}

	:global(.danger-zone) {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 1.25rem;
		padding: clamp(1.1rem, 3vw, 1.6rem);
		border-color: color-mix(in srgb, var(--ns-danger) 45%, var(--ns-border));
	}

	.application-delete-dialog {
		inline-size: min(34rem, calc(100dvw - 2rem));
		max-block-size: calc(100dvh - 2rem);
		overflow: auto;
		padding: clamp(1.2rem, 4vw, 1.75rem);
	}

	.application-delete-dialog:modal {
		overscroll-behavior: contain;
	}

	.application-delete-dialog::backdrop {
		overflow: hidden;
		overscroll-behavior: contain;
		background: rgb(10 18 13 / 48%);
	}

	.application-delete-dialog > h2 {
		margin: 0;
		font-size: 1.25rem;
		letter-spacing: -0.035em;
	}

	.application-delete-dialog > p {
		margin: 0.8rem 0 1.25rem;
		color: var(--ns-muted);
		font-size: 0.9rem;
		line-height: 1.6;
	}

	.application-delete-dialog code {
		overflow-wrap: anywhere;
		color: var(--ns-text);
		font-weight: 650;
	}

	.dialog-actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 0.65rem;
		margin-block-start: 0.5rem;
	}
</style>
