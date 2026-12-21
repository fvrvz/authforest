<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import { Trash2 } from 'lucide-svelte';
	import Button from '#components/ui/Button.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import { AdminDeletePasskeySchema } from '#schemas/admin-user.schema';
	import { withFormData } from '#utils/superforms';
	import { confirmBeforeSubmit } from '#utils/confirm-submit';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { AdminDeletePasskeyFormProps } from '#types/admin';

	let { passkeyId, username, createdAt, formData }: AdminDeletePasskeyFormProps = $props();
	const { confirmations } = getUiServices();

	const deletePasskeyForm = superForm(
		untrack(() =>
			withFormData(formData, `admin-passkey-delete-${passkeyId}`, {
				passkeyId,
				confirmation: ''
			})
		),
		{
			validators: valibotClient(AdminDeletePasskeySchema),
			validationMethod: 'onsubmit',
			onSubmit: confirmBeforeSubmit(
				confirmations,
				() => ({
					title: 'Remove passkey?',
					message: `This passkey was registered on ${createdAt}. Removing the last passkey may prevent ${username} from signing in.`,
					confirmText: 'Remove passkey',
					variant: 'danger'
				}),
				(formData) => {
					formData.set('confirmation', 'REMOVE');
					deletePasskeyForm.form.update((current) => ({ ...current, confirmation: 'REMOVE' }));
				}
			)
		}
	);
	const { form, enhance, submitting } = deletePasskeyForm;
</script>

<form method="POST" action="?/deletePasskey" use:enhance>
	<HiddenInput name="passkeyId" value={$form.passkeyId} />
	<HiddenInput name="confirmation" value={$form.confirmation} />
	<AdminTooltip content={`Remove passkey registered ${createdAt}`}>
		<Button
			type="submit"
			variant="ghost"
			class="btn-icon danger-action"
			aria-label={`Remove passkey registered ${createdAt}`}
			loading={$submitting}
		>
			<Trash2 size={16} aria-hidden="true" />
		</Button>
	</AdminTooltip>
</form>

<style>
	:global(.danger-action) {
		color: var(--ns-danger);
	}
</style>
