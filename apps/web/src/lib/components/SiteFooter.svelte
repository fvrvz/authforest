<footer class="site-footer">
	<p>AuthForest v2 is under active development. Production readiness and consumer conformance are still being verified.</p>
	<a href="/.well-known/openid-configuration">OpenID Connect discovery</a>
</footer>

<style>
	.site-footer {
		display: flex;
		max-inline-size: 76rem;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-inline: auto;
		padding: 1.75rem clamp(1rem, 4vw, 2rem) 2.5rem;
		color: var(--ns-muted);
		font-size: 0.78rem;
		line-height: 1.5;
	}

	.site-footer p {
		max-inline-size: 45rem;
		margin: 0;
	}

	.site-footer a {
		flex: 0 0 auto;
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
