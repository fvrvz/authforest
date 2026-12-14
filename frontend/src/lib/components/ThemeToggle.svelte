<script lang="ts">
	import { themeService } from '$lib/stores/theme.svelte';
	import { Monitor, Moon, Sun } from 'lucide-svelte';
	import type { ClassValue } from 'svelte/elements';

	interface Props {
		class?: ClassValue;
		showLabel?: boolean;
		mode?: 'toggle' | 'cycle';
	}

	let {
		class: className = '',
		showLabel = false,
		mode = 'toggle',
	}: Props = $props();

	const label = $derived.by(() => {
		if (themeService.mode === 'system') {
			return `System (${themeService.isDark ? 'dark' : 'light'})`;
		}
		return themeService.mode === 'dark' ? 'Dark' : 'Light';
	});

	const ariaLabel = $derived(
		mode === 'cycle'
			? `Theme: ${label}. Click to switch.`
			: themeService.isDark
				? 'Switch to light theme'
				: 'Switch to dark theme'
	);

	function handleClick() {
		if (mode === 'cycle') {
			themeService.cycle();
		} else {
			themeService.toggle();
		}
	}
</script>

<button
	type="button"
	onclick={handleClick}
	aria-label={ariaLabel}
	title={ariaLabel}
	class="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full p-2 text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-950 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white {className}"
>
	{#if mode === 'cycle' && themeService.mode === 'system'}
		<Monitor class="size-4 shrink-0" aria-hidden="true" />
	{:else if themeService.isDark}
		<Sun class="size-4 shrink-0" aria-hidden="true" />
	{:else}
		<Moon class="size-4 shrink-0" aria-hidden="true" />
	{/if}
	{#if showLabel}
		<span class="text-sm font-medium">{label}</span>
	{/if}
</button>
