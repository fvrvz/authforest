<script lang="ts">
	import { untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import { ShieldMinus, ShieldPlus } from 'lucide-svelte';
	import Button from '#components/ui/Button.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import Select from '#components/ui/Select.svelte';
	import { AdminGroupRoleSchema, type AdminGroupRoleInput } from '#schemas/admin-group.schema';
	import type { AdminGroupRoleOption, AdminGroupSummary } from '#server/services/admin-groups';
	import { withFormData } from '#utils/superforms';

	let {
		group,
		roles,
		addRoleFormData,
		removeRoleFormData
	}: {
		group: AdminGroupSummary;
		roles: AdminGroupRoleOption[];
		addRoleFormData: SuperValidated<AdminGroupRoleInput>;
		removeRoleFormData: SuperValidated<AdminGroupRoleInput>;
	} = $props();

	let roleIdSet = $derived(new SvelteSet(group.roleIds));
	let assignedRoles = $derived(roles.filter((role) => roleIdSet.has(role.id)));
	let availableRoles = $derived(roles.filter((role) => !roleIdSet.has(role.id)));
	let selectOptions = $derived(
		availableRoles.map((role) => ({
			value: role.id,
			label: role.description ? `${role.name} — ${role.description}` : role.name
		}))
	);

	const addForm = superForm(
		untrack(() =>
			withFormData(addRoleFormData, `admin-group-add-role-${group.id}`, {
				groupId: group.id,
				roleId: availableRoles[0]?.id ?? ''
			})
		),
		{
			validators: valibotClient(AdminGroupRoleSchema),
			validationMethod: 'onsubmit',
			resetForm: false
		}
	);
	const { form: addValues, enhance: enhanceAdd, submitting: adding } = addForm;

	const removeForm = superForm(
		untrack(() =>
			withFormData(removeRoleFormData, `admin-group-remove-role-${group.id}`, {
				groupId: group.id,
				roleId: ''
			})
		),
		{
			validators: valibotClient(AdminGroupRoleSchema),
			validationMethod: 'onsubmit',
			resetForm: false
		}
	);
	const { enhance: enhanceRemove, submitting: removing } = removeForm;
</script>

<div class="group-roles">
	<section class="add-section" aria-labelledby={`add-role-${group.id}`}>
		<h3 id={`add-role-${group.id}`}>Map role</h3>
		{#if availableRoles.length > 0}
			<form method="POST" action="?/addRole" class="add-form" use:enhanceAdd>
				<HiddenInput name="groupId" value={$addValues.groupId} />
				<Select
					name="roleId"
					aria-label="Select organization role"
					options={selectOptions}
					bind:value={$addValues.roleId}
				/>
				<Button type="submit" loading={$adding} disabled={!$addValues.roleId}>
					<ShieldPlus size={16} aria-hidden="true" />
					Map
				</Button>
			</form>
		{:else}
			<p class="muted">All organization roles are already mapped to this group.</p>
		{/if}
	</section>

	<section class="roles-section" aria-labelledby={`roles-list-${group.id}`}>
		<h3 id={`roles-list-${group.id}`}>Mapped roles ({assignedRoles.length})</h3>
		{#if assignedRoles.length > 0}
			<ul class="role-list">
				{#each assignedRoles as role (role.id)}
					<li class="role-row">
						<div class="role-meta">
							<strong>{role.name}</strong>
							{#if role.description}
								<span>{role.description}</span>
							{/if}
						</div>
						<form method="POST" action="?/removeRole" use:enhanceRemove>
							<HiddenInput name="groupId" value={group.id} />
							<HiddenInput name="roleId" value={role.id} />
							<Button
								type="submit"
								variant="ghost"
								class="btn-icon danger-action"
								aria-label={`Unmap ${role.name} from ${group.name}`}
								loading={$removing}
							>
								<ShieldMinus size={16} aria-hidden="true" />
							</Button>
						</form>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="muted">
				No roles mapped yet. Members in this group still receive the <code>org_groups</code> claim.
			</p>
		{/if}
	</section>
</div>

<style>
	.group-roles {
		display: grid;
		gap: 1.25rem;
	}

	h3 {
		margin: 0 0 0.55rem;
		font-size: 0.92rem;
	}

	.add-form {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 0.6rem;
		align-items: center;
	}

	.role-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 0.45rem;
		max-block-size: 16rem;
		overflow-y: auto;
	}

	.role-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.55rem 0.75rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-sm);
		background: var(--ns-surface-alt);
	}

	.role-meta {
		display: grid;
		gap: 0.15rem;
		min-inline-size: 0;
	}

	.role-meta span,
	.muted {
		color: var(--ns-muted);
		font-size: 0.82rem;
	}

	.muted {
		margin: 0;
	}
</style>
