<script lang="ts">
	import { ArrowUpRight, CircleAlert } from 'lucide-svelte';
	import SiteFooter from '#components/SiteFooter';
	import SiteHeader from '#components/SiteHeader';
	import Alert from '@nostyle/svelte/components/Alert.svelte';
	import './docs.css';

	const supportedFlows = [
		'OpenID Connect discovery and signing-key metadata',
		'Authorization-code sign-in with PKCE and consent',
		'Refresh tokens, scoped profile claims, token revocation, and sign-out',
	];

	const workInProgress = [
		'Account registration, password reset, and account management',
		'Administrative screens and management APIs',
		'Migration from the existing AuthForest service',
		'Complete compatibility testing and production operations',
	];
</script>

<svelte:head>
	<title>Documentation — AuthForest</title>
	<meta
		name="description"
		content="Learn what AuthForest is, how to try the local development preview, and what is currently supported."
	/>
</svelte:head>

<div class="docs-page">
	<SiteHeader />

	<main class="docs-main" id="main-content">
		<header class="docs-heading">
			<p class="eyebrow">Documentation</p>
			<h1>Get to know AuthForest.</h1>
			<p>
				An introduction to the platform, its local development preview, and the work still ahead.
			</p>
		</header>

		<div class="preview-callout">
			<Alert variant="warning">
				<CircleAlert size={20} aria-hidden="true" />
				<p>
					<strong>Development preview.</strong>
					AuthForest is not ready for production traffic or real user accounts.
				</p>
			</Alert>
		</div>

		<div class="docs-layout">
			<nav class="docs-nav" aria-label="On this page">
				<p>On this page</p>
				<a href="#overview">Overview</a>
				<a href="#local-preview">Local preview</a>
				<a href="#current-support">Current support</a>
				<a href="#readiness">Readiness</a>
			</nav>

			<article class="docs-content">
				<section id="overview" aria-labelledby="overview-title">
					<p class="section-label">01 / Overview</p>
					<h2 id="overview-title">Identity infrastructure for software teams.</h2>
					<p>
						AuthForest is an identity provider in active development. It is being built to give
						software teams dependable sign-in while keeping their users, integrations, and future
						options under their control.
					</p>
				</section>

				<section id="local-preview" aria-labelledby="preview-title">
					<p class="section-label">02 / Local preview</p>
					<h2 id="preview-title">Try it on your own machine.</h2>
					<p>
						The current build is intended for local evaluation by contributors. Start the web app
						from the repository root with <code>vp run dev:web</code>, then use the local issuer
						<code>http://localhost:5173</code>.
					</p>
					<p>
						OIDC clients can read the development instance's configuration from the discovery
						document. Use discovery instead of copying endpoint URLs into client configuration.
					</p>
					<a
						class="discovery-link btn btn-outline"
						href="/.well-known/openid-configuration"
						aria-label="Open local OpenID Connect discovery document"
					>
						<code>/.well-known/openid-configuration</code>
						<ArrowUpRight size={17} aria-hidden="true" />
					</a>
				</section>

				<section id="current-support" aria-labelledby="support-title">
					<p class="section-label">03 / Current support</p>
					<h2 id="support-title">What is available in the local build.</h2>
					<ul>
						{#each supportedFlows as flow}
							<li>{flow}</li>
						{/each}
					</ul>
					<p>
						These flows are implemented locally, but full interoperability and release testing are
						still in progress.
					</p>
				</section>

				<section id="readiness" aria-labelledby="readiness-title">
					<p class="section-label">04 / Readiness</p>
					<h2 id="readiness-title">What is not ready yet.</h2>
					<p>
						The current build is not a replacement for the existing AuthForest service. These
						product and release requirements are still being completed:
					</p>
					<ul>
						{#each workInProgress as item}
							<li>{item}</li>
						{/each}
					</ul>
					<p>
						For contributors, the repository
						<a href="https://github.com/fvrvz/authforest">README</a>
						and migration plan track implementation progress and verification requirements.
					</p>
				</section>
			</article>
		</div>
	</main>

	<SiteFooter />
</div>
