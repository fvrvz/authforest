<script lang="ts">
	import Button from '#components/ui/Button.svelte';

	let {
		onNavigate,
		orientation = 'horizontal',
		organizationName,
	}: {
		onNavigate?: () => void;
		orientation?: 'horizontal' | 'vertical';
		organizationName?: string;
	} = $props();
</script>

<nav class:vertical={orientation === 'vertical'} aria-label="Administration">
	{#if organizationName}
		<span class="organization-name">{organizationName}</span>
	{/if}
	<a href="/admin/overview" onclick={onNavigate}>Overview</a>
	<a href="/admin/clients" onclick={onNavigate}>Applications</a>
	<a href="/admin/users" onclick={onNavigate}>Users and roles</a>
	<a href="/admin/authentication-policy" onclick={onNavigate}>Authentication policy</a>
	<a href="/admin" onclick={onNavigate}>Switch organization</a>
	<form method="POST" action="/admin/logout" onsubmit={onNavigate}>
		<Button type="submit" variant="ghost" size="sm">Sign out</Button>
	</form>
</nav>

<style>
	nav {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1.25rem;
	}

	nav.vertical {
		align-items: stretch;
		flex-direction: column;
		gap: 1rem;
	}

	.organization-name {
		font-weight: 600;
	}

	form {
		margin: 0;
	}
</style>
