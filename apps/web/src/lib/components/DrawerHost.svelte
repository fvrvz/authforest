<script lang="ts">
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import DrawerServiceItem from '#components/DrawerServiceItem';

	const { drawers, drawerRequests } = getUiServices();
	let requests = $derived($drawerRequests);
	let activeRequest = $derived(requests[0]);
</script>

{#if activeRequest}
	<DrawerServiceItem request={activeRequest} onClose={(id) => drawers.close(id)} />
{/if}
