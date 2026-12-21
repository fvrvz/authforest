<script lang="ts">
	import { CircleAlert } from 'lucide-svelte';
	import Alert from '@nostyle/svelte/components/Alert.svelte';
	import AdminPageHeading from '#components/AdminPageHeading';
	import AdminShell from '#components/AdminShell';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Groups — AuthForest</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AdminShell organizationName={data.organization.name} organizationSlug={data.organization.slug}>
	<main class="groups-page">
		<AdminPageHeading
			eyebrow={data.organization.slug}
			title="Groups"
			description="Groups will help organize members and simplify access management within this organization."
		/>

		<Alert variant="warning">
			<CircleAlert size={20} aria-hidden="true" />
			<div>
				<strong>Group management is in development.</strong>
				<p>
					The data model is ready, but creating groups, assigning members, and connecting groups to
					roles or OIDC claims are not available yet. Groups do not currently change access or
					sign-in behavior.
				</p>
			</div>
		</Alert>
	</main>
</AdminShell>

<style>
	.groups-page {
		padding-block-end: 4rem;
	}

	:global(.groups-page .ns-alert) {
		align-items: flex-start;
	}

	:global(.groups-page .ns-alert p) {
		margin-block: 0.35rem 0;
		line-height: 1.55;
	}
</style>
