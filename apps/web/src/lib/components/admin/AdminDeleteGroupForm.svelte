<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import { Trash2 } from 'lucide-svelte';
	import Button from '#components/ui/Button.svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import { AdminDeleteGroupSchema, type AdminDeleteGroupInput } from '#schemas/admin-group.schema';
	import { withFormData } from '#utils/superforms';
	import { confirmBeforeSubmit } from '#utils/confirm-submit';
	import { getUiServices } from '#lib/ui/ui-services.ts';

	let {
		groupId,
		groupName,
		memberCount,
		formData
	}: {
		groupId: string;
		groupName: string;
		memberCount: number;
		formData: SuperValidated<AdminDeleteGroupInput>;
	} = $props();
	const { confirmations } = getUiServices();

	const deleteGroupForm = superForm(
		untrack(() =>
			withFormData(formData, `admin-group-delete-${groupId}`, { groupId, confirmation: '' })
		),
		{
			validators: valibotClient(AdminDeleteGroupSchema),
			validationMethod: 'onsubmit',
			onSubmit: confirmBeforeSubmit(
				confirmations,
				() => ({
					title: `Delete ${groupName}?`,
					message: `This group currently has ${memberCount} ${memberCount === 1 ? 'member' : 'members'}. Deleting it removes all group memberships and cannot be undone.`,
					confirmText: 'Delete group',
					variant: 'danger'
				}),
				(submitted) => {
					submitted.set('confirmation', groupName);
					deleteGroupForm.form.update((current) => ({ ...current, confirmation: groupName }));
				}
			)
		}
	);
	const { form, enhance, submitting } = deleteGroupForm;
</script>

<form method="POST" action="?/deleteGroup" use:enhance>
	<HiddenInput name="groupId" value={$form.groupId} />
	<HiddenInput name="confirmation" value={$form.confirmation} />
	<AdminTooltip content={`Delete ${groupName}`}>
		<Button
			type="submit"
			variant="ghost"
			class="btn-icon danger-action"
			aria-label={`Delete ${groupName}`}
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
