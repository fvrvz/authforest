<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type AccordionItemProps = {
		title: string;
		open?: boolean;
		children: Snippet;
	};
</script>

<script lang="ts">
	import { ChevronDown } from 'lucide-svelte';

	let { title, open = $bindable(false), children }: AccordionItemProps = $props();
</script>

<details class="ns-accordion-item" bind:open>
	<summary class="ns-accordion-trigger">
		<span>{title}</span>
		<ChevronDown class="accordion-chevron" size={16} aria-hidden="true" />
	</summary>
	<div class="ns-accordion-panel">
		{@render children()}
	</div>
</details>

<style>
	:global(.ns-accordion .ns-accordion-trigger) {
		justify-content: flex-start;
	}

	:global(.accordion-chevron) {
		flex: 0 0 auto;
		rotate: -90deg;
	}

	:global(.ns-accordion-item[open] .accordion-chevron) {
		rotate: 0deg;
	}

	@media (prefers-reduced-motion: no-preference) {
		:global(.accordion-chevron) {
			transition: rotate 0.2s ease-in-out;
		}
	}
</style>
