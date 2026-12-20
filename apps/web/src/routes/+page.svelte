<script lang="ts">
	import { ArrowRight, ArrowUpRight } from 'lucide-svelte';
	import Badge from '@nostyle/svelte/components/Badge.svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import CapabilityCard from '#components/CapabilityCard';
	import SiteFooter from '#components/SiteFooter';
	import SiteHeader from '#components/SiteHeader';
	import './home.css';

	const capabilities = [
		{
			eyebrow: 'Developer confidence',
			title: 'OIDC Integration Lab',
			description:
				'Run repeatable discovery, JWKS, PKCE, and claims checks before an identity change reaches production.',
			status: 'Planned',
			statusVariant: 'neutral' as const,
		},
		{
			eyebrow: 'Explainable auth',
			title: 'Authentication Decision Timeline',
			description:
				'Trace protocol outcomes with redacted reason codes and correlation IDs, never raw credentials or tokens.',
			status: 'Planned',
			statusVariant: 'neutral' as const,
		},
		{
			eyebrow: 'Identity portability',
			title: 'Migration Workbench',
			description:
				'Prepare dry-run imports with stable identifiers, conflict reports, checksums, and rehearsed rollback.',
			status: 'Planned',
			statusVariant: 'neutral' as const,
		},
	];
</script>

<svelte:head>
	<title>AuthForest — Identity you can verify</title>
	<meta
		name="description"
		content="OIDC identity infrastructure focused on verifiable integrations, explainable authentication, and portable identity data."
	/>
</svelte:head>

<div class="home">
	<SiteHeader />

	<main id="main-content">
		<section class="hero" aria-labelledby="hero-title">
			<div class="hero-copy">
				<Badge variant="success">OIDC-first identity infrastructure</Badge>
				<h1 id="hero-title">Identity you can <em>verify.</em></h1>
				<p>
					Build on open protocols. Understand why sign-ins succeed or fail. Keep control of your
					identity data.
				</p>
				<div class="hero-actions">
					<a class="btn btn-primary" href="/.well-known/openid-configuration">
						Explore OIDC discovery
						<ArrowRight size={16} aria-hidden="true" />
					</a>
					<a class="text-link" href="#platform">See the platform direction</a>
				</div>
				<p class="preview-note">
					AuthForest v2 is actively being built; the production cutover and full consumer
					conformance checks are not complete.
				</p>
			</div>

			<Card className="protocol-card">
				<div class="protocol-card-header">
					<span class="protocol-indicator" aria-hidden="true"></span>
					<p>Protocol endpoint</p>
					<Badge variant="success">Available locally</Badge>
				</div>
				<h2>OpenID Connect discovery</h2>
				<p class="protocol-description">
					Inspect the provider metadata served by this AuthForest instance.
				</p>
				<a class="endpoint" href="/.well-known/openid-configuration">
					<code>/.well-known/openid-configuration</code>
					<ArrowUpRight size={16} aria-hidden="true" />
				</a>
				<div class="protocol-card-footer">
					<span>OAuth 2.0</span>
					<span>OpenID Connect</span>
					<span>PKCE S256</span>
				</div>
			</Card>
		</section>

		<section class="platform-section" id="platform" aria-labelledby="platform-title">
			<div class="section-intro">
				<p class="section-kicker">Built around control</p>
				<h2 id="platform-title">An identity platform should show its work.</h2>
				<p>
					AuthForest is being shaped for teams that need protocol compatibility today and a clear
					path to inspect, validate, and move their identity infrastructure tomorrow.
				</p>
			</div>

			<Card className="foundation-card">
				<div class="foundation-copy">
					<p class="section-kicker">Current v2 foundation</p>
					<h3>Real protocol work. Honest readiness.</h3>
					<p>
						Discovery, authorization-code and PKCE flows, token exchange, refresh, UserInfo,
						revocation, and RP-initiated logout are implemented locally. Full contract testing,
						consumer validation, and production controls remain release gates.
					</p>
				</div>
				<a href="/.well-known/openid-configuration" aria-label="Inspect OpenID Connect discovery metadata">
					<ArrowUpRight size={18} aria-hidden="true" />
				</a>
			</Card>
		</section>

		<section class="roadmap-section" id="roadmap" aria-labelledby="roadmap-title">
			<div class="section-intro">
				<p class="section-kicker">Where we’re going</p>
				<h2 id="roadmap-title">More than a login widget.</h2>
				<p>
					The product differentiators are planned after the provider, security, and migration
					foundations are proven.
				</p>
			</div>
			<div class="capability-grid">
				{#each capabilities as capability (capability.title)}
					<CapabilityCard {...capability} />
				{/each}
			</div>
		</section>
	</main>

	<SiteFooter />
</div>
