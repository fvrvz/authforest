<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import Button from '#components/ui/Button.svelte';
	import { AdminUserRoleSchema, type AdminUserRoleInput } from '#schemas/admin-user.schema';
	import { withFormData } from '#utils/superforms';
	import { confirmBeforeSubmit } from '#utils/confirm-submit';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import type { AdminRemoveRoleFormProps } from '#types/admin';

	let { userId, roleId, roleName, formData }: AdminRemoveRoleFormProps = $props();
	const { confirmations } = getUiServices();

	const removeRoleForm = superForm(
		untrack(() =>
			withFormData(formData, `admin-user-role-remove-${userId}-${roleId}`, { userId, roleId })
		),
		{
			validators: valibotClient(AdminUserRoleSchema),
			onSubmit: confirmBeforeSubmit(confirmations, () => ({
				title: 'Remove role?',
				message: `Remove the ${roleName} role from this user?`,
				confirmText: 'Remove role',
				variant: 'danger'
			}))
		}
	);
	const { form, enhance, submitting } = removeRoleForm;
</script>

<form method="POST" action="?/removeRole" use:enhance>
	<HiddenInput name="userId" value={$form.userId} />
	<HiddenInput name="roleId" value={$form.roleId} />
	<Button type="submit" variant="danger" size="sm" loading={$submitting}>Remove {roleName}</Button>
</form>
