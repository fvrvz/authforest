<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm } from 'sveltekit-superforms';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const { form, errors, message, enhance, submitting } = superForm(untrack(() => data.form));
	let passwordVisible = $state(false);

	const scopeDescriptions: Record<string, string> = {
		openid: 'Verify your identity',
		profile: 'Read your profile information',
		email: 'Read your email address',
		offline_access: 'Maintain access after this sign-in',
	};
</script>

<svelte:head>
	<title>Sign in to AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="auth-shell">
	<section class="auth-card" aria-labelledby="auth-title">
		<header class="card-header">
			<div class="brand-mark" aria-hidden="true">A</div>
			<p class="eyebrow">Secure authorization</p>
			<h1 id="auth-title">Continue to {data.clientName}</h1>
			<p class="intro">Sign in to your AuthForest account to review and approve this request.</p>
		</header>

		<section class="permissions" aria-labelledby="permissions-title">
			<h2 id="permissions-title">Access requested</h2>
			<ul>
				{#each data.scopes as scope (scope)}
					<li>
						<span>{scopeDescriptions[scope] ?? scope}</span>
						<code>{scope}</code>
					</li>
				{/each}
			</ul>
		</section>

		<form method="POST" use:enhance aria-label="Sign in and authorize application">
			{#if $message}
				<p class="form-message" role="alert">{$message}</p>
			{/if}

			<div class="field">
				<label for="username">Email or username</label>
				<input
					id="username"
					name="username"
					type="text"
					autocomplete="username"
					autocapitalize="none"
					spellcheck="false"
					required
					maxlength="254"
					bind:value={$form.username}
					aria-invalid={$errors.username?.length ? 'true' : undefined}
					aria-describedby={$errors.username?.[0] ? 'username-error' : undefined}
				/>
				{#if $errors.username?.[0]}
					<p class="field-error" id="username-error">{$errors.username[0]}</p>
				{/if}
			</div>

			<div class="field">
				<label for="password">Password</label>
				<div class="password-input">
					<input
						id="password"
						name="password"
						type={passwordVisible ? 'text' : 'password'}
						autocomplete="current-password"
						required
						maxlength="1024"
						bind:value={$form.password}
						aria-invalid={$errors.password?.length ? 'true' : undefined}
						aria-describedby={$errors.password?.[0] ? 'password-error' : undefined}
					/>
					<button
						class="visibility-toggle"
						type="button"
						aria-label={passwordVisible ? 'Hide password' : 'Show password'}
						aria-pressed={passwordVisible}
						onclick={() => (passwordVisible = !passwordVisible)}
					>
						{passwordVisible ? 'Hide' : 'Show'}
					</button>
				</div>
				{#if $errors.password?.[0]}
					<p class="field-error" id="password-error">{$errors.password[0]}</p>
				{/if}
			</div>

			<label class="consent">
				<input name="consent" type="checkbox" bind:checked={$form.consent} required />
				<span>
					I approve sharing the information listed above with <strong>{data.clientName}</strong>.
				</span>
			</label>

			<button class="submit-button" type="submit" disabled={$submitting}>
				{$submitting ? 'Signing in…' : 'Sign in and continue'}
				<span aria-hidden="true">→</span>
			</button>
		</form>

		<footer class="card-footer">
			<p>Your password is sent only to AuthForest and is never shared with the application.</p>
		</footer>
	</section>
</main>

<style>
	:global(body) {
		margin: 0;
		background:
			radial-gradient(ellipse at 50% 0%, rgb(73 117 255 / 13%), transparent 50%),
			#0b1020;
		color: #edf1ff;
		font-family:
			Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
	}

	.auth-shell {
		display: grid;
		min-height: 100svh;
		place-items: center;
		padding: 2rem 1rem;
	}

	.auth-card {
		width: min(100%, 28rem);
		padding: clamp(1.5rem, 5vw, 2.5rem);
		border: 1px solid rgb(164 179 226 / 16%);
		border-radius: 1.25rem;
		background: rgb(18 25 46 / 94%);
		box-shadow: 0 2rem 6rem rgb(0 0 0 / 28%);
	}

	.card-header {
		text-align: center;
	}

	.brand-mark {
		display: grid;
		width: 2.75rem;
		height: 2.75rem;
		margin: 0 auto 1.5rem;
		place-items: center;
		border: 1px solid rgb(136 164 255 / 42%);
		border-radius: 0.9rem;
		background: linear-gradient(145deg, #90a9ff, #526edb);
		color: #10172b;
		font-size: 1.25rem;
		font-weight: 800;
	}

	.eyebrow {
		margin: 0 0 0.6rem;
		color: #91aaff;
		font-size: 0.75rem;
		font-weight: 700;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}

	h1 {
		margin: 0;
		font-size: clamp(1.5rem, 5vw, 1.85rem);
		letter-spacing: -0.035em;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}

	.intro {
		margin: 0.75rem 0 0;
		color: #aeb8d1;
		font-size: 0.93rem;
		line-height: 1.55;
	}

	.permissions {
		margin: 1.75rem 0;
		padding: 1rem;
		border: 1px solid rgb(164 179 226 / 13%);
		border-radius: 0.8rem;
		background: rgb(7 12 27 / 42%);
	}

	.permissions h2 {
		margin: 0 0 0.75rem;
		color: #d9e0f6;
		font-size: 0.85rem;
		font-weight: 650;
	}

	.permissions ul {
		display: grid;
		gap: 0.65rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.permissions li {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.75rem;
		color: #aeb8d1;
		font-size: 0.82rem;
	}

	.permissions code {
		color: #8fa7ff;
		font-size: 0.72rem;
	}

	form,
	.field {
		display: grid;
		gap: 0.65rem;
	}

	form {
		gap: 1.15rem;
	}

	.field label {
		color: #e0e6f7;
		font-size: 0.84rem;
		font-weight: 600;
	}

	input[type="text"],
	input[type="password"] {
		box-sizing: border-box;
		width: 100%;
		min-height: 2.9rem;
		padding: 0.7rem 0.85rem;
		border: 1px solid #35415f;
		border-radius: 0.6rem;
		outline: none;
		background: #0c1327;
		color: #f3f5ff;
		font: inherit;
		font-size: 0.9rem;
	}

	input[type="text"]:focus,
	input[type="password"]:focus {
		border-color: #8fa7ff;
		box-shadow: 0 0 0 3px rgb(115 143 255 / 17%);
	}

	input[aria-invalid="true"] {
		border-color: #ff8291;
	}

	.password-input {
		position: relative;
	}

	.password-input input {
		padding-right: 4.5rem;
	}

	.visibility-toggle {
		position: absolute;
		top: 50%;
		right: 0.55rem;
		padding: 0.35rem 0.45rem;
		transform: translateY(-50%);
		border: 0;
		border-radius: 0.35rem;
		background: transparent;
		color: #aab9ee;
		cursor: pointer;
		font: inherit;
		font-size: 0.75rem;
		font-weight: 650;
	}

	.consent {
		display: flex;
		align-items: flex-start;
		gap: 0.65rem;
		color: #b7c0d8;
		font-size: 0.8rem;
		line-height: 1.5;
	}

	.consent input {
		flex: 0 0 auto;
		width: 1rem;
		height: 1rem;
		margin: 0.15rem 0 0;
		accent-color: #90a9ff;
	}

	.consent strong {
		color: #edf1ff;
	}

	.submit-button {
		display: flex;
		min-height: 3rem;
		align-items: center;
		justify-content: center;
		gap: 0.65rem;
		border: 0;
		border-radius: 0.65rem;
		background: #91a9ff;
		color: #10172b;
		cursor: pointer;
		font: inherit;
		font-size: 0.9rem;
		font-weight: 750;
		transition:
			background-color 120ms ease,
			transform 120ms ease;
	}

	.submit-button:hover:not(:disabled) {
		transform: translateY(-1px);
		background: #a5b8ff;
	}

	.submit-button:disabled {
		cursor: wait;
		opacity: 0.72;
	}

	.form-message,
	.field-error {
		margin: 0;
		color: #ff9aa5;
		font-size: 0.8rem;
		line-height: 1.45;
	}

	.form-message {
		padding: 0.75rem 0.85rem;
		border: 1px solid rgb(255 130 145 / 32%);
		border-radius: 0.55rem;
		background: rgb(126 35 54 / 16%);
	}

	.card-footer {
		margin-top: 1.4rem;
		padding-top: 1rem;
		border-top: 1px solid rgb(164 179 226 / 13%);
		color: #8490ad;
		font-size: 0.73rem;
		line-height: 1.5;
		text-align: center;
	}

	.card-footer p {
		margin: 0;
	}

	:global(:focus-visible) {
		outline: 2px solid #c1cdff;
		outline-offset: 3px;
	}

	@media (prefers-reduced-motion: reduce) {
		.submit-button {
			transition: none;
		}
	}
</style>
