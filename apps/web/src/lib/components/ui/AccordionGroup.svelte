<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type AccordionGroupProps = {
		children: Snippet;
	};
</script>

<script lang="ts">
	let { children }: AccordionGroupProps = $props();
</script>

<div class="ns-accordion">
	{@render children()}
</div>
