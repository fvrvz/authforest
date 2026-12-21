import { createConfirmService } from "@nostyle/svelte/services";
import { describe, expect, it, vi } from "vite-plus/test";
import { confirmBeforeSubmit } from "./confirm-submit";

describe("confirmBeforeSubmit", () => {
  it("adds the existing server confirmation only after approval", async () => {
    const confirmations = createConfirmService();
    const formData = new FormData();
    const cancel = vi.fn();
    const submit = confirmBeforeSubmit(
      confirmations,
      { title: "Delete?", message: "This cannot be undone." },
      (data) => data.set("confirmation", "client-id"),
    );
    const pending = submit({ cancel, formData });
    const request = confirmations.getState()[0];

    if (!request) throw new Error("No confirmation request was queued.");
    confirmations.resolve(request.id, true);
    await pending;

    expect(cancel).not.toHaveBeenCalled();
    expect(formData.get("confirmation")).toBe("client-id");
  });

  it("cancels the form without changing its confirmation when declined", async () => {
    const confirmations = createConfirmService();
    const formData = new FormData();
    const cancel = vi.fn();
    const submit = confirmBeforeSubmit(confirmations, {
      title: "Delete?",
      message: "This cannot be undone.",
    });
    const pending = submit({ cancel, formData });
    const request = confirmations.getState()[0];

    if (!request) throw new Error("No confirmation request was queued.");
    confirmations.resolve(request.id, false);
    await pending;

    expect(cancel).toHaveBeenCalledOnce();
    expect(formData.get("confirmation")).toBeNull();
  });
});
