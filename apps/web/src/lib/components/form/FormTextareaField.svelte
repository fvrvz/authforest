<script lang="ts" generics="T extends FormValues, U extends FormPathLeaves<T, string>">
	import { Control, Description, Field, FieldErrors, Label } from 'formsnap';
	import {
		formFieldProxy,
		type FormFieldProxy,
		type FormPathLeaves
	} from 'sveltekit-superforms';
	import { untrack } from 'svelte';
	import InfoTip from '#components/ui/InfoTip.svelte';
	import Textarea from '#components/ui/Textarea.svelte';
	import type { FormValues, TextareaFieldProps } from '#types/forms';

	let { form, name, label, id, description, tooltip, ...rest }: TextareaFieldProps<T, U> = $props();
	const { value, constraints } = formFieldProxy(
		untrack(() => form),
		untrack(() => name)
	) satisfies FormFieldProxy<string>;
</script>

<div class="auth-form-field">
	<Field {form} {name}>
		<Control {id}>
			{#snippet children({ props })}
				<span class="label-with-tip">
					<Label class="auth-form-label">{label}</Label>
					{#if tooltip}
						<InfoTip content={tooltip} />
					{/if}
				</span>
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

<style>
	.label-with-tip {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}

	.label-with-tip :global(.auth-form-label) {
		margin: 0;
		line-height: 1.25;
	}
</style>
