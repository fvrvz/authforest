<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance as kitEnhance } from '$app/forms';
	import { page } from '$app/state';
	import { encode as encodeQr } from 'uqr';
	import { ShieldCheck, UserRound } from 'lucide-svelte';
	import BrandLockup from '#components/BrandLockup';
	import ThemeToggle from '#components/ThemeToggle';
	import Button from '#components/ui/Button.svelte';
	import Callout from '#components/ui/Callout.svelte';
	import CopyButton from '#components/ui/CopyButton.svelte';
	import InfoTip from '#components/ui/InfoTip.svelte';
	import Input from '#components/ui/Input.svelte';
	import Tabs, { type TabItem } from '#components/ui/Tabs.svelte';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const { confirmations, toasts } = getUiServices();

	let activeTab = $state(untrack(() => (page.url.searchParams.get('tab') === 'security' ? 'security' : 'profile')));
	let firstName = $state(untrack(() => data.user.firstName));
	let lastName = $state(untrack(() => data.user.lastName));
	let profileBusy = $state(false);
	let profileMessage = $state('');

	let totpSetup = $state<{ secret: string; otpauthUri: string } | null>(null);
	let recoveryCodes = $state<string[] | null>(null);
	let totpCode = $state('');
	let totpBusy = $state(false);
	let totpError = $state('');
	const qrMatrix = $derived(totpSetup ? encodeQr(totpSetup.otpauthUri, { border: 2 }) : null);

	const tabItems = $derived<TabItem[]>([
		{ value: 'profile', label: 'Profile' },
		{
			value: 'security',
			label: 'Security (MFA)',
			badge: data.totpStatus.enabled ? 'Active' : undefined
		}
	]);

	function handleTabChange(next: string) {
		const url = new URL(page.url.href);
		if (next === 'profile') url.searchParams.delete('tab');
		else url.searchParams.set('tab', next);
		window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
	}
</script>

<svelte:head>
	<title>Your account — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="account-page">
	<header class="account-header">
		<a class="brand-home" href="/">
			<BrandLockup />
		</a>
		<div class="header-actions">
			<ThemeToggle />
			<a class="btn btn-outline btn-sm" href="/admin/overview">Admin console</a>
		</div>
	</header>

	<section class="account-intro">
		<h1>Your account</h1>
		<p>Manage your AuthForest profile, authenticator app, and backup recovery codes.</p>
	</section>

	<Tabs
		items={tabItems}
		bind:value={activeTab}
		ariaLabel="Account sections"
		onchange={handleTabChange}
	>
		{#snippet children(currentTab)}
			<div
				role="tabpanel"
				id="tabpanel-profile"
				aria-labelledby="tab-profile"
				hidden={currentTab !== 'profile'}
				class="tab-panel"
			>
				<section class="panel">
					<div class="section-heading">
						<div class="section-icon">
							<UserRound size={19} aria-hidden="true" />
						</div>
						<div>
							<h2>Profile details</h2>
							<p>@{data.user.username} · {data.user.email}</p>
						</div>
					</div>

					{#if profileMessage}
						<Callout variant="success">{profileMessage}</Callout>
					{/if}

					<form
						class="account-form"
						method="POST"
						action="?/updateProfile"
						use:kitEnhance={() => {
							profileBusy = true;
							profileMessage = '';
							return async ({ update }) => {
								profileBusy = false;
								await update({ reset: false });
								profileMessage = 'Profile updated.';
								toasts.push({
									title: 'Saved',
									description: 'Your profile has been updated.',
									variant: 'success',
									durationMs: 3000
								});
							};
						}}
					>
						<div class="field-grid">
							<label class="field">
								<span>First name</span>
								<Input name="firstName" placeholder="First name" maxlength={80} bind:value={firstName} />
							</label>
							<label class="field">
								<span>Last name</span>
								<Input name="lastName" placeholder="Last name" maxlength={80} bind:value={lastName} />
							</label>
						</div>
						<div class="form-actions">
							<Button type="submit" loading={profileBusy}>Save profile</Button>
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
				<section class="panel">
					<div class="section-heading">
						<div class="section-icon">
							<ShieldCheck size={19} aria-hidden="true" />
						</div>
						<div>
							<h2>Authenticator app (TOTP)</h2>
							<p>
								{#if data.totpStatus.enabled}
									Enabled — {data.totpStatus.remainingRecoveryCodes} recovery codes remaining.
								{:else}
									Protect your account with a 6-digit time-based one-time password app.
								{/if}
							</p>
						</div>
					</div>

					{#if recoveryCodes}
						<Callout variant="warning">
							<div class="secret-reveal">
								<strong>Save these one-time recovery codes now.</strong>
								<div class="recovery-grid">
									{#each recoveryCodes as code (code)}
										<code>{code}</code>
									{/each}
								</div>
								<div class="form-actions">
									<CopyButton
										value={recoveryCodes.join('\n')}
										label="Copy recovery codes"
										successMessage="Recovery codes copied."
									/>
								</div>
							</div>
						</Callout>
					{/if}

					{#if totpSetup}
						<div class="totp-layout">
							{#if qrMatrix}
								<div class="qr-card">
									<svg
										viewBox={`0 0 ${qrMatrix.size} ${qrMatrix.size}`}
										width="164"
										height="164"
										role="img"
										aria-label="Authenticator app QR code"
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
								</div>
							{/if}
							<div class="code-box">
								<span class="label-with-tip">
									<span>Setup key</span>
									<InfoTip content="Enter manually in your authenticator app." />
								</span>
								<div class="value-row">
									<code>{totpSetup.secret}</code>
									<CopyButton value={totpSetup.secret} label="Copy setup key" />
								</div>
							</div>
						</div>

						{#if totpError}
							<Callout variant="danger">{totpError}</Callout>
						{/if}

						<form
							class="account-form"
							method="POST"
							action="?/confirmTotp"
							use:kitEnhance={() => {
								totpBusy = true;
								totpError = '';
								return async ({ result, update }) => {
									totpBusy = false;
									if (
										result.type === 'success' &&
										result.data &&
										Array.isArray(result.data.recoveryCodes)
									) {
										recoveryCodes = result.data.recoveryCodes as string[];
										totpSetup = null;
										totpCode = '';
										await update();
										return;
									}
									if (result.type === 'failure') {
										const form = result.data?.form as { message?: string } | undefined;
										totpError = form?.message ?? 'Invalid 6-digit verification code.';
										return;
									}
									await update();
								};
							}}
						>
							<label class="field">
								<span>6-digit verification code</span>
								<Input
									name="code"
									autocomplete="one-time-code"
									inputmode="numeric"
									placeholder="123456"
									maxlength={6}
									bind:value={totpCode}
									required
								/>
							</label>
							<div class="form-actions">
								<Button type="submit" loading={totpBusy}>Verify and enable MFA</Button>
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
									if (result.type === 'success' && result.data?.totpSetup) {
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
									message: 'Your TOTP secret and remaining backup codes will be removed.',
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
										description: 'Authenticator app protection removed.',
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

<style>
	.account-page {
		display: grid;
		gap: 1.25rem;
		max-inline-size: 56rem;
		margin: 0 auto;
		padding: 1.5rem 1.25rem 4rem;
	}

	.account-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}

	.brand-home {
		text-decoration: none;
		color: inherit;
	}

	.header-actions {
		display: inline-flex;
		align-items: center;
		gap: 0.65rem;
	}

	.account-intro h1 {
		margin: 0;
		font-size: 1.6rem;
	}

	.account-intro p {
		margin: 0.35rem 0 0;
		color: var(--ns-muted);
	}

	.tab-panel {
		display: grid;
		gap: 1rem;
	}

	.tab-panel[hidden] {
		display: none;
	}

	.panel {
		display: grid;
		gap: 1.15rem;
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

	h2 {
		margin: 0;
		font-size: 1.05rem;
	}

	.section-heading p {
		margin: 0.35rem 0 0;
		color: var(--ns-muted);
		font-size: 0.85rem;
	}

	.account-form {
		display: grid;
		gap: 1rem;
	}

	.field-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
		gap: 1rem;
	}

	.field {
		display: grid;
		gap: 0.35rem;
		font-size: 0.84rem;
		font-weight: 600;
	}

	.form-actions {
		display: flex;
		justify-content: flex-end;
	}

	.totp-layout {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 1rem;
	}

	.qr-card {
		padding: 0.7rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-md);
		background: #ffffff;
	}

	.code-box {
		flex: 1 1 14rem;
		display: grid;
		gap: 0.45rem;
		padding: 0.9rem 1rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-md);
		background: var(--ns-surface-alt);
	}

	.label-with-tip {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		font-size: 0.75rem;
		font-weight: 650;
		text-transform: uppercase;
		color: var(--ns-muted);
	}

	.value-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	.secret-reveal {
		display: grid;
		gap: 0.5rem;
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
</style>
