<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	type Props = Omit<HTMLInputAttributes, 'checked' | 'class' | 'type'> & {
		checked?: boolean;
		class?: string;
	};

	let { checked = $bindable(false), class: className, ...rest }: Props = $props();
</script>

<input
	{...rest}
	type="checkbox"
	class={`auth-form-checkbox${className ? ` ${className}` : ''}`}
	bind:checked
/>
