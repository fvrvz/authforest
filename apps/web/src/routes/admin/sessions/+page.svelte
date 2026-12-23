<script lang="ts">
	import { enhance } from '$app/forms';
	import { AppWindow, Trash2, UserX } from 'lucide-svelte';
	import AdminDataTable from '#components/admin/AdminDataTable.svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import Button from '#components/ui/Button.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const { confirmations, toasts } = getUiServices();

	function sessionSearchText(session: (typeof data.sessions)[number]) {
		return [session.username, session.email, session.clientName, session.clientId, session.scope].join(' ');
	}

	function formatTimestamp(iso: string) {
		const ms = Date.parse(iso);
		if (!Number.isFinite(ms)) return iso;
		return new Intl.DateTimeFormat(undefined, {
			dateStyle: 'medium',
			timeStyle: 'short'
		}).format(new Date(ms));
	}

	function enhanceWithConfirm(prompt: { title: string; message: string; confirmText: string }) {
		return async ({ cancel }: { cancel: () => void }) => {
			const confirmed = await confirmations.ask({ ...prompt, variant: 'danger' });
			if (!confirmed) {
				cancel();
				return;
			}
			return async ({
				result,
				update
			}: {
				result: { type: string; data?: Record<string, unknown> };
				update: () => Promise<void>;
			}) => {
				await update();
				const form = result.data?.form as { message?: string } | undefined;
				const text = typeof form?.message === 'string' ? form.message : undefined;
				if (result.type === 'success') {
					toasts.push({
						title: 'Action completed',
						description: text ?? 'Sessions updated.',
						variant: 'success',
						durationMs: 5000
					});
				} else if (result.type === 'failure') {
					toasts.push({
						title: 'Action could not be completed',
						description: text ?? 'Could not revoke session.',
						variant: 'danger',
						durationMs: 8000
					});
				}
			};
		};
	}
</script>

<svelte:head>
	<title>Sessions — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="sessions-page">
		<AdminPageHeading
			eyebrow={data.organization.slug}
			title="Sessions"
			description="Inspect and revoke active refresh-token sessions issued for applications in this organization (showing up to 100 most recent)."
		/>

		<AdminDataTable
			caption="Active sessions"
			rows={data.sessions}
			getRowKey={(session) => session.jti}
			getSearchText={sessionSearchText}
			columnCount={5}
			emptyMessage="No active sessions for this organization."
		>
			{#snippet header()}
				<tr>
					<th scope="col">User</th>
					<th scope="col">Application</th>
					<th scope="col">Scope</th>
					<th scope="col">Expires</th>
					<th scope="col">Actions</th>
				</tr>
			{/snippet}
			{#snippet row(session)}
				<tr>
					<th scope="row">
						<div class="cell-primary">{session.username}</div>
						<div class="cell-secondary">{session.email}</div>
					</th>
					<td>
						<div class="cell-primary">{session.clientName}</div>
						<div class="cell-secondary">{session.clientId}</div>
					</td>
					<td><code class="scope-chip">{session.scope}</code></td>
					<td>
						<div class="cell-primary">{formatTimestamp(session.expiresAt)}</div>
						<div class="cell-secondary">Issued {formatTimestamp(session.issuedAt)}</div>
					</td>
					<td>
						<div class="row-actions" role="group" aria-label={`Actions for ${session.username}`}>
							<form
								method="POST"
								action="?/revokeSession"
								use:enhance={enhanceWithConfirm({
									title: 'Revoke this session?',
									message: `End ${session.username}'s active session for ${session.clientName}?`,
									confirmText: 'Revoke session'
								})}
							>
								<HiddenInput name="jti" value={session.jti} />
								<AdminTooltip content="Revoke this session">
									<Button
										type="submit"
										variant="ghost"
										class="btn-icon danger-action"
										aria-label={`Revoke session for ${session.username} on ${session.clientName}`}
									>
										<Trash2 size={16} aria-hidden="true" />
									</Button>
								</AdminTooltip>
							</form>
							<form
								method="POST"
								action="?/revokeUserSessions"
								use:enhance={enhanceWithConfirm({
									title: `Revoke all sessions for ${session.username}?`,
									message: 'This signs the user out of all applications in this organization.',
									confirmText: 'Revoke user sessions'
								})}
							>
								<HiddenInput name="userId" value={session.userId} />
								<AdminTooltip content={`Revoke all sessions for ${session.username}`}>
									<Button
										type="submit"
										variant="ghost"
										class="btn-icon danger-action"
										aria-label={`Revoke all sessions for ${session.username}`}
									>
										<UserX size={16} aria-hidden="true" />
									</Button>
								</AdminTooltip>
							</form>
							<form
								method="POST"
								action="?/revokeClientSessions"
								use:enhance={enhanceWithConfirm({
									title: `Revoke all sessions for ${session.clientName}?`,
									message: 'All users will need to re-authenticate with this application.',
									confirmText: 'Revoke app sessions'
								})}
							>
								<HiddenInput name="clientId" value={session.clientId} />
								<AdminTooltip content={`Revoke all sessions for ${session.clientName}`}>
									<Button
										type="submit"
										variant="ghost"
										class="btn-icon danger-action"
										aria-label={`Revoke all sessions for ${session.clientName}`}
									>
										<AppWindow size={16} aria-hidden="true" />
									</Button>
								</AdminTooltip>
							</form>
						</div>
					</td>
				</tr>
			{/snippet}
		</AdminDataTable>
	</main>
</AdminShell>

<style>
	.sessions-page {
		padding-block-end: 4rem;
	}

	.cell-primary {
		font-weight: 600;
	}

	.cell-secondary {
		color: var(--ns-muted);
		font-size: 0.78rem;
		margin-block-start: 0.15rem;
	}

	.scope-chip {
		font-size: 0.78rem;
		color: var(--ns-muted);
	}

	.row-actions {
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
		white-space: nowrap;
	}

	.row-actions form {
		margin: 0;
	}
</style>
