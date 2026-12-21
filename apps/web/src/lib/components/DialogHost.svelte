<script lang="ts">
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import DialogServiceItem from '#components/DialogServiceItem';

	const { dialogs, dialogRequests } = getUiServices();
	let requests = $derived($dialogRequests);
	let activeRequest = $derived(requests[0]);
</script>

{#if activeRequest}
	<DialogServiceItem request={activeRequest} onClose={(id) => dialogs.close(id)} />
{/if}
