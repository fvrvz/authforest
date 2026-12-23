<script lang="ts">
	import { untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import { UserMinus, UserPlus } from 'lucide-svelte';
	import Button from '#components/ui/Button.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import Select from '#components/ui/Select.svelte';
	import { AdminGroupMemberSchema, type AdminGroupMemberInput } from '#schemas/admin-group.schema';
	import type { AdminGroupMemberOption, AdminGroupSummary } from '#server/services/admin-groups';
	import { withFormData } from '#utils/superforms';

	let {
		group,
		members,
		addMemberFormData,
		removeMemberFormData
	}: {
		group: AdminGroupSummary;
		members: AdminGroupMemberOption[];
		addMemberFormData: SuperValidated<AdminGroupMemberInput>;
		removeMemberFormData: SuperValidated<AdminGroupMemberInput>;
	} = $props();

	let memberIdSet = $derived(new SvelteSet(group.membershipIds));
	let currentMembers = $derived(members.filter((m) => memberIdSet.has(m.membershipId)));
	let availableMembers = $derived(members.filter((m) => !memberIdSet.has(m.membershipId)));
	let selectOptions = $derived(
		availableMembers.map((m) => ({
			value: m.membershipId,
			label: `${m.username} (${m.email})`
		}))
	);

	const addForm = superForm(
		untrack(() =>
			withFormData(addMemberFormData, `admin-group-add-member-${group.id}`, {
				groupId: group.id,
				membershipId: availableMembers[0]?.membershipId ?? ''
			})
		),
		{
			validators: valibotClient(AdminGroupMemberSchema),
			validationMethod: 'onsubmit',
			resetForm: false
		}
	);
	const { form: addValues, enhance: enhanceAdd, submitting: adding } = addForm;

	const removeForm = superForm(
		untrack(() =>
			withFormData(removeMemberFormData, `admin-group-remove-member-${group.id}`, {
				groupId: group.id,
				membershipId: ''
			})
		),
		{
			validators: valibotClient(AdminGroupMemberSchema),
			validationMethod: 'onsubmit',
			resetForm: false
		}
	);
	const { enhance: enhanceRemove, submitting: removing } = removeForm;

	function formatName(member: AdminGroupMemberOption) {
		const full = `${member.firstName} ${member.lastName}`.trim();
		return full ? `${full} (@${member.username})` : `@${member.username}`;
	}
</script>

<div class="group-members">
	<section class="add-section" aria-labelledby={`add-member-${group.id}`}>
		<h3 id={`add-member-${group.id}`}>Add member</h3>
		{#if availableMembers.length > 0}
			<form method="POST" action="?/addMember" class="add-form" use:enhanceAdd>
				<HiddenInput name="groupId" value={$addValues.groupId} />
				<Select
					name="membershipId"
					aria-label="Select organization member"
					options={selectOptions}
					bind:value={$addValues.membershipId}
				/>
				<Button type="submit" loading={$adding} disabled={!$addValues.membershipId}>
					<UserPlus size={16} aria-hidden="true" />
					Add
				</Button>
			</form>
		{:else}
			<p class="muted">All active organization members are already in this group.</p>
		{/if}
	</section>

	<section class="members-section" aria-labelledby={`members-list-${group.id}`}>
		<h3 id={`members-list-${group.id}`}>Current members ({currentMembers.length})</h3>
		{#if currentMembers.length > 0}
			<ul class="member-list">
				{#each currentMembers as member (member.membershipId)}
					<li class="member-row">
						<div class="member-meta">
							<strong>{formatName(member)}</strong>
							<span>{member.email}</span>
						</div>
						<form method="POST" action="?/removeMember" use:enhanceRemove>
							<HiddenInput name="groupId" value={group.id} />
							<HiddenInput name="membershipId" value={member.membershipId} />
							<Button
								type="submit"
								variant="ghost"
								class="btn-icon danger-action"
								aria-label={`Remove ${member.username} from ${group.name}`}
								loading={$removing}
							>
								<UserMinus size={16} aria-hidden="true" />
							</Button>
						</form>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="muted">No members assigned to this group yet.</p>
		{/if}
	</section>
</div>

<style>
	.group-members {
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

	.member-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 0.45rem;
		max-block-size: 16rem;
		overflow-y: auto;
	}

	.member-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.55rem 0.7rem;
		border: 1px solid var(--ns-border);
		border-radius: 0.6rem;
	}

	.member-meta {
		display: grid;
		gap: 0.1rem;
		min-inline-size: 0;
	}

	.member-meta span,
	.muted {
		color: var(--ns-muted);
		font-size: 0.84rem;
		margin: 0;
	}
</style>
