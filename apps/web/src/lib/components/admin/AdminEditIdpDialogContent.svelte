<script lang="ts">
	import { untrack } from 'svelte';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import Button from '#components/ui/Button.svelte';
	import Checkbox from '#components/ui/Checkbox.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import InfoTip from '#components/ui/InfoTip.svelte';
	import Input from '#components/ui/Input.svelte';
	import { AdminUpdateIdpSchema, type AdminUpdateIdpInput } from '#schemas/admin-idp.schema';
	import type { AdminIdentityProviderSummary } from '#server/services/admin-identity-providers';
	import { withFormData } from '#utils/superforms';

	type Props = {
		formData: SuperValidated<AdminUpdateIdpInput>;
		provider: AdminIdentityProviderSummary;
	};

	let { formData, provider }: Props = $props();

	const updateForm = superForm(
		untrack(() =>
			withFormData(formData, `admin-idp-update-${provider.id}`, {
				providerId: provider.id,
				name: provider.name,
				issuerUrl: provider.issuerUrl,
				clientId: provider.clientId,
				clientSecret: '',
				scopes: provider.scopes,
				enabled: provider.enabled
			})
		),
		{
			validators: valibotClient(AdminUpdateIdpSchema),
			validationMethod: 'onsubmit',
			resetForm: false
		}
	);
	const { form, enhance, submitting } = updateForm;
</script>

<form method="POST" action="?/update" class="edit-idp-form" use:enhance>
	<HiddenInput name="providerId" value={$form.providerId} />
	<label class="field">
		<span>Display name</span>
		<Input name="name" bind:value={$form.name} required minlength={2} maxlength={80} />
	</label>
	<label class="field">
		<span>Client ID</span>
		<Input name="clientId" bind:value={$form.clientId} required maxlength={256} />
	</label>
	<label class="field field-wide">
		<span>Issuer URL (HTTPS)</span>
		<Input name="issuerUrl" type="url" bind:value={$form.issuerUrl} required />
	</label>
	<label class="field field-wide">
		<span class="label-row">
			<span>New client secret</span>
			<InfoTip content="Leave blank to keep the existing encrypted secret unchanged." />
		</span>
		<Input
			name="clientSecret"
			type="password"
			bind:value={$form.clientSecret}
			autocomplete="new-password"
			placeholder="Leave blank to keep current secret"
		/>
	</label>
	<label class="field field-wide">
		<span>Scopes</span>
		<Input name="scopes" bind:value={$form.scopes} required maxlength={256} />
	</label>
	<div class="form-footer field-wide">
		<label class="checkbox-field">
			<Checkbox name="enabled" bind:checked={$form.enabled} />
			<span>Enabled for sign-in</span>
		</label>
		<Button type="submit" loading={$submitting}>Save changes</Button>
	</div>
</form>

<style>
	.edit-idp-form {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		align-items: start;
		gap: 1rem 1.15rem;
	}

	.field {
		display: grid;
		min-inline-size: 0;
		gap: 0.4rem;
		font-size: 0.84rem;
		font-weight: 600;
	}

	.field :global(.input) {
		box-sizing: border-box;
		inline-size: 100%;
		min-block-size: 2.75rem;
	}

	.label-row {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}

	.field-wide {
		grid-column: 1 / -1;
	}

	.form-footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding-block-start: 0.9rem;
		border-block-start: 1px solid var(--ns-border);
	}

	.checkbox-field {
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		font-size: 0.88rem;
		cursor: pointer;
	}

	@media (max-width: 36rem) {
		.edit-idp-form {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
