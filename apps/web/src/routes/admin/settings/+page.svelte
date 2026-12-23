<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { valibotClient } from 'sveltekit-superforms/adapters';
	import { superForm } from 'sveltekit-superforms';
	import { Building2, Hash } from 'lucide-svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import FormField from '#components/form/FormField.svelte';
	import Button from '#components/ui/Button.svelte';
	import Callout from '#components/ui/Callout.svelte';
	import CopyButton from '#components/ui/CopyButton.svelte';
	import InfoTip from '#components/ui/InfoTip.svelte';
	import { AdminOrganizationRenameSchema } from '#schemas/admin-organization-settings.schema';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const renameForm = superForm(untrack(() => data.form), {
		validators: valibotClient(AdminOrganizationRenameSchema),
		validationMethod: 'onblur'
	});
	const { enhance, submitting, message } = renameForm;
</script>

<svelte:head>
	<title>Organization settings — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="org-settings">
		<AdminPageHeading
			eyebrow={data.organization.slug}
			title="Organization settings"
			description="Manage your IDP organization display name and copy tenant identifiers for API or SCIM integration."
		/>

		<section class="settings-section" aria-labelledby="org-identifiers-title">
			<div class="section-heading">
				<div class="section-icon">
					<Hash size={19} aria-hidden="true" />
				</div>
				<div>
					<h2 id="org-identifiers-title">Tenant identifiers</h2>
					<p>Read-only identifiers used in OIDC claims, SCIM routes, and audit exports.</p>
				</div>
			</div>

			<div class="identifier-grid">
				<div class="identifier-box">
					<span class="identifier-label">
						<span>Organization ID</span>
						<InfoTip content="Emitted as the org_id claim in OIDC access and ID tokens." />
					</span>
					<div class="identifier-value">
						<code>{data.organization.id}</code>
						<CopyButton
							value={data.organization.id}
							label="Copy organization ID"
							successMessage="Organization ID copied to clipboard."
						/>
					</div>
				</div>

				<div class="identifier-box">
					<span class="identifier-label">
						<span>Organization slug</span>
						<InfoTip content="URL-safe identifier used in SAML metadata and organization-scoped admin routes." />
					</span>
					<div class="identifier-value">
						<code>{data.organization.slug}</code>
						<CopyButton
							value={data.organization.slug}
							label="Copy organization slug"
							successMessage="Organization slug copied to clipboard."
						/>
					</div>
				</div>
			</div>
		</section>

		<section class="settings-section" aria-labelledby="org-profile-title">
			<div class="section-heading">
				<div class="section-icon">
					<Building2 size={19} aria-hidden="true" />
				</div>
				<div>
					<h2 id="org-profile-title">Organization profile</h2>
					<p>Shown in the admin console navigation and organization switcher.</p>
				</div>
			</div>

			{#if $message}
				<Callout variant={page.status >= 400 ? 'danger' : 'success'}>
					{$message}
				</Callout>
			{/if}

			<form class="settings-form" method="POST" action="?/rename" use:enhance>
				<FormField
					form={renameForm}
					name="name"
					label="Organization name"
					tooltip="Display name shown to administrators. Changing this does not change the organization ID or slug."
					minlength={2}
					maxlength={120}
				/>
				<div class="form-actions">
					<Button type="submit" loading={$submitting}>Save organization name</Button>
				</div>
			</form>
		</section>
	</main>
</AdminShell>

<style>
	.org-settings {
		display: grid;
		gap: 1rem;
		width: 100%;
		padding-block-end: 4rem;
	}

	.settings-section {
		display: grid;
		gap: 1.25rem;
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

	.section-heading h2 {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 680;
		letter-spacing: -0.025em;
	}

	.section-heading p {
		margin: 0.4rem 0 0;
		color: var(--ns-muted);
		font-size: 0.85rem;
		line-height: 1.55;
	}

	.identifier-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: 0.85rem;
	}

	.identifier-box {
		display: grid;
		gap: 0.45rem;
		padding: 0.9rem 1rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-md);
		background: var(--ns-surface-alt);
	}

	.identifier-label {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		color: var(--ns-muted);
		font-size: 0.73rem;
		font-weight: 650;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.identifier-value {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	.identifier-value code {
		overflow-wrap: anywhere;
		font-size: 0.86rem;
		font-weight: 560;
	}

	.settings-form {
		display: grid;
		gap: 1.15rem;
	}

	.form-actions {
		display: flex;
		justify-content: flex-end;
	}
</style>
