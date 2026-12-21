<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import Button from '#components/ui/Button.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import { AdminDeleteRoleSchema } from '#schemas/admin-user.schema';
	import { withFormData } from '#utils/superforms';
	import { confirmBeforeSubmit } from '#utils/confirm-submit';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { AdminDeleteRoleFormProps } from '#types/admin';

	let { roleId, roleName, formData }: AdminDeleteRoleFormProps = $props();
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
					title: 'Delete role?',
					message: `Deleting the ${roleName} role cannot be undone. Remove all role assignments first.`,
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
	<Button type="submit" variant="danger" loading={$submitting}>Delete role</Button>
</form>
