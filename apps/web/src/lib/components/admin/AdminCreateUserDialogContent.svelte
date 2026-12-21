<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import Button from '#components/ui/Button.svelte';
	import FormField from '#components/form/FormField.svelte';
	import { AdminCreateUserSchema, type AdminCreateUserInput } from '#schemas/admin-user.schema';

	let {
		formData,
		onClose
	}: {
		formData: SuperValidated<AdminCreateUserInput>;
		onClose: () => void;
	} = $props();

	const createUserForm = superForm(untrack(() => formData), {
		validators: valibotClient(AdminCreateUserSchema),
		validationMethod: 'onblur',
		onResult: ({ result }) => {
			if (result.type === 'success') onClose();
		}
	});
	const { form, enhance, submitting } = createUserForm;
</script>

<form method="POST" action="?/create" use:enhance>
	<FormField form={createUserForm} name="username" label="Username" autocomplete="off" minlength={3} maxlength={64} />
	<FormField form={createUserForm} name="email" label="Email" type="email" autocomplete="off" maxlength={160} />
	<FormField form={createUserForm} name="firstName" label="First name" maxlength={80} />
	<FormField form={createUserForm} name="lastName" label="Last name" maxlength={80} />
	<p class="form-note">
		This account starts without a password. Share the one-time enrollment link privately; it expires in ten minutes.
	</p>
	<Button type="submit" loading={$submitting}>Create user</Button>
</form>

<style>
	form {
		display: grid;
		gap: 0.9rem;
	}

	.form-note {
		margin: 0;
		color: var(--ns-muted);
		font-size: 0.85rem;
		line-height: 1.5;
	}
</style>
