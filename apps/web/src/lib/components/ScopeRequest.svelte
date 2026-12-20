<script lang="ts">
	import { Check } from 'lucide-svelte';
	import Badge from '@nostyle/svelte/components/Badge.svelte';

	let { scopes }: { scopes: readonly string[] } = $props();

	const scopeDescriptions: Record<string, string> = {
		openid: 'Verify your identity',
		profile: 'Read your profile information',
		email: 'Read your email address',
		offline_access: 'Maintain access after this sign-in',
		'profile:write': 'Update your AuthForest profile information',
	};
</script>

<section class="scope-request" aria-labelledby="scope-heading">
	<div class="scope-heading">
		<div>
			<p class="section-kicker">Requested access</p>
			<h2 id="scope-heading">Review permissions</h2>
		</div>
		<span class="scope-count">{scopes.length} {scopes.length === 1 ? 'scope' : 'scopes'}</span>
	</div>

	<ul>
		{#each scopes as scope (scope)}
			<li>
				<span class="scope-check" aria-hidden="true"><Check size={13} /></span>
				<span class="scope-description">{scopeDescriptions[scope] ?? scope}</span>
				<Badge variant="neutral">{scope}</Badge>
			</li>
		{/each}
	</ul>
</section>

<style>
	.scope-request {
		padding: 1.1rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-md);
		background: var(--ns-surface-alt);
	}

	.scope-heading {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
		margin-block-end: 0.8rem;
	}

	.section-kicker {
		margin: 0 0 0.3rem;
		color: var(--ns-primary);
		font-size: 0.7rem;
		font-weight: 750;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	h2 {
		margin: 0;
		font-size: 0.98rem;
	}

	.scope-count {
		color: var(--ns-muted);
		font-size: 0.75rem;
		white-space: nowrap;
	}

	ul {
		display: grid;
		gap: 0.65rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-inline-size: 0;
	}

	.scope-check {
		display: grid;
		inline-size: 1.25rem;
		aspect-ratio: 1;
		flex: 0 0 auto;
		place-items: center;
		border-radius: 50%;
		background: var(--ns-primary-soft);
		color: var(--ns-primary);
		font-size: 0.72rem;
		font-weight: 800;
	}

	.scope-description {
		flex: 1 1 auto;
		color: var(--ns-text);
		font-size: 0.82rem;
		line-height: 1.4;
	}

	@media (max-width: 28rem) {
		li {
			align-items: flex-start;
			flex-wrap: wrap;
		}

		.scope-description {
			min-inline-size: calc(100% - 2rem);
		}

		li :global(.badge) {
			margin-inline-start: 1.85rem;
		}
	}
</style>
