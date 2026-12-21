import { createConfirmService } from "@nostyle/svelte/services";

type ConfirmService = ReturnType<typeof createConfirmService>;
type ConfirmPrompt = Parameters<ConfirmService["ask"]>[0];

export function confirmBeforeSubmit(
  confirmations: ConfirmService,
  request: ConfirmPrompt | (() => ConfirmPrompt),
  onConfirm?: (formData: FormData) => void,
) {
  return async ({ cancel, formData }: { cancel: () => void; formData: FormData }) => {
    const prompt = typeof request === "function" ? request() : request;
    if (!(await confirmations.ask(prompt))) {
      cancel();
      return;
    }

    onConfirm?.(formData);
  };
}
