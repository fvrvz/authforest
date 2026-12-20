<script lang="ts">
	import { untrack } from 'svelte';
	import { ArrowRight } from 'lucide-svelte';
	import { superForm } from 'sveltekit-superforms';
	import Badge from '@nostyle/svelte/components/Badge.svelte';
	import Button from '@nostyle/svelte/components/Button.svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import type { PageProps } from './$types';
	import BrandLockup from '#components/BrandLockup';
	import FormField from '#components/FormField';
	import ScopeRequest from '#components/ScopeRequest';
	import ThemeToggle from '#components/ThemeToggle';
	import './authorize.css';

	let { data }: PageProps = $props();
	const { form, errors, message, enhance, submitting } = superForm(untrack(() => data.form));
	let passwordVisible = $state(false);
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
		<p class="context-footnote">Your password is verified by AuthForest and is never shared with the application.</p>
	</aside>

	<Card className="authorize-card">
		<div class="authorize-heading">
			<p class="section-kicker">Application access request</p>
			<h1 id="auth-title">Continue to {data.clientName}</h1>
			<p>Sign in to your AuthForest account to review and approve this request.</p>
		</div>

		<ScopeRequest scopes={data.scopes} />

		<form method="POST" use:enhance aria-labelledby="auth-title">
			{#if $message}
				<p class="form-message" role="alert">{$message}</p>
			{/if}

			<FormField
				id="username"
				label="Email or username"
				name="username"
				autocomplete="username"
				autocapitalize="none"
				maxlength={254}
				bind:value={$form.username}
				error={$errors.username?.[0]}
			/>

			<div class="password-field">
				<FormField
					id="password"
					label="Password"
					name="password"
					type={passwordVisible ? 'text' : 'password'}
					autocomplete="current-password"
					maxlength={1024}
					bind:value={$form.password}
					error={$errors.password?.[0]}
				/>
				<button
					class="password-toggle"
					type="button"
					aria-label={passwordVisible ? 'Hide password' : 'Show password'}
					aria-pressed={passwordVisible}
					onclick={() => (passwordVisible = !passwordVisible)}
				>
					{passwordVisible ? 'Hide' : 'Show'}
				</button>
			</div>

			<label class="consent-check">
				<input name="consent" type="checkbox" bind:checked={$form.consent} required />
				<span>
					I approve sharing the information listed above with <strong>{data.clientName}</strong>.
				</span>
			</label>

			<Button type="submit" loading={$submitting}>
				{$submitting ? 'Signing in…' : 'Sign in and continue'}
				<ArrowRight size={16} aria-hidden="true" />
			</Button>
		</form>

		<p class="authorize-safety">
			Only approve if you recognize this application. You can close this page to cancel.
		</p>
	</Card>
</main>
