import type {
  HTMLInputAttributes,
  HTMLSelectAttributes,
  HTMLTextareaAttributes,
} from "svelte/elements";
import type { FormPathLeaves, SuperForm } from "sveltekit-superforms";

export type FormValues = Record<string, unknown>;

export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

export type TextFieldProps<T extends FormValues, U extends FormPathLeaves<T, string>> = Omit<
  HTMLInputAttributes,
  "form" | "id" | "name" | "type" | "value" | "class"
> & {
  form: SuperForm<T>;
  name: U;
  label: string;
  type?: HTMLInputAttributes["type"];
  id?: string;
  description?: string;
  tooltip?: string;
};

export type TextareaFieldProps<T extends FormValues, U extends FormPathLeaves<T, string>> = Omit<
  HTMLTextareaAttributes,
  "form" | "id" | "name" | "value" | "class"
> & {
  form: SuperForm<T>;
  name: U;
  label: string;
  id?: string;
  description?: string;
  tooltip?: string;
};

export type UriListFieldProps<T extends FormValues, U extends FormPathLeaves<T, string>> = {
  form: SuperForm<T>;
  name: U;
  label: string;
  id: string;
  description?: string;
  tooltip?: string;
  required?: boolean;
  maxUris?: number;
};

export type SelectFieldProps<T extends FormValues, U extends FormPathLeaves<T, string>> = Omit<
  HTMLSelectAttributes,
  "form" | "id" | "name" | "value" | "class"
> & {
  form: SuperForm<T>;
  name: U;
  label: string;
  options: SelectOption[];
  id?: string;
  description?: string;
  tooltip?: string;
};

export type CheckboxFieldProps<T extends FormValues, U extends FormPathLeaves<T, boolean>> = {
  form: SuperForm<T>;
  name: U;
  label: string;
  id?: string;
  description?: string;
  tooltip?: string;
  required?: boolean;
  disabled?: boolean;
};
