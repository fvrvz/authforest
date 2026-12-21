<script lang="ts" generics="T extends FormValues, U extends FormPathLeaves<T, string>">
	import { Control, Description, Field, FieldErrors, Label } from 'formsnap';
	import {
		formFieldProxy,
		type FormFieldProxy,
		type FormPathLeaves
	} from 'sveltekit-superforms';
	import { untrack } from 'svelte';
	import Select from '#components/ui/Select.svelte';
	import type { FormValues, SelectFieldProps } from '#types/forms';

	let { form, name, label, options, id, description, ...rest }: SelectFieldProps<T, U> =
		$props();
	const { value, constraints } = formFieldProxy(
		untrack(() => form),
		untrack(() => name)
	) satisfies FormFieldProxy<string>;
</script>

<div class="auth-form-field">
	<Field {form} {name}>
		<Control {id}>
			{#snippet children({ props })}
				<Label class="auth-form-label">{label}</Label>
				<Select {...props} {name} {options} {...$constraints} {...rest} bind:value={$value} />
			{/snippet}
		</Control>
		{#if description}
			<Description class="auth-form-description">{description}</Description>
		{/if}
		<FieldErrors class="auth-form-errors" />
	</Field>
</div>
