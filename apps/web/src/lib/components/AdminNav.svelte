<script lang="ts">
	import { Menu } from 'lucide-svelte';
	import Button from '#components/ui/Button.svelte';
	import AdminNavLinks from '#components/AdminNavLinks';
	import { getUiServices } from '#lib/ui/ui-services.ts';

	let { organizationName }: { organizationName?: string } = $props();
	const { drawers, drawerRequests } = getUiServices();
	let drawerOpen = $derived($drawerRequests.length > 0);

	function openDrawer() {
		drawers.open({ title: 'Administration', side: 'left' });
	}
</script>

<div class="admin-nav">
	<div class="desktop-links">
		<AdminNavLinks {organizationName} />
	</div>
	<Button
		class="mobile-menu"
		variant="secondary"
		aria-label="Open administration menu"
		aria-haspopup="dialog"
		aria-expanded={drawerOpen}
		onclick={openDrawer}
	>
		<Menu size={18} aria-hidden="true" />
		<span>Menu</span>
	</Button>
</div>

<style>
	.admin-nav {
		margin-block: 1.5rem;
	}

	:global(.mobile-menu) {
		display: none;
		align-items: center;
		gap: 0.5rem;
	}

	@media (max-width: 40rem) {
		.desktop-links {
			display: none;
		}

		:global(.mobile-menu) {
			display: inline-flex;
		}
	}
</style>
