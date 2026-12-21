<script lang="ts">
	import { page } from '$app/state';
	import { getUiServices } from '#lib/ui/ui-services.ts';

	const { toasts } = getUiServices();
	let lastActionData: unknown;

	function isRecord(value: unknown): value is Record<string, unknown> {
		return typeof value === 'object' && value !== null;
	}

	function readMessage(value: unknown): string | undefined {
		if (!isRecord(value)) return undefined;
		if (typeof value.message === 'string') return value.message;
		if (isRecord(value.form) && typeof value.form.message === 'string') {
			return value.form.message;
		}
		return undefined;
	}

	$effect(() => {
		const actionData = page.form;
		const status = page.status;
		const pathname = page.url.pathname;
		if (actionData === lastActionData) return;
		lastActionData = actionData;

		if (
			!pathname.startsWith('/admin/clients') &&
			!pathname.startsWith('/admin/users')
		) {
			return;
		}

		const message = readMessage(actionData);
		if (!message) return;

		const failed = status >= 400;
		toasts.push({
			title: failed ? 'Action could not be completed' : 'Action completed',
			description: message,
			variant: failed ? 'danger' : 'success',
			durationMs: failed ? 8000 : 5000,
		});
	});
</script>
