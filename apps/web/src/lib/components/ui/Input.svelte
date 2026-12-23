<script lang="ts" module>
	import type { HTMLInputAttributes } from 'svelte/elements';

	export type Props = Omit<HTMLInputAttributes, 'class' | 'value'> & {
		class?: string;
		value?: string;
	};
</script>

<script lang="ts">
	let { class: className, value = $bindable(''), ...rest }: Props = $props();
</script>

<input {...rest} class={`input${className ? ` ${className}` : ''}`} bind:value />
