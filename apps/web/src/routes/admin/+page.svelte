<script lang="ts">
	import { goto } from '$app/navigation';
	import BrandLockup from '#components/BrandLockup';
	import Button from '#components/ui/Button.svelte';
	import Select from '@nostyle/svelte/components/Select.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let selectedOrganizationSlug = $state('');
	const organizationOptions = $derived(data.organizations.map((organization) => ({
		value: organization.slug,
		label: organization.name
	})));
	const activeOrganization = $derived(data.organizations.find(
		(organization) => organization.slug === data.activeOrganizationSlug
	));

	$effect(() => {
		const options = data.organizations.map((organization) => organization.slug);
		if (!options.includes(selectedOrganizationSlug)) {
			selectedOrganizationSlug = activeOrganization?.slug ?? options[0] ?? '';
		}
	});

	function switchOrganization() {
		if (!selectedOrganizationSlug) return;
		void goto(`/admin/${encodeURIComponent(selectedOrganizationSlug)}`);
	}
</script>

<svelte:head>
	<title>Choose organization — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="organization-picker">
	<BrandLockup />
	<header>
		<h1>Switch organization</h1>
		<p>Choose the AuthForest identity-provider organization you want to administer.</p>
		{#if activeOrganization}
			<p>Currently managing <strong>{activeOrganization.name}</strong>.</p>
		{/if}
		{#if data.isPlatformAdmin}
			<p>You have platform administrator access.</p>
		{/if}
	</header>

	<div class="organization-control">
		<Select
			label="Organization"
			options={organizationOptions}
			bind:value={selectedOrganizationSlug}
		/>
		<Button type="button" onclick={switchOrganization}>Switch organization</Button>
	</div>

	{#if data.organizations.length === 1}
		<p class="organization-note">
			This account currently has access to one organization. To switch to another, first ask an
			administrator to grant you access.
		</p>
	{/if}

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

	.organization-control {
		display: grid;
		justify-items: start;
		gap: 1rem;
		max-inline-size: 28rem;
	}

	.organization-note {
		margin-block: 1.5rem 0;
		color: var(--ns-muted);
		font-size: 0.9rem;
		line-height: 1.55;
	}

	form {
		margin-block-start: 2rem;
	}
</style>
