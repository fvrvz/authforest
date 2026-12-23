<script
	lang="ts"
	generics="T extends FormValues, U extends FormPathLeaves<T, string>"
>
	import { Control, Description, Field, FieldErrors } from 'formsnap';
	import {
		formFieldProxy,
		type FormFieldProxy,
		type FormPathLeaves,
	} from 'sveltekit-superforms';
	import { untrack } from 'svelte';
	import { Plus, Trash2 } from 'lucide-svelte';
	import Button from '#components/ui/Button.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import InfoTip from '#components/ui/InfoTip.svelte';
	import Input from '#components/ui/Input.svelte';
	import type { FormValues, UriListFieldProps } from '#types/forms';

	let {
		form,
		name,
		label,
		id,
		description,
		tooltip,
		required = false,
		maxUris = 10,
	}: UriListFieldProps<T, U> = $props();
	const { value } = formFieldProxy(
		untrack(() => form),
		untrack(() => name)
	) satisfies FormFieldProxy<string>;
	let rows = $derived($value.split('\n'));

	function updateRow(index: number, uri: string) {
		const nextRows = $value.split('\n');
		nextRows[index] = uri;
		$value = nextRows.join('\n');
	}

	function addRow() {
		if (rows.length >= maxUris) return;
		$value = [...rows, ''].join('\n');
	}

	function removeRow(index: number) {
		if (rows.length <= 1) return;
		$value = rows.filter((_, rowIndex) => rowIndex !== index).join('\n');
	}

	function validateField() {
		void form.validate(name, { update: 'errors' });
	}
</script>

<div class="auth-form-field">
	<Field {form} {name}>
		<Control id={`${id}-control`}>
			{#snippet children({ props })}
				<fieldset {...props} class="uri-list-field" aria-labelledby={`${id}-label`}>
					<legend id={`${id}-label`} class="auth-form-label legend-with-tip">
						<span>{label}</span>
						{#if tooltip}
							<InfoTip content={tooltip} />
						{/if}
					</legend>
					<div class="uri-rows">
						{#each rows as row, index (`${id}-${index}`)}
							<div class="uri-row">
								<label class="visually-hidden" for={`${id}-${index}`}>
									{label} {index + 1}
								</label>
								<Input
									id={`${id}-${index}`}
									class="uri-input"
									type="url"
									value={row}
									aria-label={`${label} ${index + 1}`}
									aria-invalid={props['aria-invalid']}
									aria-describedby={props['aria-describedby']}
									required={required && index === 0}
									maxlength={2048}
									oninput={(event) => updateRow(index, event.currentTarget.value)}
									onblur={validateField}
								/>
								<Button
									variant="ghost"
									class="btn-icon"
									aria-label={`Remove ${label} ${index + 1}`}
									disabled={rows.length <= 1}
									onclick={() => removeRow(index)}
								>
									<Trash2 size={16} aria-hidden="true" />
								</Button>
							</div>
						{/each}
					</div>
					<div class="uri-actions">
						<Button
							variant="outline"
							size="sm"
							disabled={rows.length >= maxUris}
							onclick={addRow}
						>
							<Plus size={16} aria-hidden="true" />
							Add URL
						</Button>
					</div>
					<HiddenInput name={name} value={$value} />
				</fieldset>
			{/snippet}
		</Control>
		{#if description}
			<Description class="auth-form-description">{description}</Description>
		{/if}
		<FieldErrors class="auth-form-errors" />
	</Field>
</div>

<style>
	.uri-list-field {
		display: grid;
		gap: 0.45rem;
		min-inline-size: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.uri-list-field legend {
		inline-size: 100%;
		padding: 0;
	}

	.legend-with-tip {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}

	.uri-rows {
		display: grid;
		gap: 0.6rem;
	}

	.uri-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	:global(.uri-input) {
		flex: 1;
		min-inline-size: 0;
	}

	.uri-actions {
		display: flex;
		justify-content: flex-start;
	}

	.visually-hidden {
		position: absolute;
		inline-size: 1px;
		block-size: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
</style>
