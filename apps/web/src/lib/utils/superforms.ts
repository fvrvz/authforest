import type { SuperValidated } from "sveltekit-superforms";

export function withFormData<T extends Record<string, unknown>, Message>(
  form: SuperValidated<T, Message>,
  id: string,
  data: Partial<T>,
): SuperValidated<T, Message> {
  return {
    ...form,
    id,
    data: { ...form.data, ...data },
  };
}
