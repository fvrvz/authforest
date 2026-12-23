<script lang="ts">
	import { enhance } from '$app/forms';
	import { Globe, Trash2 } from 'lucide-svelte';
	import Alert from '@nostyle/svelte/components/Alert.svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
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

		<Alert variant="info">
			<Globe size={18} aria-hidden="true" />
			<div>
				<strong>Redirect URI for external providers</strong>
				<p><code>{data.callbackUrl}</code></p>
			</div>
		</Alert>

		<Card className="create-idp-card">
			<h2>Add external OIDC provider</h2>
			<form method="POST" action="?/create" class="idp-form">
				<label class="field">
					<span>Display name</span>
					<input name="name" class="input" required minlength="2" maxlength="80" placeholder="Google Workspace" />
				</label>
				<label class="field">
					<span>Slug</span>
					<input name="slug" class="input" required minlength="2" maxlength="48" pattern={'[a-z0-9][a-z0-9-]{1,47}'} placeholder="google" />
				</label>
				<label class="field field-wide">
					<span>Issuer URL (HTTPS)</span>
					<input name="issuerUrl" type="url" class="input" required placeholder="https://accounts.google.com" />
				</label>
				<label class="field">
					<span>Client ID</span>
					<input name="clientId" class="input" required maxlength="256" />
				</label>
				<label class="field">
					<span>Client secret</span>
					<input name="clientSecret" type="password" class="input" required autocomplete="new-password" />
				</label>
				<label class="field field-wide">
					<span>Scopes</span>
					<input name="scopes" class="input" value="openid profile email" required maxlength="256" />
				</label>
				<label class="checkbox-field field-wide">
					<input name="enabled" type="checkbox" checked />
					<span>Enable this provider for sign-in</span>
				</label>
				<div class="form-actions field-wide">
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
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
		gap: 1rem;
	}

	.field {
		display: grid;
		gap: 0.35rem;
		font-size: 0.85rem;
		font-weight: 600;
	}

	.field-wide {
		grid-column: 1 / -1;
	}

	.checkbox-field {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.88rem;
	}

	.form-actions {
		display: flex;
		justify-content: flex-start;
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

	.status-badge {
		display: inline-flex;
		padding: 0.2rem 0.55rem;
		border-radius: 999px;
		font-size: 0.74rem;
		font-weight: 650;
		border: 1px solid var(--ns-border);
		color: var(--ns-muted);
	}

	.status-badge.enabled {
		border-color: var(--ns-primary-border);
		color: var(--ns-primary);
		background: var(--ns-primary-soft);
	}
</style>
