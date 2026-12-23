<script lang="ts">
	import { LogOut, Menu } from 'lucide-svelte';
	import type { Snippet } from 'svelte';
	import BrandLockup from '#components/BrandLockup';
	import AdminNavLinks from '#components/AdminNavLinks';
	import AdminOrganizationSwitcher from '#components/admin/AdminOrganizationSwitcher.svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import Button from '#components/ui/Button.svelte';
	import ThemeToggle from '#components/ThemeToggle';
	import { getUiServices } from '#lib/ui/ui-services.ts';

	let {
		organizationName,
		organizationSlug,
		children
	}: {
		organizationName: string;
		organizationSlug: string;
		children: Snippet;
	} = $props();

	const { drawers, drawerRequests } = getUiServices();
	let drawerOpen = $derived($drawerRequests.length > 0);

	function openDrawer() {
		drawers.open({
			title: 'Administration',
			description: organizationName,
			side: 'left'
		});
	}
</script>

<div class="admin-shell">
	<header class="admin-header">
		<div class="header-inner">
			<BrandLockup />
			<div class="organization-context">
				<span class="context-label">IDP organization</span>
				<strong>{organizationName}</strong>
			</div>
			<div class="mobile-organization-switcher">
				<AdminOrganizationSwitcher
					{organizationName}
					{organizationSlug}
					compact
				/>
			</div>
			<div class="header-actions">
				<Button
					class="mobile-menu"
					variant="secondary"
					aria-label="Open administration menu"
					aria-haspopup="dialog"
					aria-expanded={drawerOpen}
					onclick={openDrawer}
				>
					<Menu size={18} aria-hidden="true" />
					<span>Menu</span>
				</Button>
				<ThemeToggle />
				<form method="POST" action="/admin/logout">
					<AdminTooltip content="End your AuthForest session" position="bottom">
						<Button variant="ghost" class="btn-icon sign-out" aria-label="Sign out" type="submit">
							<LogOut size={18} aria-hidden="true" />
						</Button>
					</AdminTooltip>
				</form>
			</div>
		</div>
	</header>

	<div class="admin-workspace">
		<aside class="admin-sidebar">
			<AdminOrganizationSwitcher {organizationName} {organizationSlug} />
			<p class="sidebar-label">Workspace</p>
			<AdminNavLinks orientation="vertical" />
		</aside>
		<div class="admin-content">
			{@render children()}
		</div>
	</div>
</div>

<style>
	.admin-shell {
		min-block-size: 100dvh;
		color: var(--ns-text);
	}

	.admin-header {
		position: relative;
		z-index: 20;
		border-block-end: 1px solid var(--ns-border);
		background: var(--ns-bg);
	}

	.header-inner {
		display: flex;
		width: min(100% - 2rem, 76rem);
		min-block-size: 5rem;
		align-items: center;
		gap: clamp(1rem, 3vw, 2.5rem);
		margin-inline: auto;
	}

	.organization-context {
		display: grid;
		min-inline-size: 0;
		gap: 0.1rem;
		padding-inline-start: clamp(1rem, 3vw, 2rem);
		border-inline-start: 1px solid var(--ns-border);
	}

	.mobile-organization-switcher {
		display: none;
		min-inline-size: 0;
		margin-inline-start: auto;
	}

	.organization-context strong {
		overflow-wrap: anywhere;
		font-size: 0.88rem;
		font-weight: 650;
	}

	.context-label,
	.sidebar-label {
		color: var(--ns-muted);
		font-size: 0.68rem;
		font-weight: 700;
		letter-spacing: 0.09em;
		text-transform: uppercase;
	}

	.header-actions {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-inline-start: auto;
	}

	.header-actions form {
		margin: 0;
	}

	:global(.sign-out) {
		inline-size: 2.75rem;
		block-size: 2.75rem;
	}

	:global(.mobile-menu) {
		display: none;
		align-items: center;
		gap: 0.5rem;
	}

	.admin-workspace {
		display: grid;
		width: min(100% - 2rem, 76rem);
		grid-template-columns: minmax(11rem, 14rem) minmax(0, 1fr);
		gap: clamp(1.5rem, 4vw, 3.5rem);
		margin-inline: auto;
		padding-block: clamp(2rem, 4vw, 3rem) 5rem;
	}

	.admin-sidebar {
		display: grid;
		gap: 0.65rem;
		position: sticky;
		inset-block-start: 1.5rem;
		align-self: start;
		padding-inline-end: 1rem;
	}

	.sidebar-label {
		margin: 0.4rem 0 0.15rem 0.75rem;
	}

	.admin-content {
		min-inline-size: 0;
	}

	:global(.admin-shell .alert) {
		--_alert-accent: var(--ns-primary);
		--_alert-icon: var(--ns-primary);
		padding: 1rem 1.1rem;
		border: 0;
		border-inline-start: 3px solid var(--_alert-accent);
		border-radius: 0;
		background: color-mix(in srgb, var(--_alert-accent) 8%, transparent);
		color: var(--ns-text);
		font-size: 0.9rem;
	}

	:global(.admin-shell .alert[data-variant='warning']) {
		--_alert-accent: #b7791f;
		--_alert-icon: #9a5c08;
	}

	:global(.admin-shell .alert[data-variant='success']) {
		--_alert-accent: var(--ns-success, #2f855a);
		--_alert-icon: var(--ns-success, #2f855a);
	}

	:global(.admin-shell .alert[data-variant='danger']) {
		--_alert-accent: var(--ns-danger);
		--_alert-icon: var(--ns-danger);
	}

	:global(.admin-shell .alert .ns-alert-body),
	:global(.admin-shell .alert .ns-alert-body > div:last-child) {
		display: flex;
		align-items: flex-start;
		gap: 0.85rem;
	}

	:global(.admin-shell .alert .ns-alert-body > div:last-child) {
		flex: 1;
	}

	:global(.admin-shell .alert svg) {
		flex: 0 0 auto;
		margin-block-start: 0.12rem;
		color: var(--_alert-icon);
	}

	:global(.admin-shell .alert p) {
		margin: 0;
		font-size: 0.9rem;
		line-height: 1.55;
	}

	:global(.admin-shell .alert strong) {
		margin-inline-end: 0.25rem;
	}

	:global(:root[data-theme='dark'] .admin-shell .alert[data-variant='warning']) {
		--_alert-icon: #f0bf72;
	}

	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme='light']) .admin-shell .alert[data-variant='warning']) {
			--_alert-icon: #f0bf72;
		}
	}

	@media (max-width: 48rem) {
		.header-inner {
			min-block-size: 4.5rem;
		}

		.organization-context {
			display: none;
		}

		.mobile-organization-switcher {
			display: block;
		}

		:global(.mobile-menu) {
			display: inline-flex;
		}

		.admin-workspace {
			display: block;
			padding-block-start: 2rem;
		}

		.admin-sidebar {
			display: none;
		}
	}

	@media (max-width: 36rem) {
		.header-inner {
			width: min(100% - 1.5rem, 76rem);
			gap: 0.5rem;
		}

		.header-actions {
			gap: 0.2rem;
		}

		.admin-workspace {
			width: min(100% - 1.5rem, 76rem);
		}
	}
</style>
