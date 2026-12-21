<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import { Trash2 } from 'lucide-svelte';
	import Button from '#components/ui/Button.svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import { AdminDeleteRoleSchema } from '#schemas/admin-user.schema';
	import { withFormData } from '#utils/superforms';
	import { confirmBeforeSubmit } from '#utils/confirm-submit';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { AdminDeleteRoleFormProps } from '#types/admin';

	let { roleId, roleName, assignedUsers, formData }: AdminDeleteRoleFormProps = $props();
	const { confirmations } = getUiServices();

	const deleteRoleForm = superForm(
		untrack(() =>
			withFormData(formData, `admin-role-delete-${roleId}`, { roleId, confirmation: '' })
		),
		{
			validators: valibotClient(AdminDeleteRoleSchema),
			validationMethod: 'onsubmit',
			onSubmit: confirmBeforeSubmit(
				confirmations,
				() => ({
					title: `Delete ${roleName}?`,
					message: `This role has ${assignedUsers} ${assignedUsers === 1 ? 'assignment' : 'assignments'}. Remove all assignments before deletion; this action cannot be undone.`,
					confirmText: 'Delete role',
					variant: 'danger'
				}),
				(formData) => {
					formData.set('confirmation', roleName);
					deleteRoleForm.form.update((current) => ({ ...current, confirmation: roleName }));
				}
			)
		}
	);
	const { form, enhance, submitting } = deleteRoleForm;
</script>

<form method="POST" action="?/deleteRole" use:enhance>
	<HiddenInput name="roleId" value={$form.roleId} />
	<HiddenInput name="confirmation" value={$form.confirmation} />
	<AdminTooltip content={`Delete ${roleName}`}>
		<Button
			type="submit"
			variant="ghost"
			class="btn-icon danger-action"
			aria-label={`Delete ${roleName}`}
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
