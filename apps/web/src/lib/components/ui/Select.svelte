<script lang="ts">
	import type { HTMLSelectAttributes } from 'svelte/elements';
	import type { SelectOption } from '#types/forms';

	type Props = Omit<HTMLSelectAttributes, 'class' | 'value'> & {
		class?: string;
		value?: string;
		options: SelectOption[];
	};

	let { class: className, value = $bindable(''), options, ...rest }: Props = $props();
</script>

<select {...rest} class={`select${className ? ` ${className}` : ''}`} bind:value>
	{#each options as option (option.value)}
		<option value={option.value} disabled={option.disabled}>{option.label}</option>
	{/each}
</select>
