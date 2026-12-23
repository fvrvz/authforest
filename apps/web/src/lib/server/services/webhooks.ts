import { and, desc, eq } from "drizzle-orm";
import { db } from "void/db";
import { organizationWebhooks } from "@schema";
import { generateOpaqueToken } from "#server/crypto";
import { decryptSecret, encryptSecret } from "#server/secret-box";
import { WEBHOOK_EVENTS } from "#schemas/admin-webhook.schema";

const ALLOWED_EVENTS = new Set<string>(WEBHOOK_EVENTS);

export type AdminWebhookSummary = {
  id: string;
  name: string;
  url: string;
  events: string[];
  enabled: boolean;
  lastDeliveredAt: string | null;
  lastStatus: number | null;
  createdAt: string;
};

function isSafeWebhookUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:") return true;
    if (
      parsed.protocol === "http:" &&
      ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname)
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function signWebhookPayload(
  secret: string,
  timestamp: number,
  body: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`)),
  );
  const hex = Array.from(signature, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `t=${timestamp},v1=${hex}`;
}

export async function listOrganizationWebhooks(
  organizationId: string,
): Promise<AdminWebhookSummary[]> {
  const rows = await db
    .select({
      id: organizationWebhooks.id,
      name: organizationWebhooks.name,
      url: organizationWebhooks.url,
      eventsJson: organizationWebhooks.eventsJson,
      enabled: organizationWebhooks.enabled,
      lastDeliveredAt: organizationWebhooks.lastDeliveredAt,
      lastStatus: organizationWebhooks.lastStatus,
      createdAt: organizationWebhooks.createdAt,
    })
    .from(organizationWebhooks)
    .where(eq(organizationWebhooks.organizationId, organizationId))
    .orderBy(desc(organizationWebhooks.createdAt));

  return rows.map((row) => {
    let events: string[] = [];
    try {
      const parsed: unknown = JSON.parse(row.eventsJson);
      if (Array.isArray(parsed)) {
        events = parsed.filter((item): item is string => typeof item === "string");
      }
    } catch {
      events = [];
    }
    return {
      id: row.id,
      name: row.name,
      url: row.url,
      events,
      enabled: row.enabled,
      lastDeliveredAt: row.lastDeliveredAt,
      lastStatus: row.lastStatus,
      createdAt: row.createdAt,
    };
  });
}

export async function createOrganizationWebhook(
  organizationId: string,
  input: { name: string; url: string; events: string },
): Promise<
  | { readonly ok: true; readonly id: string; readonly signingSecret: string }
  | { readonly ok: false; readonly error: string }
> {
  if (!isSafeWebhookUrl(input.url)) {
    return { ok: false, error: "Webhook URL must use HTTPS (localhost allowed for dev)." };
  }
  const events = [
    ...new Set(
      input.events
        .split(/[\s,]+/)
        .map((item) => item.trim())
        .filter((item) => ALLOWED_EVENTS.has(item)),
    ),
  ];
  if (events.length === 0) {
    return { ok: false, error: "Select at least one valid event." };
  }

  const signingSecret = `af_whsec_${generateOpaqueToken(24)}`;
  const secretEncrypted = await encryptSecret(signingSecret);
  const id = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  await db
    .insert(organizationWebhooks)
    .values({
      id,
      organizationId,
      name: input.name.trim(),
      url: input.url.trim(),
      eventsJson: JSON.stringify(events),
      secretEncrypted,
      enabled: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .run();

  return { ok: true, id, signingSecret };
}

export async function toggleOrganizationWebhook(
  organizationId: string,
  webhookId: string,
): Promise<boolean> {
  const existing = await db
    .select({ enabled: organizationWebhooks.enabled })
    .from(organizationWebhooks)
    .where(
      and(
        eq(organizationWebhooks.id, webhookId),
        eq(organizationWebhooks.organizationId, organizationId),
      ),
    )
    .get();
  if (!existing) return false;
  await db
    .update(organizationWebhooks)
    .set({ enabled: !existing.enabled, updatedAt: new Date().toISOString() })
    .where(
      and(
        eq(organizationWebhooks.id, webhookId),
        eq(organizationWebhooks.organizationId, organizationId),
      ),
    )
    .run();
  return true;
}

export async function deleteOrganizationWebhook(
  organizationId: string,
  webhookId: string,
): Promise<boolean> {
  const deleted = await db
    .delete(organizationWebhooks)
    .where(
      and(
        eq(organizationWebhooks.id, webhookId),
        eq(organizationWebhooks.organizationId, organizationId),
      ),
    )
    .returning({ id: organizationWebhooks.id })
    .get();
  return Boolean(deleted);
}

export async function dispatchWebhookEvent(
  organizationId: string,
  event: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const hooks = await db
    .select()
    .from(organizationWebhooks)
    .where(
      and(
        eq(organizationWebhooks.organizationId, organizationId),
        eq(organizationWebhooks.enabled, true),
      ),
    );
  if (hooks.length === 0) return;

  const timestamp = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({
    id: crypto.randomUUID(),
    event,
    organizationId,
    timestamp,
    data: payload,
  });

  await Promise.allSettled(
    hooks.map(async (hook) => {
      let events: string[] = [];
      try {
        const parsed: unknown = JSON.parse(hook.eventsJson);
        if (Array.isArray(parsed)) {
          events = parsed.filter((item): item is string => typeof item === "string");
        }
      } catch {
        return;
      }
      if (!events.includes(event)) return;

      let status = 0;
      try {
        const secret = await decryptSecret(hook.secretEncrypted);
        const signature = await signWebhookPayload(secret, timestamp, body);
        const response = await fetch(hook.url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-authforest-event": event,
            "x-authforest-signature": signature,
          },
          body,
        });
        status = response.status;
      } catch {
        status = 0;
      }

      await db
        .update(organizationWebhooks)
        .set({
          lastDeliveredAt: new Date().toISOString(),
          lastStatus: status,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(organizationWebhooks.id, hook.id))
        .run();
    }),
  );
}
