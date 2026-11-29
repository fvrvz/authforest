<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { authStore } from '$lib/state/auth.svelte';
	import { DarkMode } from 'flowbite-svelte';
	import { ChevronRight, Menu } from 'lucide-svelte';
	import type { ClassValue } from 'svelte/elements';
	import UserControls from '../user-controls/UserControls.svelte';

	interface Props {
		class?: ClassValue;
		onToggleSidebar?: () => void;
	}

	let { class: className, onToggleSidebar }: Props = $props();

	const labelMap: Record<string, string> = {
		dashboard: 'Dashboard',
		applications: 'Applications',
		new: 'New',
		users: 'Users',
		roles: 'Roles',
		profile: 'Profile',
		settings: 'Settings',
	};

	const breadcrumbs = $derived.by(() => {
		const pathname = page.url?.pathname ?? '';
		const base = resolve('/');
		const relative = base && pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
		const segments = relative.split('/').filter(Boolean);

		return segments.map((seg, i) => {
			const path = '/' + segments.slice(0, i + 1).join('/');
			const href = `${base}${path}`.replace('//', '/');
			const label = labelMap[seg] ?? decodeURIComponent(seg);
			const isLast = i === segments.length - 1;
			return { label, href, isLast };
		});
	});
</script>

<header
	class="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-2 dark:border-gray-700 dark:bg-gray-800 {className}"
>
	<div class="flex items-center gap-3 min-w-0">
		<button
			type="button"
			aria-label="Toggle navigation menu"
			class="min-h-11 min-w-11 flex items-center justify-center cursor-pointer rounded-lg p-1.5 text-gray-600 transition-colors hover:bg-gray-100 sm:hidden dark:text-gray-300 dark:hover:bg-gray-700 shrink-0"
			onclick={onToggleSidebar}
		>
			<Menu class="size-5" />
		</button>
		{#if breadcrumbs.length > 0}
			<span class="sm:hidden font-medium text-sm text-gray-900 dark:text-white truncate">
				{breadcrumbs[breadcrumbs.length - 1].label}
			</span>
		{/if}
		<nav class="hidden items-center gap-1 text-sm sm:flex">
			{#each breadcrumbs as crumb (crumb.href)}
				{#if crumb.isLast}
					<span class="font-medium text-gray-900 dark:text-white">{crumb.label}</span>
				{:else}
					<!-- eslint-disable svelte/no-navigation-without-resolve -- breadcrumb hrefs are pre-resolved -->
					<a
						href={crumb.href}
						class="text-gray-500 transition-colors hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
					>
						{crumb.label}
					</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
					<ChevronRight class="size-3.5 text-gray-400 dark:text-gray-500" />
				{/if}
			{/each}
		</nav>
	</div>
	<section class="flex items-center gap-3">
		<DarkMode class="rounded-full" />
		{#if authStore.accessToken}
			<UserControls />
		{/if}
	</section>
</header>
