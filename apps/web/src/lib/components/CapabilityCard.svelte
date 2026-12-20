<script lang="ts">
	import Badge from '@nostyle/svelte/components/Badge.svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';

	interface Props {
		eyebrow: string;
		title: string;
		description: string;
		status: string;
		statusVariant: 'success' | 'neutral' | 'primary';
	}

	let { eyebrow, title, description, status, statusVariant }: Props = $props();
</script>

<Card className="capability-card">
	<div class="capability-topline">
		<p class="capability-eyebrow">{eyebrow}</p>
		<Badge variant={statusVariant}>{status}</Badge>
	</div>
	<h3>{title}</h3>
	<p class="capability-description">{description}</p>
</Card>

<style>
	:global(.capability-card) {
		display: grid;
		align-content: start;
		gap: 1rem;
		min-block-size: 12rem;
		padding: 1.35rem;
	}

	.capability-topline {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}

	.capability-eyebrow {
		margin: 0;
		color: var(--ns-muted);
		font-size: 0.72rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	h3 {
		margin: 0;
		font-size: 1.1rem;
		letter-spacing: -0.025em;
	}

	.capability-description {
		margin: 0;
		color: var(--ns-muted);
		font-size: 0.88rem;
		line-height: 1.65;
	}
</style>
