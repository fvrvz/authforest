<script lang="ts">
	import BrandLockup from '#components/BrandLockup';
	import AdminNav from '#components/AdminNav';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const metrics = $derived([
		{ label: 'Active people', value: data.overview.activeMembers },
		{ label: 'Applications', value: data.overview.applications },
		{ label: 'Roles', value: data.overview.roles }
	]);
</script>

<svelte:head>
	<title>Organization overview — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="overview">
	<BrandLockup />
	<AdminNav organizationName={data.organization.name} />

	<header class="page-heading">
		<p class="eyebrow">{data.organization.slug}</p>
		<h1>Organization overview</h1>
		<p>A quick view of the people, applications, and access roles in this organization.</p>
	</header>

	<section class="metrics" aria-labelledby="metrics-title">
		<h2 id="metrics-title">Organization at a glance</h2>
		<div class="metric-grid">
			{#each metrics as metric (metric.label)}
				<Card className="metric-card">
					<h3>{metric.label}</h3>
					<p class="metric-value">{metric.value.toLocaleString()}</p>
				</Card>
			{/each}
		</div>
	</section>

	<section class="management" aria-labelledby="management-title">
		<h2 id="management-title">Manage your organization</h2>
		<nav class="management-links" aria-label="Organization management">
			<a href="/admin/users">
				<Card className="management-card">
					<h3>People and roles</h3>
					<p>Manage organization memberships, role assignments, and enrollment.</p>
				</Card>
			</a>
			<a href="/admin/clients">
				<Card className="management-card">
					<h3>Applications</h3>
					<p>Register OAuth clients and configure their sign-in methods.</p>
				</Card>
			</a>
		</nav>
	</section>
</main>

<style>
	.overview {
		width: min(100% - 2rem, 64rem);
		margin-inline: auto;
		padding-block: 2rem 4rem;
	}

	.page-heading {
		margin-block: 2rem 3rem;
	}

	.eyebrow {
		margin-block-end: 0.5rem;
		color: var(--ns-muted);
		font-size: 0.8rem;
	}

	h1,
	h2,
	h3,
	p {
		margin-block-start: 0;
	}

	.page-heading > p:last-child {
		color: var(--ns-muted);
		line-height: 1.55;
	}

	:global(.management-card p) {
		color: var(--ns-muted);
		line-height: 1.55;
	}

	.metrics,
	.management {
		margin-block-start: 2.5rem;
	}

	.metrics h2,
	.management h2 {
		font-size: 1.15rem;
	}

	.metric-grid,
	.management-links {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
		gap: 1rem;
	}

	:global(.metric-card) {
		display: grid;
		align-content: start;
		gap: 0.75rem;
		padding: 1.25rem;
	}

	:global(.metric-card h3),
	:global(.management-card h3) {
		margin: 0;
		font-size: 0.95rem;
	}

	.metric-value {
		margin: 0;
		font-size: 2rem;
		font-weight: 700;
		letter-spacing: -0.04em;
	}

	.management-links a {
		color: inherit;
		text-decoration: none;
	}

	.management-links a:focus-visible {
		outline: 3px solid var(--ns-primary);
		outline-offset: 3px;
	}

	:global(.management-card) {
		height: 100%;
		padding: 1.25rem;
		transition:
			border-color 150ms ease,
			transform 150ms ease;
	}

	.management-links a:hover :global(.management-card) {
		border-color: var(--ns-primary-border);
		transform: translateY(-2px);
	}

	:global(.management-card p) {
		margin-block: 0.65rem 0;
	}

	@media (prefers-reduced-motion: reduce) {
		:global(.management-card) {
			transition: none;
		}
	}
</style>
