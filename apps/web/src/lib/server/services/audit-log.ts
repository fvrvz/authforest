import { and, desc, eq, lt } from "drizzle-orm";
import { db } from "void/db";
import { organizationAuditEvents, users } from "@schema";
import { dispatchWebhookEvent } from "#server/services/webhooks";

export type AuditEventInput = {
  organizationId: string;
  actorId: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  requestId?: string | null;
  metadata?: Record<string, string | number | boolean | null>;
};

export type AuditEventRecord = {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  requestId: string | null;
  metadataJson: string;
  createdAt: string;
  actorUsername: string | null;
  actorEmail: string | null;
};

const MAX_AUDIT_LIMIT = 100;

export async function recordAuditEvent(input: AuditEventInput): Promise<void> {
  try {
    await db
      .insert(organizationAuditEvents)
      .values({
        id: crypto.randomUUID(),
        organizationId: input.organizationId,
        actorId: input.actorId,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId ?? null,
        requestId: input.requestId ?? null,
        metadataJson: JSON.stringify(input.metadata ?? {}),
      })
      .run();
    if (!input.action.startsWith("webhook.")) {
      await dispatchWebhookEvent(input.organizationId, input.action, {
        actorId: input.actorId,
        resourceType: input.resourceType,
        resourceId: input.resourceId ?? null,
        metadata: input.metadata ?? {},
      });
    }
  } catch (error) {
    console.warn(
      JSON.stringify({
        event: "audit.write_failed",
        action: input.action,
        resourceType: input.resourceType,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }
}

export async function listOrganizationAuditEvents(
  organizationId: string,
  options: { limit?: number; action?: string; resourceType?: string } = {},
): Promise<AuditEventRecord[]> {
  const safeLimit = Math.max(1, Math.min(options.limit ?? 50, MAX_AUDIT_LIMIT));
  const conditions = [eq(organizationAuditEvents.organizationId, organizationId)];
  if (options.action) {
    conditions.push(eq(organizationAuditEvents.action, options.action));
  }
  if (options.resourceType) {
    conditions.push(eq(organizationAuditEvents.resourceType, options.resourceType));
  }

  return db
    .select({
      id: organizationAuditEvents.id,
      action: organizationAuditEvents.action,
      resourceType: organizationAuditEvents.resourceType,
      resourceId: organizationAuditEvents.resourceId,
      requestId: organizationAuditEvents.requestId,
      metadataJson: organizationAuditEvents.metadataJson,
      createdAt: organizationAuditEvents.createdAt,
      actorUsername: users.username,
      actorEmail: users.email,
    })
    .from(organizationAuditEvents)
    .leftJoin(users, eq(organizationAuditEvents.actorId, users.id))
    .where(and(...conditions))
    .orderBy(desc(organizationAuditEvents.createdAt))
    .limit(safeLimit);
}

export type AuditEventPage = {
  events: AuditEventRecord[];
  hasMore: boolean;
  nextCursor: string | null;
};

export async function listOrganizationAuditEventsPage(
  organizationId: string,
  options: { limit?: number; cursor?: string; action?: string; resourceType?: string } = {},
): Promise<AuditEventPage> {
  const safeLimit = Math.max(1, Math.min(options.limit ?? 50, MAX_AUDIT_LIMIT));
  const conditions = [eq(organizationAuditEvents.organizationId, organizationId)];
  if (options.action) {
    conditions.push(eq(organizationAuditEvents.action, options.action));
  }
  if (options.resourceType) {
    conditions.push(eq(organizationAuditEvents.resourceType, options.resourceType));
  }
  if (options.cursor) {
    conditions.push(lt(organizationAuditEvents.createdAt, options.cursor));
  }

  const rows = await db
    .select({
      id: organizationAuditEvents.id,
      action: organizationAuditEvents.action,
      resourceType: organizationAuditEvents.resourceType,
      resourceId: organizationAuditEvents.resourceId,
      requestId: organizationAuditEvents.requestId,
      metadataJson: organizationAuditEvents.metadataJson,
      createdAt: organizationAuditEvents.createdAt,
      actorUsername: users.username,
      actorEmail: users.email,
    })
    .from(organizationAuditEvents)
    .leftJoin(users, eq(organizationAuditEvents.actorId, users.id))
    .where(and(...conditions))
    .orderBy(desc(organizationAuditEvents.createdAt))
    .limit(safeLimit + 1);

  const hasMore = rows.length > safeLimit;
  const events = hasMore ? rows.slice(0, safeLimit) : rows;
  const nextCursor = hasMore ? (events.at(-1)?.createdAt ?? null) : null;
  return { events, hasMore, nextCursor };
}
