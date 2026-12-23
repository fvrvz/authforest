<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance as kitEnhance } from '$app/forms';
	import { page } from '$app/state';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import { Building2, Hash, ShieldCheck } from 'lucide-svelte';
	import { encode as encodeQr } from 'uqr';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import FormField from '#components/form/FormField.svelte';
	import Button from '#components/ui/Button.svelte';
	import Callout from '#components/ui/Callout.svelte';
	import CopyButton from '#components/ui/CopyButton.svelte';
	import InfoTip from '#components/ui/InfoTip.svelte';
	import Tabs, { type TabItem } from '#components/ui/Tabs.svelte';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import {
		AdminOrganizationRenameSchema,
		TotpConfirmSchema
	} from '#schemas/admin-organization-settings.schema';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const { confirmations, toasts } = getUiServices();

	function resolveTab(raw: string | null): string {
		return raw === 'security' ? 'security' : 'organization';
	}

	let activeTab = $state(untrack(() => resolveTab(page.url.searchParams.get('tab'))));

	function handleTabChange(next: string) {
		const url = new URL(page.url.href);
		if (next === 'organization') url.searchParams.delete('tab');
		else url.searchParams.set('tab', next);
		window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
	}

	let totpSetup = $state<{ secret: string; otpauthUri: string } | null>(null);
	let recoveryCodes = $state<string[] | null>(null);
	let totpBusy = $state(false);
	const qrMatrix = $derived(totpSetup ? encodeQr(totpSetup.otpauthUri, { border: 2 }) : null);

	const renameForm = superForm(untrack(() => data.form), {
		validators: valibotClient(AdminOrganizationRenameSchema),
		validationMethod: 'onblur',
		onResult({ result }) {
			if (result.type === 'success') {
				toasts.push({
					title: 'Saved',
					description: 'Organization name updated.',
					variant: 'success',
					durationMs: 3000
				});
			}
		}
	});
	const { enhance, submitting, message, tainted: renameTainted } = renameForm;

	const totpConfirmForm = superForm(untrack(() => data.totpConfirmForm), {
		validators: valibotClient(TotpConfirmSchema),
		validationMethod: 'onsubmit',
		onResult({ result }) {
			if (
				result.type === 'success' &&
				result.data &&
				Array.isArray(result.data.recoveryCodes)
			) {
				recoveryCodes = result.data.recoveryCodes as string[];
				totpSetup = null;
				toasts.push({
					title: 'MFA enabled',
					description: 'Save your backup recovery codes now.',
					variant: 'success',
					durationMs: 5000
				});
			}
		}
	});
	const {
		enhance: confirmEnhance,
		submitting: confirming,
		message: confirmMessage
	} = totpConfirmForm;

	const tabItems = $derived<TabItem[]>([
		{
			value: 'organization',
			label: 'Organization',
			badge: renameForm.isTainted($renameTainted) ? 'Unsaved' : undefined
		},
		{
			value: 'security',
			label: 'Security (MFA)',
			badge: data.totpStatus.enabled ? 'Active' : undefined
		}
	]);
</script>

<svelte:head>
	<title>Organization settings — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="org-settings">
		<AdminPageHeading
			eyebrow={data.organization.slug}
			title="Settings"
			description="Manage your IDP organization details, tenant identifiers, and administrator MFA."
		/>

		<Tabs
			items={tabItems}
			bind:value={activeTab}
			ariaLabel="Settings sections"
			onchange={handleTabChange}
		>
			{#snippet children(currentTab)}
				<div
					role="tabpanel"
					id="tabpanel-organization"
					aria-labelledby="tab-organization"
					hidden={currentTab !== 'organization'}
					class="tab-panel"
				>
					<section class="settings-section" aria-labelledby="org-identifiers-title">
						<div class="section-heading">
							<div class="section-icon">
								<Hash size={19} aria-hidden="true" />
							</div>
							<div>
								<h2 id="org-identifiers-title">Tenant identifiers</h2>
								<p>Read-only identifiers used in OIDC claims, SCIM routes, and audit exports.</p>
							</div>
						</div>

						<div class="identifier-grid">
							<div class="identifier-box">
								<span class="identifier-label">
									<span>Organization ID</span>
									<InfoTip content="Emitted as the org_id claim in OIDC access and ID tokens." />
								</span>
								<div class="identifier-value">
									<code>{data.organization.id}</code>
									<CopyButton
										value={data.organization.id}
										label="Copy organization ID"
										successMessage="Organization ID copied to clipboard."
									/>
								</div>
							</div>

							<div class="identifier-box">
								<span class="identifier-label">
									<span>Organization slug</span>
									<InfoTip content="URL-safe identifier used in SAML metadata and organization-scoped admin routes." />
								</span>
								<div class="identifier-value">
									<code>{data.organization.slug}</code>
									<CopyButton
										value={data.organization.slug}
										label="Copy organization slug"
										successMessage="Organization slug copied to clipboard."
									/>
								</div>
							</div>
						</div>
					</section>

					<section class="settings-section" aria-labelledby="org-profile-title">
						<div class="section-heading">
							<div class="section-icon">
								<Building2 size={19} aria-hidden="true" />
							</div>
							<div>
								<h2 id="org-profile-title">Organization profile</h2>
								<p>Shown in the admin console navigation and organization switcher.</p>
							</div>
						</div>

						{#if $message}
							<Callout variant={page.status >= 400 ? 'danger' : 'success'}>
								{$message}
							</Callout>
						{/if}

						<form class="settings-form" method="POST" action="?/rename" use:enhance>
							<FormField
								form={renameForm}
								name="name"
								label="Organization name"
								tooltip="Display name shown to administrators. Changing this does not change the organization ID or slug."
								placeholder="e.g. FaySo"
								minlength={2}
								maxlength={120}
							/>
							<div class="form-actions">
								<Button type="submit" loading={$submitting}>Save organization name</Button>
							</div>
						</form>
					</section>
				</div>

				<div
					role="tabpanel"
					id="tabpanel-security"
					aria-labelledby="tab-security"
					hidden={currentTab !== 'security'}
					class="tab-panel"
				>
					<section class="settings-section" aria-labelledby="mfa-totp-title">
						<div class="section-heading">
							<div class="section-icon">
								<ShieldCheck size={19} aria-hidden="true" />
							</div>
							<div>
								<h2 id="mfa-totp-title">Authenticator app (TOTP)</h2>
								<p>
									{#if data.totpStatus.enabled}
										Enabled — {data.totpStatus.remainingRecoveryCodes} backup recovery codes remaining.
									{:else}
										Add an RFC 6238 authenticator app (1Password, Google Authenticator, Authy) for
										time-based one-time passwords.
									{/if}
								</p>
							</div>
						</div>

						{#if recoveryCodes}
							<Callout variant="warning">
								<div class="secret-reveal">
									<strong>Save these one-time recovery codes now.</strong>
									<p>Each code can be used once if you lose access to your authenticator app.</p>
									<div class="recovery-grid">
										{#each recoveryCodes as code (code)}
											<code>{code}</code>
										{/each}
									</div>
									<div class="form-actions">
										<CopyButton
											value={recoveryCodes.join('\n')}
											label="Copy all recovery codes"
											successMessage="Recovery codes copied to clipboard."
										/>
									</div>
								</div>
							</Callout>
						{/if}

						{#if totpSetup}
							<div class="totp-setup-layout">
								{#if qrMatrix}
									<div class="qr-card" aria-label="Authenticator app QR code">
										<svg
											viewBox={`0 0 ${qrMatrix.size} ${qrMatrix.size}`}
											width="164"
											height="164"
											role="img"
											aria-label="Scan this QR code with your authenticator app"
											shape-rendering="crispEdges"
										>
											<rect width={qrMatrix.size} height={qrMatrix.size} fill="#ffffff" />
											{#each qrMatrix.data as row, y (y)}
												{#each row as cell, x (x)}
													{#if cell}
														<rect {x} {y} width="1" height="1" fill="#000000" />
													{/if}
												{/each}
											{/each}
										</svg>
										<span class="qr-caption">Scan with your authenticator app</span>
									</div>
								{/if}

								<div class="identifier-grid totp-codes">
								<div class="identifier-box">
									<span class="identifier-label">
										<span>Setup key (Base32)</span>
										<InfoTip content="Enter this key manually in your authenticator app." />
									</span>
									<div class="identifier-value">
										<code>{totpSetup.secret}</code>
										<CopyButton
											value={totpSetup.secret}
											label="Copy setup key"
											successMessage="TOTP setup key copied."
										/>
									</div>
								</div>

								<div class="identifier-box">
									<span class="identifier-label">
										<span>otpauth URI</span>
										<InfoTip content="Paste into an authenticator or QR generator to enroll." />
									</span>
									<div class="identifier-value">
										<code class="uri-preview">{totpSetup.otpauthUri}</code>
										<CopyButton
											value={totpSetup.otpauthUri}
											label="Copy otpauth URI"
											successMessage="otpauth URI copied."
										/>
									</div>
								</div>
								</div>
							</div>

							{#if $confirmMessage && !recoveryCodes}
								<Callout variant={page.status >= 400 ? 'danger' : 'success'}>
									{$confirmMessage}
								</Callout>
							{/if}

							<form class="settings-form" method="POST" action="?/confirmTotp" use:confirmEnhance>
								<FormField
									form={totpConfirmForm}
									name="code"
									label="Verification code"
									tooltip="Enter the current 6-digit code generated by your authenticator app to confirm setup."
									autocomplete="one-time-code"
									inputmode="numeric"
									placeholder="123456"
									maxlength={6}
								/>
								<div class="form-actions">
									<Button type="submit" loading={$confirming}>Verify and enable MFA</Button>
								</div>
							</form>
						{:else if !data.totpStatus.enabled}
							<form
								method="POST"
								action="?/beginTotp"
								use:kitEnhance={() => {
									totpBusy = true;
									return async ({ result, update }) => {
										totpBusy = false;
										if (
											result.type === 'success' &&
											result.data &&
											result.data.totpSetup
										) {
											totpSetup = result.data.totpSetup as {
												secret: string;
												otpauthUri: string;
											};
											recoveryCodes = null;
										}
										await update();
									};
								}}
							>
								<div class="form-actions">
									<Button type="submit" loading={totpBusy}>Set up authenticator app</Button>
								</div>
							</form>
						{:else}
							<form
								method="POST"
								action="?/disableTotp"
								use:kitEnhance={async ({ cancel }) => {
									const confirmed = await confirmations.ask({
										title: 'Disable authenticator app?',
										message:
											'This removes your TOTP secret and invalidates all remaining backup recovery codes.',
										confirmText: 'Disable MFA',
										variant: 'danger'
									});
									if (!confirmed) {
										cancel();
										return;
									}
									totpBusy = true;
									return async ({ update }) => {
										totpBusy = false;
										recoveryCodes = null;
										totpSetup = null;
										await update();
										toasts.push({
											title: 'MFA disabled',
											description: 'Authenticator app protection has been removed.',
											variant: 'success',
											durationMs: 4000
										});
									};
								}}
							>
								<div class="form-actions">
									<Button type="submit" variant="danger" loading={totpBusy}>
										Disable authenticator app
									</Button>
								</div>
							</form>
						{/if}
					</section>
				</div>
			{/snippet}
		</Tabs>
	</main>
</AdminShell>

<style>
	.org-settings {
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

	.section-heading h2 {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 680;
		letter-spacing: -0.025em;
	}

	.section-heading p {
		margin: 0.4rem 0 0;
		color: var(--ns-muted);
		font-size: 0.85rem;
		line-height: 1.55;
	}

	.identifier-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: 0.85rem;
	}

	.identifier-box {
		display: grid;
		gap: 0.45rem;
		padding: 0.9rem 1rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-md);
		background: var(--ns-surface-alt);
	}

	.identifier-label {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		color: var(--ns-muted);
		font-size: 0.73rem;
		font-weight: 650;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.identifier-value {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	.identifier-value code {
		overflow-wrap: anywhere;
		font-size: 0.86rem;
		font-weight: 560;
	}

	.uri-preview {
		font-size: 0.75rem;
		max-inline-size: 100%;
	}

	.totp-setup-layout {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 1.25rem;
	}

	.totp-codes {
		flex: 1 1 18rem;
	}

	.qr-card {
		display: grid;
		justify-items: center;
		gap: 0.45rem;
		padding: 0.75rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-md);
		background: #ffffff;
	}

	.qr-caption {
		color: #374151;
		font-size: 0.74rem;
		font-weight: 560;
	}

	.secret-reveal {
		display: grid;
		gap: 0.5rem;
	}

	.secret-reveal p {
		margin: 0;
		font-size: 0.84rem;
	}

	.recovery-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr));
		gap: 0.45rem;
		padding: 0.75rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-sm);
		background: var(--ns-surface);
	}

	.recovery-grid code {
		font-size: 0.86rem;
		font-weight: 600;
		text-align: center;
	}

	.settings-form {
		display: grid;
		gap: 1.15rem;
	}

	.form-actions {
		display: flex;
		justify-content: flex-end;
	}
</style>
