<script lang="ts">
	import { onDestroy, setContext } from 'svelte';
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import { createAuthForestTheme, themeContextKey } from '#lib/ui/theme-context.ts';
	import { createUiServices, uiServicesContextKey } from '#lib/ui/ui-services.ts';
	import DialogHost from '#components/DialogHost';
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

{@render children()}
<GlobalErrorToastBridge />
<DialogHost />
<ToastViewport />
