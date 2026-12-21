<script lang="ts">
	import { onMount } from 'svelte';
	import { Menu, X } from 'lucide-svelte';
	import BrandLockup from '#components/BrandLockup';
	import ThemeToggle from '#components/ThemeToggle';
	import Button from '#components/ui/Button.svelte';

	let menuOpen = $state(false);
	let menuButton: HTMLButtonElement | undefined = $state();

	onMount(() => {
		const desktopQuery = window.matchMedia('(min-width: 48.001rem)');
		const closeMenuAtDesktop = (event: MediaQueryListEvent) => {
			if (event.matches) menuOpen = false;
		};

		desktopQuery.addEventListener('change', closeMenuAtDesktop);
		return () => desktopQuery.removeEventListener('change', closeMenuAtDesktop);
	});

	function handleEscape(event: KeyboardEvent) {
		if (event.key === 'Escape' && menuOpen) {
			menuOpen = false;
			menuButton?.focus();
		}
	}
</script>

<svelte:window onkeydown={handleEscape} />

<header class="site-header">
	<div class="site-header-inner">
		<BrandLockup />
		<Button
			bind:element={menuButton}
			variant="ghost"
			class="menu-toggle"
			aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
			aria-expanded={menuOpen}
			aria-controls="site-navigation"
			onclick={() => (menuOpen = !menuOpen)}
		>
			{#if menuOpen}
				<X size={21} aria-hidden="true" />
			{:else}
				<Menu size={21} aria-hidden="true" />
			{/if}
		</Button>
		<nav id="site-navigation" aria-label="Main navigation" class:open={menuOpen}>
			<a href="/#principles" onclick={() => (menuOpen = false)}>Our approach</a>
			<a href="/#how-it-works" onclick={() => (menuOpen = false)}>Getting started</a>
			<a href="/docs" onclick={() => (menuOpen = false)}>Documentation</a>
			<a href="/admin" onclick={() => (menuOpen = false)}>Admin</a>
			<ThemeToggle />
		</nav>
	</div>
</header>

<style>
	.site-header {
		position: relative;
		z-index: 20;
		border-bottom: 1px solid var(--ns-border);
		background: color-mix(in srgb, var(--ns-surface) 90%, transparent);
	}

	.site-header-inner {
		position: relative;
		display: flex;
		max-inline-size: 76rem;
		min-block-size: 5rem;
		align-items: center;
		justify-content: space-between;
		gap: 2rem;
		margin-inline: auto;
		padding: 0.8rem clamp(1.25rem, 5vw, 3rem);
	}

	:global(.menu-toggle) {
		display: none;
		inline-size: 2.75rem;
		block-size: 2.75rem;
		align-items: center;
		justify-content: center;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-md);
		background: var(--ns-surface);
		color: var(--ns-text);
		cursor: pointer;
	}

	nav {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: clamp(0.75rem, 2vw, 1.6rem);
	}

	nav a {
		display: inline-flex;
		min-block-size: 2.75rem;
		align-items: center;
		color: var(--ns-muted);
		font-size: 0.84rem;
		font-weight: 600;
		text-decoration: none;
	}

	nav a:hover,
	nav a:focus-visible {
		color: var(--ns-primary);
	}

	@media (max-width: 48rem) {
		.site-header-inner {
			min-block-size: 4.5rem;
			gap: 0.75rem;
			padding-block: 0.65rem;
		}

		:global(.menu-toggle) {
			display: inline-flex;
		}

		nav {
			position: absolute;
			inset-block-start: calc(100% - 0.15rem);
			inset-inline: 1.25rem;
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			justify-content: stretch;
			align-items: stretch;
			gap: 0.2rem;
			padding: 0.5rem;
			border: 1px solid var(--ns-border);
			border-radius: var(--ns-radius-lg);
			background: var(--ns-surface);
			box-shadow: 0 1rem 2.5rem rgb(11 18 32 / 16%);
		}

		nav:not(.open) {
			display: none;
		}

		nav a {
			justify-content: flex-start;
			min-block-size: 2.9rem;
			padding-inline: 0.75rem;
			border-radius: var(--ns-radius-md);
			font-size: 0.92rem;
			text-align: start;
		}

		nav :global(.theme-toggle) {
			justify-self: start;
			margin-inline-start: 0.35rem;
		}
	}

	@media (prefers-reduced-motion: no-preference) and (max-width: 48rem) {
		nav.open {
			animation: menu-enter 180ms ease-out both;
		}

		@keyframes menu-enter {
			from {
				opacity: 0;
				translate: 0 -0.35rem;
			}
		}
	}
</style>
