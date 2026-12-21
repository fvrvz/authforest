<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import Button from '#components/ui/Button.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import { AdminDeletePasskeySchema } from '#schemas/admin-user.schema';
	import { withFormData } from '#utils/superforms';
	import { confirmBeforeSubmit } from '#utils/confirm-submit';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { AdminDeletePasskeyFormProps } from '#types/admin';

	let { passkeyId, formData }: AdminDeletePasskeyFormProps = $props();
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
					message: 'Removing the last passkey may prevent this user from signing in.',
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
	<Button type="submit" variant="danger" loading={$submitting}>Remove passkey</Button>
</form>
