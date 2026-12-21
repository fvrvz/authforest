<script lang="ts">
	import { Moon, Sun } from 'lucide-svelte';
	import { getThemeService } from '#lib/ui/theme-context.ts';
	import Button from '#components/ui/Button.svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';

	const theme = getThemeService();
	const themeState = theme.state;
	let isDark = $derived($themeState.resolvedMode === 'dark');
</script>

<AdminTooltip content={isDark ? 'Switch to light theme' : 'Switch to dark theme'} position="bottom">
	<Button
		variant="ghost"
		class="btn-icon theme-toggle"
		aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
		onclick={() => theme.service.toggleMode()}
	>
		{#if isDark}
			<Sun size={18} aria-hidden="true" />
		{:else}
			<Moon size={18} aria-hidden="true" />
		{/if}
	</Button>
</AdminTooltip>

<style>
	:global(.theme-toggle) {
		inline-size: 2.75rem;
		block-size: 2.75rem;
		min-inline-size: 2.75rem;
		min-block-size: 2.75rem;
		flex: 0 0 auto;
	}
</style>
