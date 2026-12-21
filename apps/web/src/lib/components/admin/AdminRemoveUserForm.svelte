<script lang="ts">
	import { untrack } from 'svelte';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import { Trash2 } from 'lucide-svelte';
	import Button from '#components/ui/Button.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import { AdminDeleteUserSchema, type AdminDeleteUserInput } from '#schemas/admin-user.schema';
	import { withFormData } from '#utils/superforms';
	import { confirmBeforeSubmit } from '#utils/confirm-submit';
	import { getUiServices } from '#lib/ui/ui-services.ts';

	let {
		userId,
		username,
		organizationName,
		roleNames,
		passkeyCount,
		formData
	}: {
		userId: string;
		username: string;
		organizationName: string;
		roleNames: string[];
		passkeyCount: number;
		formData: SuperValidated<AdminDeleteUserInput>;
	} = $props();

	const { confirmations } = getUiServices();
	const deleteUserForm = superForm(
		untrack(() =>
			withFormData(formData, `admin-user-delete-${userId}`, {
				userId,
				confirmation: ''
			})
		),
		{
			validators: valibotClient(AdminDeleteUserSchema),
			validationMethod: 'onsubmit',
			onSubmit: confirmBeforeSubmit(
				confirmations,
				() => ({
					title: `Remove ${username} from ${organizationName}?`,
					message: `This account has ${roleNames.length ? roleNames.join(', ') : 'no assigned roles'} and ${passkeyCount} registered passkey(s). Removing its membership revokes refresh tokens for this organization's applications but preserves the global account and other memberships.`,
					confirmText: 'Remove from organization',
					variant: 'danger'
				}),
				(formData) => {
					formData.set('confirmation', username);
					deleteUserForm.form.update((current) => ({ ...current, confirmation: username }));
				}
			)
		}
	);
	const { form, enhance, submitting } = deleteUserForm;
</script>

<form method="POST" action="?/delete" use:enhance>
	<HiddenInput name="userId" value={$form.userId} />
	<HiddenInput name="confirmation" value={$form.confirmation} />
	<AdminTooltip content={`Remove ${username} from ${organizationName}`}>
		<Button
			type="submit"
			variant="ghost"
			class="btn-icon danger-action"
			aria-label={`Remove ${username} from ${organizationName}`}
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
