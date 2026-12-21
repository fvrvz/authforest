<script lang="ts">
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import ConfirmServiceItem from '#components/ConfirmServiceItem';

	const { confirmations, confirmRequests } = getUiServices();
	let requests = $derived($confirmRequests);
	let activeRequest = $derived(requests[0]);
</script>

{#if activeRequest}
	<ConfirmServiceItem
		request={activeRequest}
		onResolve={(id, confirmed) => confirmations.resolve(id, confirmed)}
	/>
{/if}
