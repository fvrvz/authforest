<script lang="ts">
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const metrics = $derived([
		{ label: 'Active people', value: data.overview.activeMembers },
		{ label: 'Applications', value: data.overview.applications },
		{ label: 'Roles', value: data.overview.roles }
	]);

	const managementLinks = [
		{
			href: '/admin/users',
			title: 'Users',
			description: 'Manage organization members, profiles, and enrollment.'
		},
		{
			href: '/admin/roles',
			title: 'Roles',
			description: 'Create and manage organization access roles.'
		},
		{
			href: '/admin/groups',
			title: 'Groups',
			description: 'Review group-management availability and current development status.'
		},
		{
			href: '/admin/clients',
			title: 'Applications',
			description: 'Register OAuth clients such as Clicure and configure sign-in.'
		},
		{
			href: '/admin/authentication-policy',
			title: 'Sign-in policy',
			description: 'Control the authentication methods available in this organization.'
		}
	];
</script>

<svelte:head>
	<title>Organization overview — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
<main class="overview">
	<AdminPageHeading
		eyebrow={data.organization.slug}
		title="Organization overview"
		description="Manage this AuthForest identity-provider organization. Applications such as Clicure are registered under it."
	/>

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
			{#each managementLinks as link (link.href)}
				<a href={link.href}>
					<Card className="management-card">
						<h3>{link.title}</h3>
						<p>{link.description}</p>
					</Card>
				</a>
			{/each}
		</nav>
	</section>
</main>
</AdminShell>

<style>
	.overview {
		width: 100%;
		margin: 0;
		padding-block-end: 4rem;
	}

	h2,
	h3,
	p {
		margin-block-start: 0;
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
