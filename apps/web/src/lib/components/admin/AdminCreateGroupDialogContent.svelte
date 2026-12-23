<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import Button from '#components/ui/Button.svelte';
	import FormField from '#components/form/FormField.svelte';
	import { AdminCreateGroupSchema, type AdminCreateGroupInput } from '#schemas/admin-group.schema';

	let {
		formData,
		onClose
	}: {
		formData: SuperValidated<AdminCreateGroupInput>;
		onClose: () => void;
	} = $props();

	const createGroupForm = superForm(untrack(() => formData), {
		validators: valibotClient(AdminCreateGroupSchema),
		validationMethod: 'onblur',
		onResult: ({ result }) => {
			if (result.type === 'success') onClose();
		}
	});
	const { enhance, submitting } = createGroupForm;
</script>

<form method="POST" action="?/createGroup" use:enhance>
	<FormField
		form={createGroupForm}
		name="name"
		label="Group name"
		description="Use a clear label, such as Billing Team or Front Desk."
		autocomplete="off"
		maxlength={64}
	/>
	<FormField form={createGroupForm} name="description" label="Description" maxlength={500} />
	<Button type="submit" loading={$submitting}>Create group</Button>
</form>

<style>
	form {
		display: grid;
		gap: 0.9rem;
	}
</style>
