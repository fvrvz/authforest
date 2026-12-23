<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance as kitEnhance } from '$app/forms';
	import { page } from '$app/state';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import { Plus, Power, Trash2, Webhook } from 'lucide-svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import FormField from '#components/form/FormField.svelte';
	import Button from '#components/ui/Button.svelte';
	import Callout from '#components/ui/Callout.svelte';
	import CopyButton from '#components/ui/CopyButton.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import { AdminCreateWebhookSchema } from '#schemas/admin-webhook.schema';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const { confirmations, toasts } = getUiServices();

	let revealedSecret = $state<string | null>(null);
	let busyHookId = $state<string | null>(null);

	const createForm = superForm(untrack(() => data.createForm), {
		validators: valibotClient(AdminCreateWebhookSchema),
		validationMethod: 'onblur',
		onResult({ result }) {
			if (
				result.type === 'success' &&
				result.data &&
				typeof result.data.signingSecret === 'string'
			) {
				revealedSecret = result.data.signingSecret;
				toasts.push({
					title: 'Webhook created',
					description: 'Copy the signing secret now; it will not be shown again.',
					variant: 'success',
					durationMs: 5000
				});
			}
		}
	});
	const { enhance, submitting, message } = createForm;

	function formatTimestamp(iso: string | null) {
		if (!iso) return 'Never';
		const ms = Date.parse(iso);
		if (!Number.isFinite(ms)) return iso;
		return new Intl.DateTimeFormat(undefined, {
			dateStyle: 'medium',
			timeStyle: 'short'
		}).format(new Date(ms));
	}
</script>

<svelte:head>
	<title>Webhooks — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="webhooks-page">
		<AdminPageHeading
			eyebrow={data.organization.slug}
			title="Webhooks"
			description="Receive HMAC-SHA256 signed POST notifications when security or identity events occur."
		/>

		{#if revealedSecret}
			<Callout variant="warning">
				<div class="secret-reveal">
					<strong>Copy your webhook signing secret now.</strong>
					<p>
						Verify incoming requests using the <code>X-AuthForest-Signature</code> header
						(<code>t=timestamp,v1=hmac_sha256</code>). This secret will not be shown again.
					</p>
					<div class="secret-row">
						<code>{revealedSecret}</code>
						<CopyButton
							value={revealedSecret}
							label="Copy webhook signing secret"
							successMessage="Signing secret copied."
						/>
					</div>
				</div>
			</Callout>
		{/if}

		<section class="panel" aria-labelledby="new-webhook-title">
			<div class="section-heading">
				<div class="section-icon">
					<Plus size={19} aria-hidden="true" />
				</div>
				<div>
					<h2 id="new-webhook-title">Register webhook endpoint</h2>
					<p>HTTPS endpoint to notify on selected events.</p>
				</div>
			</div>

			{#if $message && !revealedSecret}
				<Callout variant={page.status >= 400 ? 'danger' : 'success'}>{$message}</Callout>
			{/if}

			<form class="webhook-form" method="POST" action="?/create" use:enhance>
				<div class="form-grid">
					<FormField
						form={createForm}
						name="name"
						label="Name"
						placeholder="e.g. CliCure Security Sync"
						maxlength={80}
					/>
					<FormField
						form={createForm}
						name="url"
						label="Endpoint URL"
						type="url"
						placeholder="https://desk.clicure.com/api/webhooks/authforest"
						maxlength={2048}
					/>
				</div>
				<FormField
					form={createForm}
					name="events"
					label="Events"
					tooltip={`Comma- or space-separated events. Supported: ${data.availableEvents.join(', ')}`}
					placeholder="session.revoked, user.created, mfa.totp_enabled"
					maxlength={1024}
				/>
				<div class="form-actions">
					<Button type="submit" loading={$submitting}>
						<Webhook size={16} aria-hidden="true" />
						Add webhook
					</Button>
				</div>
			</form>
		</section>

		<section class="panel" aria-labelledby="configured-webhooks-title">
			<h2 id="configured-webhooks-title">Configured endpoints ({data.webhooks.length})</h2>
			{#if data.webhooks.length === 0}
				<p class="empty-copy">No webhook endpoints registered for this organization yet.</p>
			{:else}
				<div class="webhook-list">
					{#each data.webhooks as hook (hook.id)}
						<Card className="webhook-card">
							<div class="hook-main">
								<div class="hook-meta">
									<div class="hook-title-row">
										<strong>{hook.name}</strong>
										<span class="status-pill" class:active={hook.enabled}>
											{hook.enabled ? 'Enabled' : 'Paused'}
										</span>
									</div>
									<code class="hook-url">{hook.url}</code>
									<div class="hook-events">
										{#each hook.events as eventName (eventName)}
											<span class="event-chip">{eventName}</span>
										{/each}
									</div>
									<p class="hook-delivery">
										Last delivery: {formatTimestamp(hook.lastDeliveredAt)}
										{#if hook.lastStatus !== null}
											· HTTP {hook.lastStatus || 'ERR'}
										{/if}
									</p>
								</div>
								<div class="hook-actions">
									<form
										method="POST"
										action="?/toggle"
										use:kitEnhance={() => {
											busyHookId = hook.id;
											return async ({ update }) => {
												busyHookId = null;
												await update();
												toasts.push({
													title: 'Updated',
													description: `${hook.name} ${hook.enabled ? 'paused' : 'enabled'}.`,
													variant: 'success',
													durationMs: 3000
												});
											};
										}}
									>
										<HiddenInput name="webhookId" value={hook.id} />
										<AdminTooltip content={hook.enabled ? 'Pause webhook' : 'Enable webhook'}>
											<Button
												type="submit"
												variant="ghost"
												class="btn-icon"
												loading={busyHookId === hook.id}
												aria-label={hook.enabled ? `Pause ${hook.name}` : `Enable ${hook.name}`}
											>
												<Power size={16} aria-hidden="true" />
											</Button>
										</AdminTooltip>
									</form>
									<form
										method="POST"
										action="?/delete"
										use:kitEnhance={async ({ cancel }) => {
											const confirmed = await confirmations.ask({
												title: `Delete ${hook.name}?`,
												message: 'AuthForest will stop sending events to this endpoint.',
												confirmText: 'Delete webhook',
												variant: 'danger'
											});
											if (!confirmed) {
												cancel();
												return;
											}
											busyHookId = hook.id;
											return async ({ update }) => {
												busyHookId = null;
												await update();
												toasts.push({
													title: 'Deleted',
													description: `${hook.name} removed.`,
													variant: 'success',
													durationMs: 3000
												});
											};
										}}
									>
										<HiddenInput name="webhookId" value={hook.id} />
										<AdminTooltip content={`Delete ${hook.name}`}>
											<Button
												type="submit"
												variant="ghost"
												class="btn-icon danger-action"
												loading={busyHookId === hook.id}
												aria-label={`Delete ${hook.name}`}
											>
												<Trash2 size={16} aria-hidden="true" />
											</Button>
										</AdminTooltip>
									</form>
								</div>
							</div>
						</Card>
					{/each}
				</div>
			{/if}
		</section>
	</main>
</AdminShell>

<style>
	.webhooks-page {
		display: grid;
		gap: 1rem;
		padding-block-end: 4rem;
	}

	.panel {
		display: grid;
		gap: 1.15rem;
		padding: clamp(1.1rem, 3vw, 1.6rem);
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-lg);
		background: var(--ns-surface);
	}

	.section-heading {
		display: flex;
		align-items: flex-start;
		gap: 0.85rem;
	}

	.section-icon {
		display: grid;
		inline-size: 2.5rem;
		block-size: 2.5rem;
		flex: 0 0 auto;
		place-items: center;
		border-radius: var(--ns-radius-md);
		background: var(--ns-primary-soft);
		color: var(--ns-primary);
	}

	h2 {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 680;
	}

	.section-heading p,
	.empty-copy,
	.hook-delivery {
		margin: 0.35rem 0 0;
		color: var(--ns-muted);
		font-size: 0.84rem;
	}

	.webhook-form {
		display: grid;
		gap: 1rem;
	}

	.form-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: 1rem;
	}

	.form-actions {
		display: flex;
		justify-content: flex-end;
	}

	.secret-reveal {
		display: grid;
		gap: 0.45rem;
	}

	.secret-reveal p {
		margin: 0;
		font-size: 0.84rem;
	}

	.secret-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.55rem 0.75rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-sm);
		background: var(--ns-surface);
	}

	.secret-row code {
		overflow-wrap: anywhere;
		font-size: 0.85rem;
	}

	.webhook-list {
		display: grid;
		gap: 0.75rem;
	}

	.hook-main {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 1rem;
		padding: 1rem;
	}

	.hook-meta {
		display: grid;
		gap: 0.4rem;
		min-inline-size: 0;
	}

	.hook-title-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.status-pill {
		padding: 0.1rem 0.5rem;
		border-radius: 999px;
		background: var(--ns-surface-alt);
		color: var(--ns-muted);
		font-size: 0.72rem;
		font-weight: 650;
	}

	.status-pill.active {
		background: var(--ns-primary-soft);
		color: var(--ns-primary);
	}

	.hook-url {
		overflow-wrap: anywhere;
		font-size: 0.82rem;
		color: var(--ns-muted);
	}

	.hook-events {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
	}

	.event-chip {
		padding: 0.15rem 0.5rem;
		border: 1px solid var(--ns-border);
		border-radius: 999px;
		font-size: 0.74rem;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
	}

	.hook-actions {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		flex: 0 0 auto;
	}
</style>
