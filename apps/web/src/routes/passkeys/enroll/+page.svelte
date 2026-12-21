<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import * as v from 'valibot';
	import { browserSupportsWebAuthn, startRegistration } from '@simplewebauthn/browser';
	import Button from '#components/ui/Button.svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import Alert from '@nostyle/svelte/components/Alert.svelte';
	import { PasskeyRegistrationOptionsSchema } from '#schemas/passkey.schema';
	import BrandLockup from '#components/BrandLockup';
	import { postSvelteKitAction } from '#utils/sveltekit-action';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let ready = $state(untrack(() => data.ready));
	let pending = $state(false);
	let registered = $state(false);
	let message = $state('');

	async function action(name: string, body: FormData) {
		return postSvelteKitAction(`?/${name}`, body);
	}

	onMount(() => {
		const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
		if (!token) return;
		window.history.replaceState(window.history.state, '', window.location.pathname);
		const body = new FormData();
		body.set('token', token);
		pending = true;
		void action('start', body).then((result) => {
			if (result.type === 'success') ready = true;
			else message = 'The enrollment link is invalid or expired.';
		}).catch(() => {
			message = 'Unable to open the enrollment link. Please try again.';
		}).finally(() => {
			pending = false;
		});
	});

	async function register() {
		message = '';
		if (!browserSupportsWebAuthn()) {
			message = 'Passkeys are not supported by this browser.';
			return;
		}
		pending = true;
		try {
			const optionsResult = await action('options', new FormData());
			if (optionsResult.type !== 'success') {
				message = 'Your enrollment session expired. Request a new link.';
				return;
			}
			const options = v.parse(PasskeyRegistrationOptionsSchema, optionsResult.data?.options);
			const credential = await startRegistration({ optionsJSON: options });
			const body = new FormData();
			body.set('credential', JSON.stringify(credential));
			const result = await action('verify', body);
			if (result.type === 'success') {
				registered = true;
				ready = false;
			} else {
				message = 'Passkey registration could not be completed. Request a new link if needed.';
			}
		} catch (error) {
			message = error instanceof Error && error.name === 'NotAllowedError'
				? 'Passkey registration was cancelled or timed out.'
				: 'Passkey registration could not be completed. Please try again.';
		} finally {
			pending = false;
		}
	}
</script>

<svelte:head>
	<title>Register a passkey — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="enrollment">
	<BrandLockup />
	<Card className="enrollment-card">
		<h1>Register a passkey</h1>
		{#if registered}
			<p>Your passkey is registered. Return to your application and sign in with it.</p>
		{:else if ready}
			<p>Use your device or a security key to create a passkey for your AuthForest account.</p>
			<p>Your browser may offer your device's passkey manager, such as iCloud Keychain or Windows Hello.</p>
			<Button type="button" loading={pending} onclick={register}>Create passkey</Button>
		{:else if pending}
			<p>Opening your enrollment link…</p>
		{:else}
			<p>Open a valid, single-use enrollment link to continue.</p>
		{/if}
		{#if message}<Alert variant="danger">{message}</Alert>{/if}
	</Card>
</main>

<style>
	.enrollment { max-width: 36rem; margin: 4rem auto; padding: 1.5rem; }
</style>
