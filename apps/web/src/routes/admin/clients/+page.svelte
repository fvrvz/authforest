<script lang="ts">
	import { AppWindow, ArrowRight, Plus } from 'lucide-svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import Alert from '@nostyle/svelte/components/Alert.svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Applications — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="client-management">
		<AdminPageHeading
			eyebrow="Identity clients"
			title="Applications"
			description="Manage the applications that use this organization for sign-in."
		>
			{#snippet actions()}
				<a class="register-link btn btn-primary" href="/admin/clients/new">
					<Plus size={17} aria-hidden="true" />
					Register application
				</a>
			{/snippet}
		</AdminPageHeading>

		{#if data.deleted}
			<Alert variant="success">Application deleted and its refresh tokens revoked.</Alert>
		{/if}

		{#if data.clients.length > 0}
			<ul class="application-list" aria-label="Registered applications">
				{#each data.clients as client (client.clientId)}
					<li>
						<Card className="application-card">
							<a
								class="application-link"
								href={`/admin/clients/${encodeURIComponent(client.clientId)}`}
							>
								<span class="application-icon">
									<AppWindow size={21} strokeWidth={1.7} aria-hidden="true" />
								</span>
								<span class="application-copy">
									<span class="application-name">{client.clientName}</span>
									<code>{client.clientId}</code>
									<span class="application-methods">
										{#if client.passkeyLoginEnabled}Passkeys{/if}
										{#if client.passkeyLoginEnabled && client.passwordLoginEnabled} · {/if}
										{#if client.passwordLoginEnabled}Passwords{/if}
									</span>
								</span>
								<span class="application-meta">
									<span class="client-kind">{client.clientType}</span>
									<span class="open-action">
										Open settings
										<ArrowRight size={16} aria-hidden="true" />
									</span>
								</span>
							</a>
						</Card>
					</li>
				{/each}
			</ul>
		{:else}
			<Card className="empty-state">
				<AppWindow size={24} strokeWidth={1.7} aria-hidden="true" />
				<h2>No applications yet</h2>
				<p>Register an application to connect it to AuthForest sign-in.</p>
				<a class="register-link btn btn-primary" href="/admin/clients/new">
					<Plus size={17} aria-hidden="true" />
					Register your first application
				</a>
			</Card>
		{/if}
	</main>
</AdminShell>

<style>
	.client-management {
		width: 100%;
		margin: 0;
		padding-block-end: 4rem;
	}

	.register-link {
		display: inline-flex;
		min-block-size: 2.8rem;
		align-items: center;
		justify-content: center;
		gap: 0.55rem;
		text-decoration: none;
	}

	.application-list {
		display: grid;
		gap: 0.8rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	:global(.application-card) {
		padding: 0;
		transition:
			border-color var(--ns-duration-fast) var(--ns-ease),
			translate var(--ns-duration-fast) var(--ns-ease);
	}

	.application-link {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 1rem;
		padding: 1.15rem;
		color: inherit;
		text-decoration: none;
	}

	.application-link:focus-visible {
		outline: 3px solid var(--ns-primary);
		outline-offset: 3px;
		border-radius: var(--ns-radius-lg);
	}

	.application-list li:hover :global(.application-card) {
		border-color: var(--ns-primary-border);
		translate: 0 -1px;
	}

	.application-icon {
		display: grid;
		inline-size: 2.8rem;
		block-size: 2.8rem;
		place-items: center;
		border-radius: var(--ns-radius-md);
		background: var(--ns-primary-soft);
		color: var(--ns-primary);
	}

	.application-copy {
		display: grid;
		min-inline-size: 0;
		gap: 0.25rem;
	}

	.application-name {
		font-size: 1rem;
		font-weight: 680;
		letter-spacing: -0.02em;
	}

	code {
		overflow-wrap: anywhere;
		color: var(--ns-muted);
		font-size: 0.76rem;
	}

	.application-methods {
		color: var(--ns-muted);
		font-size: 0.8rem;
	}

	.application-meta {
		display: grid;
		justify-items: end;
		gap: 0.75rem;
	}

	.client-kind {
		padding: 0.25rem 0.55rem;
		border: 1px solid var(--ns-border);
		border-radius: 999px;
		color: var(--ns-muted);
		font-size: 0.7rem;
		font-weight: 650;
		text-transform: capitalize;
	}

	.open-action {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		color: var(--ns-primary);
		font-size: 0.82rem;
		font-weight: 650;
	}

	:global(.empty-state) {
		display: grid;
		justify-items: start;
		gap: 0.7rem;
		padding: clamp(1.25rem, 4vw, 2rem);
	}

	:global(.empty-state > svg) {
		color: var(--ns-primary);
	}

	:global(.empty-state h2),
	:global(.empty-state p) {
		margin: 0;
	}

	:global(.empty-state h2) {
		font-size: 1.2rem;
		letter-spacing: -0.025em;
	}

	:global(.empty-state p) {
		color: var(--ns-muted);
		line-height: 1.6;
	}

	@media (max-width: 40rem) {
		.application-link {
			grid-template-columns: auto minmax(0, 1fr);
		}

		.application-meta {
			grid-column: 2;
			display: flex;
			align-items: center;
			justify-content: space-between;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		:global(.application-card) {
			transition: none;
		}
	}
</style>
