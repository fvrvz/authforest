import * as v from "valibot";

const idField = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(256));

export const AdminRevokeSessionSchema = v.object({
  jti: idField,
});

export const AdminRevokeUserSessionsSchema = v.object({
  userId: idField,
});

export const AdminRevokeClientSessionsSchema = v.object({
  clientId: idField,
});

export type AdminRevokeSessionInput = v.InferOutput<typeof AdminRevokeSessionSchema>;
export type AdminRevokeUserSessionsInput = v.InferOutput<typeof AdminRevokeUserSessionsSchema>;
export type AdminRevokeClientSessionsInput = v.InferOutput<typeof AdminRevokeClientSessionsSchema>;
