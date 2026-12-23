<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance as kitEnhance } from '$app/forms';
	import { browserSupportsWebAuthn, startAuthentication } from '@simplewebauthn/browser';
	import * as v from 'valibot';
	import BrandLockup from '#components/BrandLockup';
	import Button from '#components/ui/Button.svelte';
	import Callout from '#components/ui/Callout.svelte';
	import Input from '#components/ui/Input.svelte';
	import { superForm } from 'sveltekit-superforms';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { LoginSchema } from '#schemas/auth.schema';
	import FormField from '#components/form/FormField.svelte';
	import { PasskeyAuthenticationOptionsSchema } from '#schemas/passkey.schema';
	import { postSvelteKitAction } from '#utils/sveltekit-action';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const loginForm = superForm(untrack(() => data.adminLoginForm), {
		validators: valibotClient(LoginSchema),
		validationMethod: 'onblur',
		onResult({ result }) {
			if (result.type === 'success' && result.data?.mfaRequired) {
				mfaStep = true;
			}
		}
	});
	const { message, enhance, submitting } = loginForm;
	let pending = $state(false);
	let passkeyError = $state('');
	let mfaStep = $state(untrack(() => data.mfaPending));
	let mfaCode = $state('');
	let mfaError = $state('');
	let mfaPending = $state(false);

	async function signInWithPasskey() {
		passkeyError = '';
		if (!browserSupportsWebAuthn()) {
			passkeyError = 'Passkeys are not supported by this browser.';
			return;
		}
		pending = true;
		try {
			const result = await postSvelteKitAction('?/passkeyOptions', new FormData());
			if (result.type !== 'success') {
				passkeyError = 'Unable to start passkey sign-in. Please try again.';
				return;
			}
			const options = v.parse(PasskeyAuthenticationOptionsSchema, result.data?.options);
			const credential = await startAuthentication({ optionsJSON: options });
			const body = new FormData();
			body.set('credential', JSON.stringify(credential));
			const verified = await postSvelteKitAction('?/passkeyVerify', body);
			if (verified.type === 'redirect') {
				window.location.assign(verified.location);
				return;
			}
			if (verified.type === 'success' && verified.data?.mfaRequired) {
				mfaStep = true;
				return;
			}
			passkeyError = 'Passkey sign-in could not be completed.';
		} catch (error) {
			passkeyError = error instanceof Error && error.name === 'NotAllowedError'
				? 'Passkey sign-in was cancelled or timed out.'
				: 'Passkey sign-in could not be completed.';
		} finally {
			pending = false;
		}
	}
</script>

<svelte:head>
	<title>Administrator sign in — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="admin-login">
	<BrandLockup />
	{#if mfaStep}
		<h1>Two-factor verification</h1>
		<p>Enter the 6-digit code from your authenticator app or an 8-character recovery code.</p>
		<form
			method="POST"
			action="?/verifyMfa"
			use:kitEnhance={() => {
				mfaPending = true;
				mfaError = '';
				return async ({ result, update }) => {
					mfaPending = false;
					if (result.type === 'redirect') {
						window.location.assign(result.location);
						return;
					}
					if (result.type === 'failure' && typeof result.data?.mfaError === 'string') {
						mfaError = result.data.mfaError;
						return;
					}
					await update();
				};
			}}
		>
			<label class="auth-form-label" for="mfa-code">Verification or recovery code</label>
			<Input
				id="mfa-code"
				name="code"
				autocomplete="one-time-code"
				placeholder="123456 or XXXX-XXXX"
				maxlength={16}
				bind:value={mfaCode}
				required
			/>
			{#if mfaError}<Callout variant="danger">{mfaError}</Callout>{/if}
			<Button type="submit" loading={mfaPending}>Verify and sign in</Button>
		</form>
	{:else}
		<h1>Administrator sign in</h1>
		<p>Sign in with an administrator account to manage AuthForest.</p>
		<p>Passkey sign-in requires a passkey you have already registered. After signing in with a password, create an enrollment link under Users and roles.</p>
		<Button type="button" disabled={pending} onclick={signInWithPasskey}>
			{pending ? 'Waiting for passkey…' : 'Sign in with a passkey'}
		</Button>
		{#if passkeyError}<Callout variant="danger">{passkeyError}</Callout>{/if}
		<h2>Use a password</h2>
		<form method="POST" action="?/password" use:enhance>
			<FormField form={loginForm} id="username" name="username" label="Username or email" autocomplete="username" maxlength={254} />
			<FormField form={loginForm} id="password" name="password" label="Password" type="password" autocomplete="current-password" maxlength={1024} />
			<a class="forgot-link" href="/reset-password">Forgot password?</a>
			{#if $message}<Callout variant="danger">{$message}</Callout>{/if}
			<Button type="submit" loading={$submitting}>Sign in</Button>
		</form>
	{/if}
</main>

<style>
	.admin-login { max-width: 32rem; margin: 4rem auto; padding: 1.5rem; }
	form { display: grid; gap: 0.75rem; }
	.forgot-link { justify-self: start; font-size: 0.85rem; color: var(--ns-primary); text-decoration: none; }
	.forgot-link:hover { text-decoration: underline; }
</style>
