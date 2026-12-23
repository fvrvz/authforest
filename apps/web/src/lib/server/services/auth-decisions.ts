import { recordAuditEvent } from "#server/services/audit-log";

export type AuthDecisionOutcome = "allow" | "deny";

export interface AuthDecisionInput {
  organizationId: string;
  actorId?: string | null;
  action:
    | "auth_decision.token_issued"
    | "auth_decision.token_denied"
    | "auth_decision.client_auth_failed"
    | "auth_decision.mfa_passed"
    | "auth_decision.mfa_failed";
  clientId?: string | null;
  outcome: AuthDecisionOutcome;
  reason: string;
  authMethod?: string;
  grantType?: string;
}

export async function recordAuthDecision(input: AuthDecisionInput): Promise<void> {
  await recordAuditEvent({
    organizationId: input.organizationId,
    actorId: input.actorId ?? null,
    action: input.action,
    resourceType: "auth_decision",
    resourceId: input.clientId ?? null,
    metadata: {
      outcome: input.outcome,
      reason: input.reason,
      ...(input.authMethod ? { authMethod: input.authMethod } : {}),
      ...(input.grantType ? { grantType: input.grantType } : {}),
    },
  });
}
