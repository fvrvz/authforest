<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import Alert from '@nostyle/svelte/components/Alert.svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import BrandLockup from '#components/BrandLockup';
	import FormField from '#components/form/FormField.svelte';
	import Button from '#components/ui/Button.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import { ResetPasswordSchema } from '#schemas/password-reset.schema';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const resetForm = superForm(untrack(() => data.form), {
		validators: valibotClient(ResetPasswordSchema),
		validationMethod: 'onsubmit'
	});
	const { form, message, enhance, submitting } = resetForm;
</script>

<svelte:head>
	<title>Reset password — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="reset-page">
	<BrandLockup />
	<Card className="reset-card">
		<h1>Reset your password</h1>
		<p class="subtitle">Choose a new password of at least 8 characters to regain access.</p>

		{#if $message}
			<Alert variant={$message.startsWith('Password updated') ? 'success' : 'danger'}>
				{$message}
			</Alert>
		{/if}

		<form method="POST" use:enhance class="reset-form">
			{#if $form.token}
				<HiddenInput name="token" value={$form.token} />
			{:else}
				<FormField
					form={resetForm}
					name="token"
					label="Reset token"
					autocomplete="off"
					required
				/>
			{/if}
			<FormField
				form={resetForm}
				name="password"
				label="New password"
				type="password"
				autocomplete="new-password"
				required
			/>
			<Button type="submit" loading={$submitting}>Update password</Button>
		</form>

		<a class="back-link" href="/admin/login">Back to sign in</a>
	</Card>
</main>

<style>
	.reset-page {
		min-block-size: 100dvh;
		display: grid;
		align-content: center;
		justify-items: center;
		gap: 1.5rem;
		padding: 2rem 1rem;
	}

	:global(.reset-card) {
		width: min(100%, 26rem);
		display: grid;
		gap: 1rem;
		padding: 1.75rem;
	}

	h1 {
		margin: 0;
		font-size: 1.4rem;
		letter-spacing: -0.025em;
	}

	.subtitle {
		margin: 0;
		color: var(--ns-muted);
		font-size: 0.9rem;
		line-height: 1.5;
	}

	.reset-form {
		display: grid;
		gap: 1rem;
	}

	.back-link {
		font-size: 0.86rem;
		color: var(--ns-primary);
		text-decoration: none;
		justify-self: start;
	}

	.back-link:hover {
		text-decoration: underline;
	}
</style>
