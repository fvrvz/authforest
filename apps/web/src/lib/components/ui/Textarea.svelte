<script lang="ts">
	import type { HTMLTextareaAttributes } from 'svelte/elements';

	type Props = Omit<HTMLTextareaAttributes, 'class' | 'value'> & {
		class?: string;
		value?: string;
	};

	let { class: className, value = $bindable(''), ...rest }: Props = $props();
</script>

<textarea {...rest} class={`textarea${className ? ` ${className}` : ''}`} bind:value></textarea>
