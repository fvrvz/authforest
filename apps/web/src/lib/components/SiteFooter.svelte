<footer class="site-footer">
	<p>AuthForest is in development. It is not ready for production use.</p>
	<nav aria-label="Footer navigation">
		<a href="/docs">Documentation</a>
		<a href="https://github.com/fvrvz/authforest">GitHub</a>
	</nav>
</footer>

<style>
	.site-footer {
		display: flex;
		max-inline-size: 76rem;
		align-items: center;
		justify-content: space-between;
		gap: 1.5rem;
		margin-inline: auto;
		padding: 1.75rem clamp(1.25rem, 5vw, 3rem) 2.5rem;
		color: var(--ns-muted);
		font-size: 0.8rem;
		line-height: 1.5;
	}

	.site-footer p {
		max-inline-size: 45rem;
		margin: 0;
	}

	.site-footer nav {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem;
	}

	.site-footer a {
		min-block-size: 2.75rem;
		display: inline-flex;
		align-items: center;
		color: var(--ns-primary);
		font-weight: 650;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.2em;
	}

	@media (max-width: 42rem) {
		.site-footer {
			align-items: flex-start;
			flex-direction: column;
		}
	}
</style>
