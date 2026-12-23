<script lang="ts" module>
	import type { HTMLInputAttributes } from 'svelte/elements';

	export type CheckboxProps = Omit<HTMLInputAttributes, 'checked' | 'class' | 'type'> & {
		checked?: boolean;
		class?: string;
	};
</script>

<script lang="ts">
	let { checked = $bindable(false), class: className, ...rest }: CheckboxProps = $props();
</script>

<input
	{...rest}
	type="checkbox"
	class={`auth-form-checkbox${className ? ` ${className}` : ''}`}
	bind:checked
/>
