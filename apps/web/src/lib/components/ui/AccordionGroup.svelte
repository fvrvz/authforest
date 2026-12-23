<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type Props = {
		children: Snippet;
	};
</script>

<script lang="ts">
	let { children }: Props = $props();
</script>

<div class="ns-accordion">
	{@render children()}
</div>
