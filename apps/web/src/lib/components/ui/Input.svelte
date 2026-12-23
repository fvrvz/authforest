<script lang="ts" module>
	import type { HTMLInputAttributes } from 'svelte/elements';

	export type InputProps = Omit<HTMLInputAttributes, 'class' | 'value'> & {
		class?: string;
		value?: string | number;
	};
</script>

<script lang="ts">
	let { class: className, value = $bindable(''), ...rest }: InputProps = $props();
</script>

<input {...rest} class={`input${className ? ` ${className}` : ''}`} bind:value />
