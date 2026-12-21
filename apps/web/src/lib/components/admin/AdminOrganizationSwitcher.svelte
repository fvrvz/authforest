<script lang="ts">
	import { tick, type ComponentProps } from 'svelte';
	import { goto } from '$app/navigation';
	import * as v from 'valibot';
	import DropdownMenu from '@nostyle/svelte/components/DropdownMenu.svelte';

	type Props = {
		organizationName: string;
		organizationSlug: string;
		compact?: boolean;
	};

	type MenuItems = ComponentProps<typeof DropdownMenu>['items'];

	const organizationsSchema = v.object({
		organizations: v.array(
			v.object({
				name: v.string(),
				slug: v.string()
			})
		),
		canCreateOrganization: v.boolean()
	});

	let { organizationName, organizationSlug, compact = false }: Props = $props();
	let root: HTMLDivElement;
	let items = $state<MenuItems>([
		{ id: 'loading', label: 'Loading organizations...', disabled: true }
	]);
	let loaded = false;
	let loading = false;
	let keyboardFocusPending = false;
	let keyboardFocusLast = false;
	let loadError = $state('');

	function triggerButton() {
		return root?.querySelector<HTMLButtonElement>('.ns-popover-anchor > button');
	}

	function enabledMenuItems() {
		return Array.from(
			root?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []
		);
	}

	async function focusMenuItem(last = false) {
		await tick();
		const menuItems = enabledMenuItems();
		const item = last ? menuItems.at(-1) : menuItems[0];
		if (!item) return false;
		item.focus();
		keyboardFocusPending = false;
		return true;
	}

	async function loadOrganizations() {
		if (loaded || loading) return;
		loading = true;
		loadError = '';

		try {
			const response = await fetch('/api/admin/organizations', {
				headers: { accept: 'application/json' },
				cache: 'no-store'
			});
			if (!response.ok) throw new Error('Could not load organizations. Please try again.');

			const payload: unknown = await response.json();
			const parsed = v.safeParse(organizationsSchema, payload);
			if (!parsed.success) throw new Error('The organization list could not be read. Please retry.');

			const current = parsed.output.organizations.find(
				(organization) => organization.slug === organizationSlug
			);
			if (!current) throw new Error('Your current organization is no longer available. Reload the page.');

			const otherOrganizations = parsed.output.organizations.filter(
				(organization) => organization.slug !== organizationSlug
			);
			items = [
				{ id: current.slug, label: `${current.name} (current)`, disabled: true },
				...otherOrganizations.map((organization) => ({
					id: organization.slug,
					label: organization.name,
					onSelect: () => {
						void goto(`/admin/${encodeURIComponent(organization.slug)}`);
					}
				})),
				...(parsed.output.canCreateOrganization
					? [
							{
								id: 'create-organization',
								label: 'Create organization',
								onSelect: () => {
									void goto('/admin/organizations/new');
								}
							}
						]
					: [])
			];
			if (otherOrganizations.length === 0) {
				items.push({
					id: 'no-other-organizations',
					label: 'No other organizations available',
					disabled: true
				});
			}
			loaded = true;
			await tick();
			if (keyboardFocusPending) await focusMenuItem(keyboardFocusLast);
		} catch (cause) {
			loadError =
				cause instanceof Error
					? cause.message
					: 'Could not load organizations. Please try again.';
			items = [
				{
					id: 'retry-organizations',
					label: 'Retry loading organizations',
					onSelect: () => {
						void loadOrganizations();
					}
				}
			];
			await tick();
			if (keyboardFocusPending) await focusMenuItem(keyboardFocusLast);
		} finally {
			loading = false;
		}
	}

	function handleClick(event: MouseEvent) {
		if (!event.isTrusted) return;
		const target = event.target;
		if (
			!(target instanceof Element) ||
			!root?.contains(target) ||
			!target.closest('.ns-popover-anchor > button')
		)
			return;
		void loadOrganizations();
		if (keyboardFocusPending) void focusMenuItem();
	}

	function closeMenu(restoreFocus = false) {
		keyboardFocusPending = false;
		const trigger = triggerButton();
		if (trigger?.getAttribute('aria-expanded') !== 'true') return;
		trigger.click();
		if (restoreFocus) trigger.focus();
	}

	function moveFocusOutsideMenu(backward: boolean) {
		const trigger = triggerButton();
		if (!trigger) return;
		const focusable = Array.from(
			document.querySelectorAll<HTMLElement>(
				'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
			)
		).filter(
			(element) =>
				(element === trigger || !root.contains(element)) && element.getClientRects().length > 0
		);
		const triggerIndex = focusable.indexOf(trigger);
		const step = backward ? -1 : 1;
		const next = focusable[triggerIndex + step];
		closeMenu();
		next?.focus();
	}

	function handleKeydown(event: KeyboardEvent) {
		if (!(event.target instanceof Node) || !root?.contains(event.target)) return;
		const trigger = triggerButton();
		if (!trigger) return;
		const triggerIsOpen = trigger.getAttribute('aria-expanded') === 'true';
		const menuItems = enabledMenuItems();
		const activeIndex = menuItems.indexOf(event.target as HTMLButtonElement);

		if (event.target === trigger) {
			if (triggerIsOpen && event.key === 'Escape') {
				event.preventDefault();
				closeMenu(true);
				return;
			}
			if (triggerIsOpen && event.key === 'Tab') {
				event.preventDefault();
				moveFocusOutsideMenu(event.shiftKey);
				return;
			}
			if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
				event.preventDefault();
				keyboardFocusPending = true;
				keyboardFocusLast = event.key === 'ArrowUp';
				if (!triggerIsOpen) trigger.click();
				void focusMenuItem(keyboardFocusLast);
				void loadOrganizations();
				return;
			}
			if (!triggerIsOpen && (event.key === 'Enter' || event.key === ' ')) {
				keyboardFocusPending = true;
			}
			return;
		}

		if (!triggerIsOpen || activeIndex < 0) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			closeMenu(true);
			return;
		}
		if (event.key === 'Tab') {
			event.preventDefault();
			moveFocusOutsideMenu(event.shiftKey);
			return;
		}

		let nextIndex: number | undefined;
		if (event.key === 'ArrowDown') nextIndex = (activeIndex + 1) % menuItems.length;
		if (event.key === 'ArrowUp') nextIndex = (activeIndex - 1 + menuItems.length) % menuItems.length;
		if (event.key === 'Home') nextIndex = 0;
		if (event.key === 'End') nextIndex = menuItems.length - 1;
		if (nextIndex !== undefined) {
			event.preventDefault();
			menuItems[nextIndex]?.focus();
		}
	}

	function closeWhenOutside(target: EventTarget | null) {
		if (target instanceof Node && !root?.contains(target)) closeMenu();
	}
</script>

<svelte:window
	onclick={handleClick}
	onkeydown={handleKeydown}
	onpointerdown={(event) => closeWhenOutside(event.target)}
	onfocusin={(event) => closeWhenOutside(event.target)}
/>

<div
	bind:this={root}
	class:compact
	class="organization-switcher"
	role="group"
	aria-label="Organization switcher"
>
	{#if !compact}
		<span class="switcher-label">Organization</span>
	{/if}
	<DropdownMenu triggerLabel={organizationName} {items} />
	{#if loadError}
		<p class="switcher-error" role="alert">{loadError}</p>
	{/if}
</div>

<style>
	.organization-switcher {
		display: grid;
		min-inline-size: 0;
		gap: 0.3rem;
	}

	.switcher-label {
		padding-inline: 0.75rem;
		color: var(--ns-muted);
		font-size: 0.68rem;
		font-weight: 700;
		letter-spacing: 0.09em;
		text-transform: uppercase;
	}

	:global(.organization-switcher .ns-popover-anchor) {
		display: flex;
		inline-size: 100%;
	}

	:global(.organization-switcher .ns-popover-anchor > button) {
		inline-size: 100%;
		min-block-size: 2.45rem;
		min-inline-size: 0;
		padding-block: 0.5rem;
		font-size: 0.85rem;
		justify-content: space-between;
		gap: 0.5rem;
		overflow-wrap: anywhere;
		text-align: start;
	}

	:global(.organization-switcher .ns-popover-anchor > button::after) {
		content: '⌄';
		flex: 0 0 auto;
		color: var(--ns-muted);
	}

	:global(.organization-switcher .ns-floating-popover) {
		z-index: 50;
		inline-size: min(18rem, calc(100vw - 2rem));
		max-inline-size: calc(100vw - 2rem);
	}

	:global(.organization-switcher .ns-menu-item) {
		min-block-size: 2.25rem;
		padding-block: 0.45rem;
		font-size: 0.84rem;
		line-height: 1.25;
		white-space: normal;
	}

	.switcher-error {
		margin: 0;
		padding-inline: 0.75rem;
		color: var(--ns-danger, #b42318);
		font-size: 0.78rem;
		line-height: 1.4;
	}

	.organization-switcher.compact {
		max-inline-size: clamp(5rem, 24vw, 10rem);
	}

	.organization-switcher.compact :global(.ns-popover-anchor > button) {
		padding-inline: 0.65rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
