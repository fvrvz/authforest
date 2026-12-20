<script lang="ts">
	import BrandLockup from '#components/BrandLockup';
	import ThemeToggle from '#components/ThemeToggle';
</script>

<header class="site-header">
	<div class="site-header-inner">
		<BrandLockup />
		<nav aria-label="Main navigation">
			<a href="#platform">Platform</a>
			<a href="#roadmap">Product direction</a>
			<ThemeToggle />
			<a class="btn btn-outline discovery-link" href="/.well-known/openid-configuration">
				OIDC discovery
			</a>
		</nav>
	</div>
</header>

<style>
	.site-header {
		position: relative;
		z-index: 1;
		border-bottom: 1px solid var(--ns-border);
		background: color-mix(in srgb, var(--ns-surface) 90%, transparent);
	}

	.site-header-inner {
		display: flex;
		max-inline-size: 76rem;
		min-block-size: 5rem;
		align-items: center;
		justify-content: space-between;
		gap: 1.5rem;
		margin-inline: auto;
		padding: 0.8rem clamp(1rem, 4vw, 2rem);
	}

	nav {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: clamp(0.75rem, 2vw, 1.5rem);
	}

	nav a:not(.discovery-link) {
		color: var(--ns-muted);
		font-size: 0.88rem;
		font-weight: 600;
		text-decoration: none;
	}

	nav a:not(.discovery-link):hover {
		color: var(--ns-primary);
	}

	.discovery-link {
		min-block-size: 2.65rem;
		font-size: 0.84rem;
		text-decoration: none;
	}

	@media (max-width: 38rem) {
		.site-header-inner {
			align-items: flex-start;
			flex-direction: column;
			gap: 0.85rem;
			padding-block: 0.9rem;
		}

		nav {
			inline-size: 100%;
			justify-content: space-between;
			gap: 0.5rem;
		}

		nav :global(.theme-toggle) {
			order: 1;
		}

		nav a:not(.discovery-link) {
			font-size: 0.78rem;
		}
	}
</style>
