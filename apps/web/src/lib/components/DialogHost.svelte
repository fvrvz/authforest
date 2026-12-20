<script lang="ts">
	import { getUiServices } from '#lib/ui/ui-services.ts';
	import DialogServiceItem from '#components/DialogServiceItem';

	const { dialogs, dialogRequests } = getUiServices();
	let requests = $derived($dialogRequests);
</script>

{#each requests as request (request.id)}
	<DialogServiceItem
		{request}
		onClose={(id) => dialogs.close(id)}
	/>
{/each}
