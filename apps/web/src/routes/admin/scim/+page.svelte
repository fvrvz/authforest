<script lang="ts">
	import { Trash2 } from 'lucide-svelte';
	import Callout from '#components/ui/Callout.svelte';
	import Card from '@nostyle/svelte/components/Card.svelte';
	import AdminDataTable from '#components/admin/AdminDataTable.svelte';
	import AdminTooltip from '#components/admin/AdminTooltip.svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import Button from '#components/ui/Button.svelte';
	import HiddenInput from '#components/ui/HiddenInput.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	function tokenSearchText(token: (typeof data.tokens)[number]) {
		return [token.name, token.prefix, token.revokedAt ? 'revoked' : 'active'].join(' ');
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
			<div>
				<strong>SCIM base URL</strong>
				<p><code>{data.scimBaseUrl}</code></p>
			</div>
		</Callout>

		{#if form?.createdToken}
			<Callout variant="success">
				<div>
					<strong>{form.message}</strong>
					<p><code class="token-reveal">{form.createdToken}</code></p>
				</div>
			</Callout>
		{:else if form?.error}
			<Callout variant="danger">{form.error}</Callout>
		{/if}

		<Card className="create-token-card">
			<h2>Create SCIM bearer token</h2>
			<form method="POST" action="?/create" class="token-form">
				<label class="field">
					<span>Token label</span>
					<input name="name" class="input" required minlength="2" maxlength="80" placeholder="Okta directory sync" />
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
					<td>{token.revokedAt ? 'Revoked' : 'Active'}</td>
					<td>
						{#if !token.revokedAt}
							<form method="POST" action="?/revoke">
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
		gap: 0.35rem;
		min-inline-size: min(100%, 18rem);
		font-size: 0.85rem;
		font-weight: 600;
	}

	.token-reveal {
		word-break: break-all;
	}
</style>
