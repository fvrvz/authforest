<script lang="ts">
	import { page } from '$app/state';
	import { getUiServices } from '#lib/ui/ui-services.ts';

	const { toasts } = getUiServices();
	let lastNotifiedRequestId = '';

	$effect(() => {
		const currentError = page.error;
		const requestId = currentError?.requestId;

		if (page.status < 500 || !currentError || !requestId) {
			lastNotifiedRequestId = '';
			return;
		}

		if (requestId === lastNotifiedRequestId) return;
		lastNotifiedRequestId = requestId;

		toasts.push({
			title: 'We could not complete that request',
			description: `Please try again. Reference: ${requestId}`,
			variant: 'danger',
			durationMs: 8000,
		});
	});
</script>
