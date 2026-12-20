import { getContext } from 'svelte';
import { readable, type Readable } from 'svelte/store';
import { createDialogService, createToastService } from '@nostyle/svelte/services';

export const uiServicesContextKey = Symbol('authforest.ui-services');

type DialogService = ReturnType<typeof createDialogService>;
type ToastService = ReturnType<typeof createToastService>;

export interface UiServices {
	dialogs: DialogService;
	dialogRequests: Readable<ReturnType<DialogService['getState']>>;
	toasts: ToastService;
	toastState: Readable<ReturnType<ToastService['getState']>>;
	destroy: () => void;
}

export function createUiServices(): UiServices {
	const dialogs = createDialogService();
	const toasts = createToastService();

	return {
		dialogs,
		dialogRequests: readable(dialogs.getState(), (set) => dialogs.subscribe(set)),
		toasts,
		toastState: readable(toasts.getState(), (set) => toasts.subscribe(set)),
		destroy() {
			dialogs.closeAll();
			toasts.clear();
		},
	};
}

export function getUiServices(): UiServices {
	const services = getContext<UiServices | undefined>(uiServicesContextKey);
	if (!services) {
		throw new Error('UI services are not available in this component tree.');
	}
	return services;
}
