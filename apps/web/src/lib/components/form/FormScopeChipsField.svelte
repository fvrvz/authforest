<script lang="ts" module>
	export interface ScopeOption {
		value: string;
		description: string;
		required?: boolean;
	}

	export const SUPPORTED_SCOPES: readonly ScopeOption[] = [
		{ value: 'openid', description: 'Required core OIDC identity claim (sub).', required: true },
		{ value: 'profile', description: 'Name, username, and profile attributes.' },
		{ value: 'email', description: 'Email address and verification status.' },
		{ value: 'offline_access', description: 'Refresh tokens for long-lived sessions.' },
		{ value: 'profile:write', description: 'Update signed-in user profile via /api/v1/users/me.' }
	];
</script>

<script lang="ts" generics="T extends FormValues, U extends FormPathLeaves<T, string>">
	import { untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { Control, Description, Field, FieldErrors } from 'formsnap';
	import {
		formFieldProxy,
		type FormFieldProxy,
		type FormPathLeaves
	} from 'sveltekit-superforms';
	import { Plus, X } from 'lucide-svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import InfoTip from '#components/ui/InfoTip.svelte';
	import Input from '#components/ui/Input.svelte';
	import type { FormValues } from '#types/forms';

	type Props = {
		form: import('sveltekit-superforms').SuperForm<T>;
		name: U;
		label: string;
		id?: string;
		description?: string;
		tooltip?: string;
		options?: readonly ScopeOption[];
	};

	let {
		form,
		name,
		label,
		id,
		description,
		tooltip,
		options = SUPPORTED_SCOPES
	}: Props = $props();

	const { value } = formFieldProxy(
		untrack(() => form),
		untrack(() => name)
	) satisfies FormFieldProxy<string>;

	let query = $state('');
	let open = $state(false);
	let highlightedIndex = $state(0);

	const selectedScopes = $derived(
		$value
			.split(/\s+/)
			.map((item) => item.trim())
			.filter(Boolean)
	);
	const selectedSet = $derived(new SvelteSet(selectedScopes));

	const filteredOptions = $derived.by(() => {
		const needle = query.trim().toLowerCase();
		return options.filter(
			(opt) =>
				!selectedSet.has(opt.value) &&
				(!needle ||
					opt.value.toLowerCase().includes(needle) ||
					opt.description.toLowerCase().includes(needle))
		);
	});

	function commit(next: string[]) {
		$value = [...new Set(next)].join(' ');
		void form.validate(name, { update: 'errors' });
	}

	function addScope(scope: string) {
		const trimmed = scope.trim();
		if (!trimmed || selectedSet.has(trimmed)) return;
		commit([...selectedScopes, trimmed]);
		query = '';
		highlightedIndex = 0;
		open = false;
	}

	function removeScope(scope: string) {
		const option = options.find((item) => item.value === scope);
		if (option?.required) return;
		commit(selectedScopes.filter((item) => item !== scope));
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			open = true;
			if (filteredOptions.length > 0) {
				highlightedIndex = (highlightedIndex + 1) % filteredOptions.length;
			}
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			open = true;
			if (filteredOptions.length > 0) {
				highlightedIndex =
					(highlightedIndex - 1 + filteredOptions.length) % filteredOptions.length;
			}
		} else if (event.key === 'Enter') {
			const candidate = filteredOptions[highlightedIndex];
			if (open && candidate) {
				event.preventDefault();
				addScope(candidate.value);
			} else if (query.trim()) {
				event.preventDefault();
				addScope(query);
			}
		} else if (event.key === 'Escape') {
			open = false;
		} else if (event.key === 'Backspace' && !query && selectedScopes.length > 0) {
			const last = selectedScopes[selectedScopes.length - 1];
			if (last) removeScope(last);
		}
	}

	function handleBlur() {
		setTimeout(() => {
			open = false;
		}, 120);
	}
</script>

<div class="auth-form-field">
	<Field {form} {name}>
		<Control {id}>
			{#snippet children({ props })}
				<div class="scope-field">
					<span class="label-with-tip">
						<label class="auth-form-label" for={`${props.id}-input`}>{label}</label>
						{#if tooltip}
							<InfoTip content={tooltip} />
						{/if}
					</span>

					<div class="scope-chips" role="list" aria-label="Selected scopes">
						{#each selectedScopes as scope (scope)}
							{@const meta = options.find((item) => item.value === scope)}
							<span
								class="scope-chip"
								class:required={meta?.required}
								class:unknown={!meta}
								role="listitem"
								title={meta?.description ?? 'Unsupported scope'}
							>
								<code>{scope}</code>
								{#if !meta?.required}
									<button
										type="button"
										class="scope-remove"
										aria-label={`Remove ${scope} scope`}
										onclick={() => removeScope(scope)}
									>
										<X size={12} aria-hidden="true" />
									</button>
								{/if}
							</span>
						{/each}
					</div>

					<div class="scope-picker">
						<Input
							id={`${props.id}-input`}
							type="text"
							autocomplete="off"
							autocapitalize="none"
							spellcheck={false}
							placeholder={filteredOptions.length > 0
								? 'Add scope (e.g. profile, offline_access)…'
								: 'All supported scopes selected'}
							bind:value={query}
							aria-expanded={open}
							aria-autocomplete="list"
							aria-controls={`${props.id}-listbox`}
							aria-invalid={props['aria-invalid']}
							aria-describedby={props['aria-describedby']}
							onfocus={() => {
								open = true;
								highlightedIndex = 0;
							}}
							oninput={() => {
								open = true;
								highlightedIndex = 0;
							}}
							onkeydown={handleKeydown}
							onblur={handleBlur}
						/>

						{#if open && filteredOptions.length > 0}
							<ul
								id={`${props.id}-listbox`}
								class="scope-dropdown"
								role="listbox"
								aria-label="Available scopes"
							>
								{#each filteredOptions as opt, index (opt.value)}
									<li role="option" aria-selected={index === highlightedIndex}>
										<button
											type="button"
											class="scope-option"
											class:highlighted={index === highlightedIndex}
											onmousedown={(event) => {
												event.preventDefault();
												addScope(opt.value);
											}}
										>
											<span class="scope-option-main">
												<code>{opt.value}</code>
												<Plus size={14} aria-hidden="true" />
											</span>
											<span class="scope-option-desc">{opt.description}</span>
										</button>
									</li>
								{/each}
							</ul>
						{/if}
					</div>

					<HiddenInput {name} value={$value} />
				</div>
			{/snippet}
		</Control>
		{#if description}
			<Description class="auth-form-description">{description}</Description>
		{/if}
		<FieldErrors class="auth-form-errors" />
	</Field>
</div>

<style>
	.scope-field {
		display: grid;
		gap: 0.5rem;
	}

	.label-with-tip {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}

	.scope-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		min-block-size: 1.75rem;
		align-items: center;
	}

	.scope-chip {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.25rem 0.55rem;
		border: 1px solid color-mix(in srgb, var(--ns-primary) 28%, var(--ns-border));
		border-radius: 999px;
		background: var(--ns-primary-soft);
		color: var(--ns-primary);
		font-size: 0.8rem;
		font-weight: 600;
	}

	.scope-chip.required {
		border-color: var(--ns-border);
		background: var(--ns-surface-alt);
		color: var(--ns-text);
	}

	.scope-chip.unknown {
		border-color: color-mix(in srgb, var(--ns-danger) 45%, var(--ns-border));
		background: color-mix(in srgb, var(--ns-danger) 12%, transparent);
		color: var(--ns-danger);
	}

	.scope-chip code {
		font-size: 0.78rem;
	}

	.scope-remove {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		inline-size: 1.15rem;
		block-size: 1.15rem;
		padding: 0;
		border: 0;
		border-radius: 999px;
		background: transparent;
		color: inherit;
		cursor: pointer;
	}

	.scope-remove:hover {
		background: color-mix(in srgb, currentColor 14%, transparent);
	}

	.scope-picker {
		position: relative;
	}

	.scope-dropdown {
		position: absolute;
		inset-inline: 0;
		inset-block-start: calc(100% + 0.3rem);
		z-index: 25;
		display: grid;
		gap: 0.15rem;
		margin: 0;
		padding: 0.3rem;
		list-style: none;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-md);
		background: var(--ns-surface);
		box-shadow: 0 10px 30px rgb(0 0 0 / 16%);
	}

	.scope-option {
		display: grid;
		gap: 0.15rem;
		inline-size: 100%;
		padding: 0.5rem 0.65rem;
		border: 0;
		border-radius: var(--ns-radius-sm);
		background: transparent;
		color: var(--ns-text);
		text-align: left;
		cursor: pointer;
	}

	.scope-option:hover,
	.scope-option.highlighted {
		background: var(--ns-primary-soft);
	}

	.scope-option-main {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		color: var(--ns-primary);
		font-weight: 650;
	}

	.scope-option-desc {
		color: var(--ns-muted);
		font-size: 0.78rem;
		line-height: 1.35;
	}
</style>
