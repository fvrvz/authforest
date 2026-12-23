<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import * as v from 'valibot';
	import { PasskeyAuthenticationOptionsSchema } from '#schemas/passkey.schema';
	import { AuthorizeLoginSchema } from '#schemas/auth.schema';
	import { browserSupportsWebAuthn, startAuthentication } from '@simplewebauthn/browser';
	import { ArrowRight } from 'lucide-svelte';
	import { superForm } from 'sveltekit-superforms';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { Control, Field, FieldErrors, Label } from 'formsnap';
	import Callout from '#components/ui/Callout.svelte';
	import Badge from '@nostyle/svelte/components/Badge.svelte';
	import Button from '#components/ui/Button.svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import type { PageProps } from './$types';
	import BrandLockup from '#components/BrandLockup';
	import FormField from '#components/form/FormField.svelte';
	import Checkbox from '#components/ui/Checkbox.svelte';
	import { postSvelteKitAction } from '#utils/sveltekit-action';
	import ScopeRequest from '#components/ScopeRequest';
	import ThemeToggle from '#components/ThemeToggle';
	import './authorize.css';

	let { data }: PageProps = $props();
	const authorizationForm = superForm(untrack(() => data.form), {
		validators: valibotClient(AuthorizeLoginSchema),
		validationMethod: 'onblur'
	});
	const { form, message, enhance, submitting } = authorizationForm;
	let passwordVisible = $state(false);
	let passkeyError = $state('');
	let passkeyPending = $state(false);

	function actionUrl(): string {
		return `${page.url.pathname}${page.url.search}`;
	}

	async function signInWithPasskey() {
		passkeyError = '';
		if (!$form.consent) {
			passkeyError = 'Approve the requested access to continue.';
			return;
		}
		if (!browserSupportsWebAuthn()) {
			passkeyError = 'Passkeys are not supported by this browser.';
			return;
		}
		passkeyPending = true;
		try {
			const optionsBody = new FormData();
			optionsBody.set('_action', 'passkeyOptions');
			const optionsResult = await postSvelteKitAction(actionUrl(), optionsBody);
			if (optionsResult.type !== 'success') {
				passkeyError = 'Unable to start passkey sign-in. Please try again.';
				return;
			}
			const options = v.parse(PasskeyAuthenticationOptionsSchema, optionsResult.data?.options);
			const credential = await startAuthentication({ optionsJSON: options });
			const body = new FormData();
			body.set('_action', 'passkeyVerify');
			body.set('credential', JSON.stringify(credential));
			body.set('consent', 'true');
			const result = await postSvelteKitAction(actionUrl(), body);
			if (result.type === 'redirect') {
				window.location.assign(result.location);
				return;
			}
			passkeyError = 'Passkey sign-in could not be completed. Please try again.';
		} catch (error) {
			passkeyError = error instanceof Error && error.name === 'NotAllowedError'
				? 'Passkey sign-in was cancelled or timed out.'
				: 'Passkey sign-in could not be completed. Please try again.';
		} finally {
			passkeyPending = false;
		}
	}
</script>

<svelte:head>
	<title>Authorize {data.clientName} — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="authorize-page">
	<aside class="authorize-context" aria-label="AuthForest information">
		<div class="auth-brand-row">
			<BrandLockup />
			<ThemeToggle />
		</div>
		<div class="context-copy">
			<Badge variant="success">Secure authorization</Badge>
			<p class="context-title">Your identity. Your choice.</p>
			<p>
				Review what this application is requesting before you sign in and approve access.
			</p>
		</div>
		<p class="context-footnote">Your credentials are verified by AuthForest and are never shared with the application.</p>
	</aside>

	<Card className="authorize-card">
		<div class="authorize-heading">
			<p class="section-kicker">Application access request</p>
			<h1 id="auth-title">Continue to {data.clientName}</h1>
			<p>Sign in to your AuthForest account to review and approve this request.</p>
		</div>

		<ScopeRequest scopes={data.scopes} />

		{#if !data.passwordLoginEnabled && !data.passkeyLoginEnabled && data.identityProviders.length === 0}
			<Callout variant="danger">
				No sign-in method is currently available for this application in this organization.
				Contact the organization administrator.
			</Callout>
		{/if}

		<form method="POST" action={actionUrl()} use:enhance aria-labelledby="auth-title">
			{#if $message}
				<Callout variant="danger">{$message}</Callout>
			{/if}

			{#if data.passwordLoginEnabled}
			<FormField
				form={authorizationForm}
				id="username"
				label="Email or username"
				name="username"
				autocomplete="username"
				autocapitalize="none"
				maxlength={254}
			/>

			<div class="password-field">
				<FormField
					form={authorizationForm}
					id="password"
					label="Password"
					name="password"
					type={passwordVisible ? 'text' : 'password'}
					autocomplete="current-password"
					maxlength={1024}
				/>
				<Button
					variant="ghost"
					class="password-toggle"
					aria-label={passwordVisible ? 'Hide password' : 'Show password'}
					aria-pressed={passwordVisible}
					onclick={() => (passwordVisible = !passwordVisible)}
				>
					{passwordVisible ? 'Hide' : 'Show'}
				</Button>
			</div>
			<a class="forgot-password-link" href="/reset-password">Forgot password?</a>
			{/if}

			<Field form={authorizationForm} name="consent">
				<Control>
					{#snippet children({ props })}
						<div class="consent-check">
							<Checkbox
								{...props}
								name="consent"
								bind:checked={$form.consent}
								required
							/>
							<Label>
								I approve sharing the information listed above with <strong>{data.clientName}</strong>.
							</Label>
						</div>
					{/snippet}
				</Control>
				<FieldErrors class="auth-form-errors" />
			</Field>

			{#if data.passwordLoginEnabled}
				<Button type="submit" loading={$submitting}>
					{$submitting ? 'Signing in…' : 'Sign in and continue'}
					<ArrowRight size={16} aria-hidden="true" />
				</Button>
			{/if}
			{#if data.passkeyLoginEnabled}
				<Button type="button" disabled={passkeyPending} onclick={signInWithPasskey}>
					{passkeyPending ? 'Waiting for passkey…' : 'Sign in with passkey'}
				</Button>
			{/if}
			{#if passkeyError}
				<Callout variant="danger">{passkeyError}</Callout>
			{/if}
		</form>

		{#if data.identityProviders.length > 0}
			<div class="federation-options" aria-label="External sign-in providers">
				<p class="section-kicker">Or continue with</p>
				<div class="federation-buttons">
					{#each data.identityProviders as provider (provider.slug)}
						<a
							class="btn btn-secondary"
							href={`/oauth2/federation/${encodeURIComponent(data.organizationSlug)}/${encodeURIComponent(provider.slug)}?return_to=${encodeURIComponent(actionUrl())}`}
						>
							Continue with {provider.name}
						</a>
					{/each}
				</div>
			</div>
		{/if}

		<p class="authorize-safety">
			Only approve if you recognize this application. You can close this page to cancel.
		</p>
	</Card>
</main>
