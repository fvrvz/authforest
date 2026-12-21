<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import Button from '#components/ui/Button.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import FormField from '#components/form/FormField.svelte';
	import { AdminUpdateRoleSchema, type AdminUpdateRoleInput } from '#schemas/admin-user.schema';
	import { withFormData } from '#utils/superforms';

	let {
		formData,
		role,
		onClose
	}: {
		formData: SuperValidated<AdminUpdateRoleInput>;
		role: { id: string; name: string; description: string | null };
		onClose: () => void;
	} = $props();

	const editRoleForm = superForm(
		untrack(() =>
			withFormData(formData, `admin-role-update-${role.id}`, {
				roleId: role.id,
				name: role.name,
				description: role.description ?? ''
			})
		),
		{
			validators: valibotClient(AdminUpdateRoleSchema),
			validationMethod: 'onblur',
			onResult: ({ result }) => {
				if (result.type === 'success') onClose();
			}
		}
	);
	const { form, enhance, submitting } = editRoleForm;
</script>

<form method="POST" action="?/updateRole" use:enhance>
	<HiddenInput name="roleId" value={$form.roleId} />
	<FormField form={editRoleForm} name="name" label="Role name" autocomplete="off" maxlength={64} />
	<FormField form={editRoleForm} name="description" label="Description" maxlength={500} />
	<Button type="submit" loading={$submitting}>Save role</Button>
</form>

<style>
	form {
		display: grid;
		gap: 0.9rem;
	}
</style>
