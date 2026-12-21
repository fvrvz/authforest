<script lang="ts">
	import Button from '#components/ui/Button.svelte';

	let {
		onNavigate,
		orientation = 'horizontal',
	}: {
		onNavigate?: () => void;
		orientation?: 'horizontal' | 'vertical';
	} = $props();
</script>

<nav class:vertical={orientation === 'vertical'} aria-label="Administration">
	<a href="/admin/clients" onclick={onNavigate}>Applications</a>
	<a href="/admin/users" onclick={onNavigate}>Users and roles</a>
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

	form {
		margin: 0;
	}
</style>
