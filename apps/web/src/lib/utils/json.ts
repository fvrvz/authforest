import * as v from "valibot";

export function parseJsonWithSchema<TInput, TOutput>(
  rawJson: string,
  schema: v.GenericSchema<TInput, TOutput>,
): TOutput {
  const raw: unknown = JSON.parse(rawJson);
  return v.parse(schema, raw);
}
