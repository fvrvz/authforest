<script lang="ts">
	import { enhance } from '$app/forms';
	import { Globe, Pencil, Trash2 } from 'lucide-svelte';
	import Callout from '#components/ui/Callout.svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import AdminDataTable from '#components/admin/AdminDataTable.svelte';
	import AdminEditIdpDialogContent from '#components/admin/AdminEditIdpDialogContent.svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import Button from '#components/ui/Button.svelte';
	import Checkbox from '#components/ui/Checkbox.svelte';
	import CopyButton from '#components/ui/CopyButton.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import InfoTip from '#components/ui/InfoTip.svelte';
	import Input from '#components/ui/Input.svelte';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const { confirmations, dialogs, toasts } = getUiServices();

	function openEditDialog(provider: (typeof data.providers)[number]) {
		dialogs.open({
			title: `Edit ${provider.name}`,
			description: 'Update provider details, toggle availability, or rotate the encrypted secret.',
			component: AdminEditIdpDialogContent,
			props: { formData: data.forms.update, provider }
		});
	}

	function providerSearchText(provider: (typeof data.providers)[number]) {
		return [provider.name, provider.slug, provider.issuerUrl, provider.clientId].join(' ');
	}

	function enhanceDelete(name: string) {
		return async ({ cancel }: { cancel: () => void }) => {
			const confirmed = await confirmations.ask({
				title: `Remove ${name}?`,
				message: 'Members will no longer be able to sign in through this external identity provider.',
				confirmText: 'Remove provider',
				variant: 'danger'
			});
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
				toasts.push({
					title: result.type === 'success' ? 'Provider removed' : 'Action failed',
					description: text ?? (result.type === 'success' ? 'Identity provider removed.' : 'Unable to remove provider.'),
					variant: result.type === 'success' ? 'success' : 'danger',
					durationMs: result.type === 'success' ? 5000 : 8000
				});
			};
		};
	}
</script>

<svelte:head>
	<title>Federation — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="federation-page">
		<AdminPageHeading
			eyebrow={data.organization.slug}
			title="Identity providers"
			description="Connect external OpenID Connect providers for this organization. Client secrets are encrypted at rest with AES-256-GCM."
		/>

		<Callout variant="info">
			<Globe size={18} aria-hidden="true" />
			<div class="callout-copy-row">
				<div>
					<strong>Redirect URI for external providers</strong>
					<p><code>{data.callbackUrl}</code></p>
				</div>
				<CopyButton value={data.callbackUrl} label="Copy callback URL" />
			</div>
		</Callout>

		<Card className="create-idp-card">
			<h2>Add external OIDC provider</h2>
			<form method="POST" action="?/create" class="idp-form">
				<label class="field">
					<span>Display name</span>
					<Input name="name" required minlength={2} maxlength={80} placeholder="Google Workspace" />
				</label>
				<label class="field">
					<span class="label-row">
						<span>Slug</span>
						<InfoTip content="Lowercase URL segment used in /oauth2/federation/<org>/<slug>" />
					</span>
					<Input name="slug" required minlength={2} maxlength={48} pattern={'[a-z0-9][a-z0-9-]{1,47}'} placeholder="google" />
				</label>
				<label class="field field-wide">
					<span>Issuer URL (HTTPS)</span>
					<Input name="issuerUrl" type="url" required placeholder="https://accounts.google.com" />
				</label>
				<label class="field">
					<span>Client ID</span>
					<Input name="clientId" required maxlength={256} placeholder="Paste upstream client ID" />
				</label>
				<label class="field">
					<span>Client secret</span>
					<Input name="clientSecret" type="password" required autocomplete="new-password" placeholder="Paste upstream client secret" />
				</label>
				<label class="field field-wide">
					<span class="label-row">
						<span>Scopes</span>
						<InfoTip content="Space-separated OpenID Connect scopes requested from the external provider" />
					</span>
					<Input name="scopes" value="openid profile email" required maxlength={256} placeholder="openid profile email" />
				</label>
				<div class="form-footer field-wide">
					<label class="checkbox-field">
						<Checkbox name="enabled" checked />
						<span>Enable this provider for sign-in</span>
					</label>
					<Button type="submit">Add identity provider</Button>
				</div>
			</form>
		</Card>

		<AdminDataTable
			caption="Configured identity providers"
			rows={data.providers}
			getRowKey={(provider) => provider.id}
			getSearchText={providerSearchText}
			columnCount={5}
			emptyMessage="No external identity providers configured yet."
		>
			{#snippet header()}
				<tr>
					<th scope="col">Provider</th>
					<th scope="col">Issuer</th>
					<th scope="col">Client ID</th>
					<th scope="col">Status</th>
					<th scope="col">Actions</th>
				</tr>
			{/snippet}
			{#snippet row(provider)}
				<tr>
					<th scope="row">
						<div class="cell-primary">{provider.name}</div>
						<div class="cell-secondary"><code>{provider.slug}</code></div>
					</th>
					<td class="mono">{provider.issuerUrl}</td>
					<td class="mono">{provider.clientId}</td>
					<td>
						<span class="status-badge" class:enabled={provider.enabled}>
							{provider.enabled ? 'Enabled' : 'Disabled'}
						</span>
					</td>
					<td>
						<div class="row-actions" role="group" aria-label={`Actions for ${provider.name}`}>
							<AdminTooltip content={`Edit ${provider.name}`}>
								<Button
									type="button"
									variant="ghost"
									class="btn-icon"
									aria-label={`Edit ${provider.name}`}
									onclick={() => openEditDialog(provider)}
								>
									<Pencil size={16} aria-hidden="true" />
								</Button>
							</AdminTooltip>
							<form
								method="POST"
								action="?/delete"
								use:enhance={enhanceDelete(provider.name)}
							>
								<HiddenInput name="providerId" value={provider.id} />
								<AdminTooltip content={`Remove ${provider.name}`}>
									<Button
										type="submit"
										variant="ghost"
										class="btn-icon danger-action"
										aria-label={`Remove ${provider.name}`}
									>
										<Trash2 size={16} aria-hidden="true" />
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
	.federation-page {
		display: grid;
		gap: 1.5rem;
		padding-block-end: 4rem;
	}

	:global(.create-idp-card) {
		padding: 1.5rem;
		display: grid;
		gap: 1rem;
	}

	h2 {
		margin: 0;
		font-size: 1.1rem;
	}

	.idp-form {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		align-items: start;
		gap: 1.1rem 1.25rem;
	}

	.field {
		display: grid;
		min-inline-size: 0;
		gap: 0.45rem;
		font-size: 0.84rem;
		font-weight: 600;
	}

	.label-row {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}

	.callout-copy-row {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}

	.row-actions {
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
		white-space: nowrap;
	}

	.field :global(.input) {
		box-sizing: border-box;
		inline-size: 100%;
		min-block-size: 2.75rem;
	}

	.field-wide {
		grid-column: 1 / -1;
	}

	.form-footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-block-start: 0.25rem;
		padding-block-start: 1rem;
		border-block-start: 1px solid var(--ns-border);
	}

	.checkbox-field {
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		font-size: 0.88rem;
		cursor: pointer;
	}

	@media (max-width: 40rem) {
		.idp-form {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	.cell-primary {
		font-weight: 650;
	}

	.cell-secondary {
		color: var(--ns-muted);
		font-size: 0.78rem;
	}

	.mono {
		font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
		font-size: 0.8rem;
		overflow-wrap: anywhere;
	}
</style>
