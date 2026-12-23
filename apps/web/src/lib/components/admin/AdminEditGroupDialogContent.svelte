<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import Button from '#components/ui/Button.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import FormField from '#components/form/FormField.svelte';
	import { AdminUpdateGroupSchema, type AdminUpdateGroupInput } from '#schemas/admin-group.schema';
	import { withFormData } from '#utils/superforms';

	let {
		formData,
		group,
		onClose
	}: {
		formData: SuperValidated<AdminUpdateGroupInput>;
		group: { id: string; name: string; description: string };
		onClose: () => void;
	} = $props();

	const editGroupForm = superForm(
		untrack(() =>
			withFormData(formData, `admin-group-update-${group.id}`, {
				groupId: group.id,
				name: group.name,
				description: group.description
			})
		),
		{
			validators: valibotClient(AdminUpdateGroupSchema),
			validationMethod: 'onblur',
			onResult: ({ result }) => {
				if (result.type === 'success') onClose();
			}
		}
	);
	const { form, enhance, submitting } = editGroupForm;
</script>

<form method="POST" action="?/updateGroup" use:enhance>
	<HiddenInput name="groupId" value={$form.groupId} />
	<FormField form={editGroupForm} name="name" label="Group name" autocomplete="off" maxlength={64} />
	<FormField form={editGroupForm} name="description" label="Description" maxlength={500} />
	<Button type="submit" loading={$submitting}>Save group</Button>
</form>

<style>
	form {
		display: grid;
		gap: 0.9rem;
	}
</style>
