import { getContext } from "svelte";
import { readable, type Readable } from "svelte/store";
import {
  createConfirmService,
  createDialogService,
  createDrawerService,
  createToastService,
} from "@nostyle/svelte/services";

export const uiServicesContextKey = Symbol("authforest.ui-services");

type ConfirmService = ReturnType<typeof createConfirmService>;
type DialogService = ReturnType<typeof createDialogService>;
type DrawerService = ReturnType<typeof createDrawerService>;
type ToastService = ReturnType<typeof createToastService>;

export interface UiServices {
  confirmations: ConfirmService;
  confirmRequests: Readable<ReturnType<ConfirmService["getState"]>>;
  dialogs: DialogService;
  dialogRequests: Readable<ReturnType<DialogService["getState"]>>;
  drawers: DrawerService;
  drawerRequests: Readable<ReturnType<DrawerService["getState"]>>;
  toasts: ToastService;
  toastState: Readable<ReturnType<ToastService["getState"]>>;
  destroy: () => void;
}

export function createUiServices(): UiServices {
  const confirmations = createConfirmService();
  const dialogs = createDialogService();
  const drawers = createDrawerService();
  const toasts = createToastService();

  return {
    confirmations,
    confirmRequests: readable(confirmations.getState(), (set) => confirmations.subscribe(set)),
    dialogs,
    dialogRequests: readable(dialogs.getState(), (set) => dialogs.subscribe(set)),
    drawers,
    drawerRequests: readable(drawers.getState(), (set) => drawers.subscribe(set)),
    toasts,
    toastState: readable(toasts.getState(), (set) => toasts.subscribe(set)),
    destroy() {
      for (const request of confirmations.getState()) {
        confirmations.resolve(request.id, false);
      }
      dialogs.closeAll();
      drawers.closeAll();
      toasts.clear();
    },
  };
}

export function getUiServices(): UiServices {
  const services = getContext<UiServices | undefined>(uiServicesContextKey);
  if (!services) {
    throw new Error("UI services are not available in this component tree.");
  }
  return services;
}
