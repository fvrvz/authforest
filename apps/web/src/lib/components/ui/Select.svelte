<script lang="ts" module>
	import type { HTMLSelectAttributes } from 'svelte/elements';
	import type { SelectOption } from '#types/forms';

	export type SelectProps = Omit<HTMLSelectAttributes, 'class' | 'value'> & {
		class?: string;
		value?: string;
		options: SelectOption[];
	};
</script>

<script lang="ts">
	let { class: className, value = $bindable(''), options, ...rest }: SelectProps = $props();
</script>

<select {...rest} class={`select${className ? ` ${className}` : ''}`} bind:value>
	{#each options as option (option.value)}
		<option value={option.value} disabled={option.disabled}>{option.label}</option>
	{/each}
</select>
