<script lang="ts" generics="T extends FormValues, U extends FormPathLeaves<T, boolean>">
	import { Control, Description, Field, FieldErrors, Label } from 'formsnap';
	import {
		formFieldProxy,
		type FormFieldProxy,
		type FormPathLeaves
	} from 'sveltekit-superforms';
	import { untrack } from 'svelte';
	import Checkbox from '#components/ui/Checkbox.svelte';
	import type { CheckboxFieldProps, FormValues } from '#types/forms';

	let { form, name, label, id, description, required = false, disabled = false }: CheckboxFieldProps<
		T,
		U
	> = $props();
	const { value } = formFieldProxy(
		untrack(() => form),
		untrack(() => name)
	) satisfies FormFieldProxy<boolean>;
</script>

<div class="auth-form-field">
	<Field {form} {name}>
		<Control {id}>
			{#snippet children({ props })}
				<div class="auth-form-checkbox-control">
					<Checkbox
						{...props}
						{name}
						{required}
						{disabled}
						bind:checked={$value}
					/>
					<Label class="auth-form-checkbox-label">{label}</Label>
				</div>
			{/snippet}
		</Control>
		{#if description}
			<Description class="auth-form-description">{description}</Description>
		{/if}
		<FieldErrors class="auth-form-errors" />
	</Field>
</div>
