<script lang="ts">
	import { ArrowLeft } from 'lucide-svelte';
	import { page } from '$app/state';
	import SiteFooter from '#components/SiteFooter';
	import SiteHeader from '#components/SiteHeader';

	let isNotFound = $derived(page.status === 404);
	let title = $derived(isNotFound ? 'That page could not be found.' : 'We could not load this page.');
</script>

<svelte:head>
	<title>{title} — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="error-shell">
	<SiteHeader />
	<main class="error-page" aria-labelledby="error-title">
		<p class="error-code">{page.status}</p>
		<h1 id="error-title">{title}</h1>
		<p>
			{isNotFound
				? 'The link may have changed, or the address may be incorrect.'
				: 'Please try again. If the problem continues, contact the team with the reference below.'}
		</p>
		{#if !isNotFound && page.error?.requestId}
			<p class="error-reference">Reference: <code>{page.error.requestId}</code></p>
		{/if}
		<a class="error-home btn btn-ghost" href="/">
			<ArrowLeft size={16} aria-hidden="true" />
			Return to AuthForest
		</a>
	</main>
	<SiteFooter />
</div>

<style>
	.error-shell {
		display: flex;
		min-block-size: 100dvh;
		flex-direction: column;
	}

	.error-page {
		display: flex;
		width: min(100% - 2.5rem, 42rem);
		flex: 1;
		flex-direction: column;
		align-items: flex-start;
		justify-content: center;
		margin-inline: auto;
		padding-block: 4rem;
	}

	.error-code {
		margin: 0 0 0.75rem;
		color: var(--ns-primary);
		font-size: 0.78rem;
		font-weight: 700;
		letter-spacing: 0.1em;
	}

	h1 {
		max-inline-size: 15ch;
		margin: 0;
		font-size: clamp(2.2rem, 6vw, 3.8rem);
		letter-spacing: -0.06em;
		line-height: 1.08;
		text-wrap: balance;
	}

	.error-page > p:not(.error-code) {
		max-inline-size: 36rem;
		color: var(--ns-muted);
		line-height: 1.65;
		text-wrap: pretty;
	}

	.error-reference code {
		font-family: var(--ns-font-mono);
	}

	.error-home {
		display: inline-flex;
		min-block-size: 2.75rem;
		align-items: center;
		gap: 0.55rem;
		margin-block-start: 0.5rem;
		padding: 0;
		border: 0;
		border-radius: 0;
		color: var(--ns-primary);
		font-weight: 700;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.2em;
	}
</style>
