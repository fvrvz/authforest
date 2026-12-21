<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	type Props = Omit<HTMLInputAttributes, 'class' | 'value'> & {
		class?: string;
		value?: string;
	};

	let { class: className, value = $bindable(''), ...rest }: Props = $props();
</script>

<input {...rest} class={`input${className ? ` ${className}` : ''}`} bind:value />
