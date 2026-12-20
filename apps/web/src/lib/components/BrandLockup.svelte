<a class="brand-lockup" href="/" aria-label="AuthForest home">
	<img class="brand-logo brand-logo-light" src="/brand/authforest.svg" alt="" />
	<img class="brand-logo brand-logo-dark" src="/brand/authforest-dark.svg" alt="" />
</a>

<style>
	.brand-lockup {
		display: inline-flex;
		inline-size: min(11rem, 45vw);
		align-items: center;
		text-decoration: none;
	}

	.brand-logo {
		display: block;
		inline-size: 100%;
		block-size: auto;
	}

	.brand-logo-dark {
		display: none;
	}

	:global(:root[data-theme='dark']) .brand-logo-light {
		display: none;
	}

	:global(:root[data-theme='dark']) .brand-logo-dark {
		display: block;
	}

	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme='light'])) .brand-logo-light {
			display: none;
		}

		:global(:root:not([data-theme='light'])) .brand-logo-dark {
			display: block;
		}
	}
</style>
