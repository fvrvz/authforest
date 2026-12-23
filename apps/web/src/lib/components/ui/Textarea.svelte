<script lang="ts" module>
	import type { HTMLTextareaAttributes } from 'svelte/elements';

	export type Props = Omit<HTMLTextareaAttributes, 'class' | 'value'> & {
		class?: string;
		value?: string;
	};
</script>

<script lang="ts">
	let { class: className, value = $bindable(''), ...rest }: Props = $props();
</script>

<textarea {...rest} class={`textarea${className ? ` ${className}` : ''}`} bind:value></textarea>
