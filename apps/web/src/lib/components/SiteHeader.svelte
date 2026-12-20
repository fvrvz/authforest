<script lang="ts">
	import BrandLockup from '#components/BrandLockup';
	import ThemeToggle from '#components/ThemeToggle';
</script>

<header class="site-header">
	<div class="site-header-inner">
		<BrandLockup />
		<nav aria-label="Main navigation">
			<a href="/#principles">Our approach</a>
			<a href="/#how-it-works">Getting started</a>
			<a href="/docs">Documentation</a>
			<ThemeToggle />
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
		gap: 2rem;
		margin-inline: auto;
		padding: 0.8rem clamp(1.25rem, 5vw, 3rem);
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

	nav a:hover {
		color: var(--ns-primary);
	}

	@media (max-width: 48rem) {
		.site-header-inner {
			align-items: flex-start;
			flex-direction: column;
			gap: 0.5rem;
			padding-block: 0.85rem;
		}

		nav {
			flex-wrap: wrap;
			inline-size: 100%;
			justify-content: space-between;
			gap: 0.25rem 0.75rem;
		}

		nav a {
			font-size: 0.8rem;
		}
	}
</style>
