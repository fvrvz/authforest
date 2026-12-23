<script lang="ts">
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import CopyButton from '#components/ui/CopyButton.svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const metrics = $derived([
		{ label: 'Active people', value: data.overview.activeMembers },
		{ label: 'Applications', value: data.overview.applications },
		{ label: 'Roles', value: data.overview.roles },
		{ label: 'Groups', value: data.overview.groups },
		{ label: 'Active sessions', value: data.overview.activeSessions }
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
			description: 'Organize members into named groups within this organization.'
		},
		{
			href: '/admin/clients',
			title: 'Applications',
			description: 'Register OAuth clients such as Clicure and configure sign-in.'
		},
		{
			href: '/admin/sessions',
			title: 'Sessions',
			description: 'Inspect and revoke active refresh-token sessions.'
		},
		{
			href: '/admin/audit-logs',
			title: 'Audit logs',
			description: 'Review recent administrative actions recorded for this organization.'
		},
		{
			href: '/admin/authentication-policy',
			title: 'Sign-in policy',
			description: 'Control the authentication methods available in this organization.'
		},
		{
			href: '/admin/settings',
			title: 'Settings',
			description: 'Rename your organization, copy tenant IDs, and manage admin MFA.'
		}
	];

	function formatTimestamp(iso: string) {
		const ms = Date.parse(iso);
		if (!Number.isFinite(ms)) return iso;
		return new Intl.DateTimeFormat(undefined, {
			dateStyle: 'medium',
			timeStyle: 'short'
		}).format(new Date(ms));
	}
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

	<div class="overview-lower">
		<section class="recent-activity" aria-labelledby="activity-title">
			<div class="section-header">
				<h2 id="activity-title">Recent activity</h2>
				<a class="section-link" href="/admin/audit-logs">View all</a>
			</div>
			<Card className="detail-card">
				{#if data.recentEvents.length > 0}
					<ul class="activity-list">
						{#each data.recentEvents as event (event.id)}
							<li class="activity-row">
								<div>
									<code class="action-chip">{event.action}</code>
									<span class="activity-actor">{event.actorUsername ?? 'System'}</span>
								</div>
								<span class="activity-time">{formatTimestamp(event.createdAt)}</span>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="muted">No administrative activity recorded yet.</p>
				{/if}
			</Card>
		</section>

		<section class="oidc-endpoints" aria-labelledby="endpoints-title">
			<h2 id="endpoints-title">OIDC endpoints</h2>
			<Card className="detail-card">
				<dl class="endpoint-list">
					{#each data.endpoints as endpoint (endpoint.label)}
						<div class="endpoint-row">
							<dt>{endpoint.label}</dt>
							<dd class="endpoint-value">
								<code>{endpoint.url}</code>
								<CopyButton value={endpoint.url} label={`Copy ${endpoint.label} URL`} />
							</dd>
						</div>
					{/each}
				</dl>
			</Card>
		</section>
	</div>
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

	:global(.management-card p),
	.muted {
		color: var(--ns-muted);
		line-height: 1.55;
		margin: 0;
	}

	.metrics,
	.management,
	.overview-lower {
		margin-block-start: 2.5rem;
	}

	.metrics h2,
	.management h2,
	.recent-activity h2,
	.oidc-endpoints h2 {
		font-size: 1.15rem;
	}

	.section-header {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
		margin-block-end: 0.75rem;
	}

	.section-header h2 {
		margin: 0;
	}

	.section-link {
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--ns-primary);
		text-decoration: none;
	}

	.section-link:hover {
		text-decoration: underline;
	}

	.metric-grid,
	.management-links {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
		gap: 1rem;
	}

	.overview-lower {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
		gap: 1.25rem;
	}

	:global(.metric-card) {
		display: grid;
		align-content: start;
		gap: 0.75rem;
		padding: 1.25rem;
	}

	:global(.detail-card) {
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

	.activity-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.65rem;
	}

	.activity-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding-block-end: 0.55rem;
		border-block-end: 1px solid var(--ns-border);
	}

	.activity-row:last-child {
		border-block-end: 0;
		padding-block-end: 0;
	}

	.action-chip {
		font-size: 0.76rem;
		padding: 0.12rem 0.4rem;
		border-radius: var(--ns-radius-sm);
		border: 1px solid var(--ns-border);
		background: var(--ns-surface-alt);
	}

	.activity-actor,
	.activity-time {
		color: var(--ns-muted);
		font-size: 0.8rem;
		margin-inline-start: 0.45rem;
	}

	.endpoint-list {
		margin: 0;
		display: grid;
		gap: 0.6rem;
	}

	.endpoint-row {
		display: grid;
		gap: 0.15rem;
	}

	.endpoint-row dt {
		font-size: 0.76rem;
		font-weight: 700;
		color: var(--ns-muted);
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	.endpoint-row dd {
		margin: 0;
		font-size: 0.82rem;
		overflow-wrap: anywhere;
	}

	.endpoint-value {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	@media (prefers-reduced-motion: reduce) {
		:global(.management-card) {
			transition: none;
		}
	}
</style>
