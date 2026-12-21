<script lang="ts">
	import BrandLockup from '#components/BrandLockup';
	import Button from '#components/ui/Button.svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Choose organization — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="organization-picker">
	<BrandLockup />
	<header>
		<h1>Choose an organization</h1>
		<p>Select the organization you want to administer.</p>
		{#if data.isPlatformAdmin}
			<p>You have platform administrator access.</p>
		{/if}
	</header>

	<nav aria-label="Organizations">
		<ul class="organization-list">
			{#each data.organizations as organization (organization.id)}
				<li>
					<Card>
						<a class="organization-link" href={`/admin/${encodeURIComponent(organization.slug)}`}>
							<span class="organization-name">{organization.name}</span>
							<span class="organization-slug">{organization.slug}</span>
							<span class="organization-action">Open organization</span>
						</a>
					</Card>
				</li>
			{/each}
		</ul>
	</nav>

	<form method="POST" action="/admin/logout">
		<Button type="submit" variant="ghost" size="sm">Sign out</Button>
	</form>
</main>

<style>
	.organization-picker {
		width: min(100% - 2rem, 54rem);
		margin-inline: auto;
		padding-block: 2rem 4rem;
	}

	header {
		margin-block: 2rem;
	}

	.organization-list {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: 1rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.organization-link {
		display: grid;
		align-content: start;
		gap: 0.5rem;
		min-block-size: 7rem;
		color: inherit;
		text-decoration: none;
	}

	.organization-link:focus-visible {
		outline: 3px solid currentColor;
		outline-offset: 3px;
	}

	.organization-link:hover .organization-action {
		text-decoration: underline;
	}

	.organization-name {
		font-size: 1.125rem;
		font-weight: 650;
	}

	.organization-slug {
		opacity: 0.75;
	}

	.organization-action {
		margin-block-start: 0.5rem;
		font-weight: 600;
	}

	form {
		margin-block-start: 2rem;
	}
</style>
