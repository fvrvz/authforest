<script lang="ts">
	import { enhance } from '$app/forms';
	import { Trash2 } from 'lucide-svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import AdminDataTable from '#components/admin/AdminDataTable.svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import Button from '#components/ui/Button.svelte';
	import Callout from '#components/ui/Callout.svelte';
	import CopyButton from '#components/ui/CopyButton.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import InfoTip from '#components/ui/InfoTip.svelte';
	import Input from '#components/ui/Input.svelte';
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const { confirmations, toasts } = getUiServices();

	function tokenSearchText(token: (typeof data.tokens)[number]) {
		return [token.name, token.prefix, token.revokedAt ? 'revoked' : 'active'].join(' ');
	}

	function enhanceRevoke(name: string) {
		return async ({ cancel }: { cancel: () => void }) => {
			const confirmed = await confirmations.ask({
				title: `Revoke ${name}?`,
				message: 'Any directory sync using this bearer token will immediately stop working.',
				confirmText: 'Revoke token',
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
				const text = typeof result.data?.message === 'string' ? result.data.message : undefined;
				const err = typeof result.data?.error === 'string' ? result.data.error : undefined;
				toasts.push({
					title: result.type === 'success' ? 'Token revoked' : 'Action failed',
					description: text ?? err ?? (result.type === 'success' ? 'SCIM token revoked.' : 'Unable to revoke token.'),
					variant: result.type === 'success' ? 'success' : 'danger',
					durationMs: result.type === 'success' ? 5000 : 8000
				});
			};
		};
	}
</script>

<svelte:head>
	<title>SCIM provisioning — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="scim-page">
		<AdminPageHeading
			eyebrow={data.organization.slug}
			title="SCIM 2.0 provisioning"
			description="Issue tenant-scoped bearer tokens so external directories can sync users and groups into this organization."
		/>

		<Callout variant="info">
			<div class="callout-copy-row">
				<div>
					<strong>SCIM base URL</strong>
					<p><code>{data.scimBaseUrl}</code></p>
				</div>
				<CopyButton value={data.scimBaseUrl} label="Copy SCIM base URL" />
			</div>
		</Callout>

		{#if form?.createdToken}
			<Callout variant="success">
				<div class="callout-copy-row">
					<div>
						<strong>{form.message}</strong>
						<p><code class="token-reveal">{form.createdToken}</code></p>
					</div>
					<CopyButton
						value={form.createdToken}
						label="Copy SCIM bearer token"
						successMessage="SCIM bearer token copied."
					/>
				</div>
			</Callout>
		{:else if form?.error}
			<Callout variant="danger">{form.error}</Callout>
		{/if}

		<Card className="create-token-card">
			<h2>Create SCIM bearer token</h2>
			<form method="POST" action="?/create" class="token-form">
				<label class="field">
					<span class="label-row">
						<span>Token label</span>
						<InfoTip content="Stored as a SHA-256 hash. The raw bearer token is shown only once when created." />
					</span>
					<Input name="name" required minlength={2} maxlength={80} placeholder="Okta directory sync" />
				</label>
				<Button type="submit">Generate token</Button>
			</form>
		</Card>

		<AdminDataTable
			caption="SCIM bearer tokens"
			rows={data.tokens}
			getRowKey={(token) => token.id}
			getSearchText={tokenSearchText}
			columnCount={4}
			emptyMessage="No SCIM tokens created yet."
		>
			{#snippet header()}
				<tr>
					<th scope="col">Label</th>
					<th scope="col">Prefix</th>
					<th scope="col">Status</th>
					<th scope="col">Actions</th>
				</tr>
			{/snippet}
			{#snippet row(token)}
				<tr>
					<th scope="row">{token.name}</th>
					<td><code>{token.prefix}…</code></td>
					<td>
						<span class="status-badge" class:active={!token.revokedAt}>
							{token.revokedAt ? 'Revoked' : 'Active'}
						</span>
					</td>
					<td>
						{#if !token.revokedAt}
							<form method="POST" action="?/revoke" use:enhance={enhanceRevoke(token.name)}>
								<HiddenInput name="tokenId" value={token.id} />
								<AdminTooltip content={`Revoke ${token.name}`}>
									<Button
										type="submit"
										variant="ghost"
										class="btn-icon danger-action"
										aria-label={`Revoke ${token.name}`}
									>
										<Trash2 size={16} aria-hidden="true" />
									</Button>
								</AdminTooltip>
							</form>
						{/if}
					</td>
				</tr>
			{/snippet}
		</AdminDataTable>
	</main>
</AdminShell>

<style>
	.scim-page {
		display: grid;
		gap: 1.5rem;
		padding-block-end: 4rem;
	}

	:global(.create-token-card) {
		padding: 1.5rem;
		display: grid;
		gap: 1rem;
	}

	h2 {
		margin: 0;
		font-size: 1.1rem;
	}

	.token-form {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 0.75rem;
	}

	.field {
		display: grid;
		flex: 1 1 18rem;
		max-inline-size: 28rem;
		gap: 0.4rem;
		font-size: 0.85rem;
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

	.token-reveal {
		word-break: break-all;
	}
</style>
