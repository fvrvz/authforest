<script lang="ts" module>
	export type CopyButtonProps = {
		value: string;
		label?: string;
		successMessage?: string;
	};
</script>

<script lang="ts">
	import { Check, Copy } from 'lucide-svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import Button from '#components/ui/Button.svelte';
	import { getUiServices } from '#lib/ui/ui-services.ts';

	let { value, label = 'Copy to clipboard', successMessage }: CopyButtonProps = $props();
	const { toasts } = getUiServices();
	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function handleCopy(event: MouseEvent) {
		event.preventDefault();
		event.stopPropagation();
		try {
			await navigator.clipboard.writeText(value);
			copied = true;
			clearTimeout(timer);
			timer = setTimeout(() => (copied = false), 1500);
			toasts.push({
				title: 'Copied',
				description: successMessage ?? `Copied ${value}.`,
				variant: 'success',
				durationMs: 2500
			});
		} catch {
			toasts.push({
				title: 'Copy failed',
				description: 'Select and copy the value manually.',
				variant: 'danger',
				durationMs: 4000
			});
		}
	}
</script>

<AdminTooltip content={copied ? 'Copied!' : label}>
	<Button
		type="button"
		variant="ghost"
		size="sm"
		class="btn-icon"
		aria-label={label}
		onclick={handleCopy}
	>
		{#if copied}
			<Check size={15} aria-hidden="true" />
		{:else}
			<Copy size={15} aria-hidden="true" />
		{/if}
	</Button>
</AdminTooltip>
