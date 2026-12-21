<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		eyebrow,
		title,
		description,
		actions
	}: {
		eyebrow: string;
		title: string;
		description: string;
		actions?: Snippet;
	} = $props();
</script>

<header class="admin-page-heading">
	<div class="heading-copy">
		<p class="eyebrow">{eyebrow}</p>
		<h1>{title}</h1>
		<p class="description">{description}</p>
	</div>
	{#if actions}
		<div class="heading-actions">
			{@render actions()}
		</div>
	{/if}
</header>

<style>
	.admin-page-heading {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 1.5rem;
		margin-block-end: clamp(2rem, 5vw, 3rem);
	}

	.heading-copy {
		min-inline-size: 0;
	}

	.eyebrow {
		margin: 0 0 0.65rem;
		color: var(--ns-primary);
		font-size: 0.72rem;
		font-weight: 720;
		letter-spacing: 0.1em;
		line-height: 1.4;
		text-transform: uppercase;
	}

	h1 {
		max-inline-size: 18ch;
		margin: 0;
		font-size: clamp(2rem, 4vw, 3.25rem);
		font-weight: 640;
		letter-spacing: -0.055em;
		line-height: 1.08;
		text-wrap: balance;
	}

	.description {
		max-inline-size: 46rem;
		margin: 0.85rem 0 0;
		color: var(--ns-muted);
		line-height: 1.65;
		text-wrap: pretty;
	}

	.heading-actions {
		display: flex;
		flex: 0 0 auto;
		flex-wrap: wrap;
		gap: 0.65rem;
	}

	@media (max-width: 40rem) {
		.admin-page-heading {
			align-items: stretch;
			flex-direction: column;
			gap: 1rem;
		}

		.heading-actions {
			align-items: flex-start;
		}
	}
</style>
