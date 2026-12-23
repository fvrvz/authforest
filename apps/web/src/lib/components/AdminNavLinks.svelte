<script lang="ts">
	import { page } from '$app/state';
	import {
		AppWindow,
		Globe,
		KeyRound,
		LayoutDashboard,
		RefreshCw,
		ScrollText,
		Settings,
		ShieldCheck,
		Shield,
		UserRound,
		UsersRound,
		Webhook
	} from 'lucide-svelte';
	let {
		onNavigate,
		orientation = 'horizontal',
	}: {
		onNavigate?: () => void;
		orientation?: 'horizontal' | 'vertical';
	} = $props();

	const links = [
		{ href: '/admin/overview', label: 'Overview', icon: LayoutDashboard },
		{ href: '/admin/clients', label: 'Applications', icon: AppWindow },
		{ href: '/admin/users', label: 'Users', icon: UserRound },
		{ href: '/admin/roles', label: 'Roles', icon: Shield },
		{ href: '/admin/groups', label: 'Groups', icon: UsersRound },
		{ href: '/admin/sessions', label: 'Sessions', icon: KeyRound },
		{ href: '/admin/federation', label: 'Federation', icon: Globe },
		{ href: '/admin/scim', label: 'SCIM', icon: RefreshCw },
		{ href: '/admin/webhooks', label: 'Webhooks', icon: Webhook },
		{ href: '/admin/audit-logs', label: 'Audit logs', icon: ScrollText },
		{ href: '/admin/authentication-policy', label: 'Sign-in policy', icon: ShieldCheck },
		{ href: '/admin/settings', label: 'Settings', icon: Settings }
	];

	function isCurrentPage(href: string) {
		const path = page.url.pathname;
		return href === '/admin/clients'
			? path.startsWith('/admin/clients')
			: path === href;
	}
</script>

<nav
	class:vertical={orientation === 'vertical'}
	aria-label="Administration"
	data-sveltekit-preload-data="hover"
>
	{#each links as link (link.href)}
		{@const Icon = link.icon}
		<a
			class="nav-link"
			href={link.href}
			aria-current={isCurrentPage(link.href) ? 'page' : undefined}
			onclick={onNavigate}
		>
			<Icon size={18} strokeWidth={1.8} aria-hidden="true" />
			<span>{link.label}</span>
		</a>
	{/each}
</nav>

<style>
	nav {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35rem;
	}

	nav.vertical {
		align-items: stretch;
		flex-direction: column;
		gap: 0.25rem;
	}

	.nav-link {
		display: inline-flex;
		min-block-size: 2.75rem;
		align-items: center;
		gap: 0.7rem;
		padding: 0.6rem 0.75rem;
		border: 1px solid transparent;
		border-radius: var(--ns-radius-md);
		color: var(--ns-muted);
		font-size: 0.86rem;
		font-weight: 600;
		text-decoration: none;
	}

	.nav-link:hover {
		background: var(--ns-surface-alt);
		color: var(--ns-text);
	}

	.nav-link[aria-current='page'] {
		border-color: var(--ns-primary-border);
		background: var(--ns-primary-soft);
		color: var(--ns-primary);
	}

	.nav-link:focus-visible {
		outline: 2px solid var(--ns-primary);
		outline-offset: 2px;
	}
</style>
