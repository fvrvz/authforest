<script lang="ts">
	import { onDestroy, setContext } from 'svelte';
	import { navigating } from '$app/state';
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import { createAuthForestTheme, themeContextKey } from '#lib/ui/theme-context.ts';
	import { createUiServices, uiServicesContextKey } from '#lib/ui/ui-services.ts';
	import AdminActionToastBridge from '#components/AdminActionToastBridge';
	import ConfirmHost from '#components/ConfirmHost';
	import DialogHost from '#components/DialogHost';
	import DrawerHost from '#components/DrawerHost';
	import GlobalErrorToastBridge from '#components/GlobalErrorToastBridge';
	import ToastViewport from '#components/ToastViewport';
	import type { LayoutProps } from './$types';

	const theme = createAuthForestTheme();
	const uiServices = createUiServices();
	setContext(themeContextKey, theme);
	setContext(uiServicesContextKey, uiServices);
	onDestroy(() => {
		theme.destroy();
		uiServices.destroy();
	});

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if navigating.to}
	<div class="nav-progress" aria-hidden="true"></div>
{/if}

{@render children()}
<GlobalErrorToastBridge />
<AdminActionToastBridge />
<DialogHost />
<ConfirmHost />
<DrawerHost />
<ToastViewport />

<style>
	.nav-progress {
		position: fixed;
		inset-block-start: 0;
		inset-inline-start: 0;
		z-index: 9999;
		inline-size: 100%;
		block-size: 2.5px;
		background: linear-gradient(
			90deg,
			transparent 0%,
			var(--ns-primary) 50%,
			transparent 100%
		);
		background-size: 40% 100%;
		background-repeat: no-repeat;
		animation: nav-progress-slide 1.1s ease-in-out infinite;
		pointer-events: none;
	}

	@keyframes nav-progress-slide {
		0% {
			background-position: -40% 0;
		}
		100% {
			background-position: 140% 0;
		}
	}
</style>
