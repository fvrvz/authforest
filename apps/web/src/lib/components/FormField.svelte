<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	interface Props {
		id: string;
		label: string;
		name: string;
		type?: 'text' | 'password';
		autocomplete: HTMLInputAttributes['autocomplete'];
		maxlength: number;
		value?: string;
		error?: string;
		autocapitalize?: HTMLInputAttributes['autocapitalize'];
	}

	let {
		id,
		label,
		name,
		type = 'text',
		autocomplete,
		maxlength,
		value = $bindable(''),
		error,
		autocapitalize,
	}: Props = $props();
</script>

<div class="form-field">
	<label for={id}>{label}</label>
	<input
		{id}
		{name}
		{type}
		{autocomplete}
		{maxlength}
		{autocapitalize}
		spellcheck="false"
		class="input"
		bind:value
		aria-invalid={error ? 'true' : undefined}
		aria-describedby={error ? `${id}-error` : undefined}
	/>
	{#if error}
		<p class="field-error" id="{id}-error">{error}</p>
	{/if}
</div>

<style>
	.form-field {
		display: grid;
		gap: 0.5rem;
	}

	label {
		color: var(--ns-text);
		font-size: 0.84rem;
		font-weight: 650;
	}

	input {
		inline-size: 100%;
		min-block-size: 2.9rem;
		box-sizing: border-box;
	}

	input[aria-invalid='true'] {
		border-color: var(--ns-danger);
	}

	.field-error {
		margin: 0;
		color: var(--ns-danger);
		font-size: 0.8rem;
		line-height: 1.45;
	}
</style>
