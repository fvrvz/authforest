<script lang="ts" generics="T extends FormValues, U extends FormPathLeaves<T, string>">
	import { Control, Description, Field, FieldErrors, Label } from 'formsnap';
	import {
		formFieldProxy,
		type FormFieldProxy,
		type FormPathLeaves,
	} from 'sveltekit-superforms';
	import { untrack } from 'svelte';
	import Input from '#components/ui/Input.svelte';
	import type { FormValues, TextFieldProps } from '#types/forms';

	let { form, name, label, type = 'text', id, description, ...rest }: TextFieldProps<T, U> =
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
				<Input {...props} {name} {type} {...$constraints} {...rest} bind:value={$value} />
			{/snippet}
		</Control>
		{#if description}
			<Description class="auth-form-description">{description}</Description>
		{/if}
		<FieldErrors class="auth-form-errors" />
	</Field>
</div>
