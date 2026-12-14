<script lang="ts">
	import { navigating } from '$app/state';
	import ConfirmDialog from '$lib/components/common/dialog/ConfirmDialog.svelte';
	import ToastProvider from '$lib/components/common/toast/ToastProvider.svelte';
	import { themeService } from '$lib/stores/theme.svelte';
	import { onMount } from 'svelte';
	import '../app.css';

	let { children } = $props();

	onMount(() => themeService.init());
</script>

<svelte:head>
	<title>AuthForest</title>
</svelte:head>

{#if navigating.to !== null}
	<div
		class="fixed top-0 left-0 right-0 z-[100] h-1 bg-gray-200/50 dark:bg-gray-800/50 overflow-hidden pointer-events-none"
		role="progressbar"
		aria-label="Page navigation progress"
	>
		<div class="h-full bg-emerald-500 animate-nav-progress"></div>
	</div>
{/if}

{@render children()}

<ToastProvider />
<ConfirmDialog />

<style>
	@keyframes nav-progress {
		0% {
			width: 0%;
			margin-left: 0%;
		}
		50% {
			width: 60%;
			margin-left: 20%;
		}
		100% {
			width: 0%;
			margin-left: 100%;
		}
	}

	.animate-nav-progress {
		animation: nav-progress 1.2s ease-in-out infinite;
	}
</style>
