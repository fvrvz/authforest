<script lang="ts" generics="T extends FormValues, U extends FormPathLeaves<T, string>">
	import { Control, Description, Field, FieldErrors, Label } from 'formsnap';
	import {
		formFieldProxy,
		type FormFieldProxy,
		type FormPathLeaves
	} from 'sveltekit-superforms';
	import { untrack } from 'svelte';
	import Textarea from '#components/ui/Textarea.svelte';
	import type { FormValues, TextareaFieldProps } from '#types/forms';

	let { form, name, label, id, description, ...rest }: TextareaFieldProps<T, U> = $props();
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
				<Textarea
					{...props}
					{name}
					{...$constraints}
					{...rest}
					bind:value={$value}
				/>
			{/snippet}
		</Control>
		{#if description}
			<Description class="auth-form-description">{description}</Description>
		{/if}
		<FieldErrors class="auth-form-errors" />
	</Field>
</div>
