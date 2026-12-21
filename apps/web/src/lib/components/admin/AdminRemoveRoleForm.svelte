<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import { UserRoundX } from 'lucide-svelte';
	import Button from '#components/ui/Button.svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import { AdminUserRoleSchema, type AdminUserRoleInput } from '#schemas/admin-user.schema';
	import { withFormData } from '#utils/superforms';
	import { confirmBeforeSubmit } from '#utils/confirm-submit';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import type { AdminRemoveRoleFormProps } from '#types/admin';

	let { userId, username, roleId, roleName, formData }: AdminRemoveRoleFormProps = $props();
	const { confirmations } = getUiServices();

	const removeRoleForm = superForm(
		untrack(() =>
			withFormData(formData, `admin-user-role-remove-${userId}-${roleId}`, { userId, roleId })
		),
		{
			validators: valibotClient(AdminUserRoleSchema),
			onSubmit: confirmBeforeSubmit(confirmations, () => ({
				title: `Remove ${roleName} from ${username}?`,
				message: 'This only changes access within the current organization. The final organization administrator cannot be removed.',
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
	<AdminTooltip content={`Remove ${roleName} from ${username}`}>
		<Button
			type="submit"
			variant="ghost"
			class="btn-icon"
			aria-label={`Remove ${roleName} from ${username}`}
			loading={$submitting}
		>
			<UserRoundX size={16} aria-hidden="true" />
		</Button>
	</AdminTooltip>
</form>
