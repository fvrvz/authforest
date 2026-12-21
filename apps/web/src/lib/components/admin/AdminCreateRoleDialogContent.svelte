<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import Button from '#components/ui/Button.svelte';
	import FormField from '#components/form/FormField.svelte';
	import { AdminCreateRoleSchema, type AdminCreateRoleInput } from '#schemas/admin-user.schema';

	let {
		formData,
		onClose
	}: {
		formData: SuperValidated<AdminCreateRoleInput>;
		onClose: () => void;
	} = $props();

	const createRoleForm = superForm(untrack(() => formData), {
		validators: valibotClient(AdminCreateRoleSchema),
		validationMethod: 'onblur',
		onResult: ({ result }) => {
			if (result.type === 'success') onClose();
		}
	});
	const { enhance, submitting } = createRoleForm;
</script>

<form method="POST" action="?/createRole" use:enhance>
	<FormField
		form={createRoleForm}
		name="name"
		label="Role name"
		description="Use a lowercase identifier, such as billing.viewer."
		autocomplete="off"
		maxlength={64}
	/>
	<FormField form={createRoleForm} name="description" label="Description" maxlength={500} />
	<Button type="submit" loading={$submitting}>Create role</Button>
</form>

<style>
	form {
		display: grid;
		gap: 0.9rem;
	}
</style>
