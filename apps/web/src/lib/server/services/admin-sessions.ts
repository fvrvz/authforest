import { and, desc, eq, gt, isNull, or, sql } from "drizzle-orm";
import { db } from "void/db";
import { oauthClients, organizationClients, refreshTokens, users } from "@schema";
import { revokeAccessToken } from "#server/auth-state";

export type AdminActiveSessionSummary = {
  jti: string;
  familyId: string | null;
  userId: string;
  username: string;
  email: string;
  clientId: string;
  clientName: string;
  scope: string;
  issuedAt: string;
  expiresAt: string;
  authTime: string | null;
};

export type SessionServiceResult =
  | { readonly ok: true; readonly message: string; readonly revokedCount: number }
  | { readonly ok: false; readonly status: 400 | 404; readonly error: string };

export type AdminActiveSessionsPage = {
  sessions: AdminActiveSessionSummary[];
  total: number;
  page: number;
  pageSize: number;
  clients: { clientId: string; clientName: string }[];
};

const MAX_ACTIVE_SESSIONS_LIMIT = 100;
const DEFAULT_SESSIONS_PAGE_SIZE = 25;

export async function listActiveOrganizationSessionsPage(
  organizationId: string,
  options: {
    page?: number;
    pageSize?: number;
    q?: string;
    clientId?: string;
    nowMs?: number;
  } = {},
): Promise<AdminActiveSessionsPage> {
  const pageSize = Math.max(
    1,
    Math.min(options.pageSize ?? DEFAULT_SESSIONS_PAGE_SIZE, MAX_ACTIVE_SESSIONS_LIMIT),
  );
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const offset = (page - 1) * pageSize;
  const nowIso = new Date(options.nowMs ?? Date.now()).toISOString();
  const q = options.q?.trim();
  const clientId = options.clientId?.trim();

  const conditions = [
    eq(organizationClients.organizationId, organizationId),
    isNull(refreshTokens.revokedAt),
    isNull(refreshTokens.consumedAt),
    gt(refreshTokens.expiresAt, nowIso),
  ];
  if (clientId) {
    conditions.push(eq(refreshTokens.clientId, clientId));
  }
  if (q) {
    const pattern = `%${q}%`;
    const searchCond = or(
      sql`LOWER(${users.username}) LIKE LOWER(${pattern})`,
      sql`LOWER(${users.email}) LIKE LOWER(${pattern})`,
      sql`LOWER(${oauthClients.clientName}) LIKE LOWER(${pattern})`,
      sql`LOWER(${refreshTokens.clientId}) LIKE LOWER(${pattern})`,
      sql`LOWER(${refreshTokens.scope}) LIKE LOWER(${pattern})`,
    );
    if (searchCond) conditions.push(searchCond);
  }
  const whereClause = and(...conditions);

  const [sessions, countRow, clients] = await Promise.all([
    db
      .select({
        jti: refreshTokens.jti,
        familyId: refreshTokens.familyId,
        userId: refreshTokens.userId,
        username: users.username,
        email: users.email,
        clientId: refreshTokens.clientId,
        clientName: oauthClients.clientName,
        scope: refreshTokens.scope,
        issuedAt: refreshTokens.issuedAt,
        expiresAt: refreshTokens.expiresAt,
        authTime: refreshTokens.authTime,
      })
      .from(refreshTokens)
      .innerJoin(organizationClients, eq(refreshTokens.clientId, organizationClients.clientId))
      .innerJoin(oauthClients, eq(refreshTokens.clientId, oauthClients.clientId))
      .innerJoin(users, eq(refreshTokens.userId, users.id))
      .where(whereClause)
      .orderBy(desc(refreshTokens.issuedAt))
      .limit(pageSize)
      .offset(offset),
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(refreshTokens)
      .innerJoin(organizationClients, eq(refreshTokens.clientId, organizationClients.clientId))
      .innerJoin(oauthClients, eq(refreshTokens.clientId, oauthClients.clientId))
      .innerJoin(users, eq(refreshTokens.userId, users.id))
      .where(whereClause)
      .get(),
    db
      .select({
        clientId: oauthClients.clientId,
        clientName: oauthClients.clientName,
      })
      .from(oauthClients)
      .innerJoin(organizationClients, eq(organizationClients.clientId, oauthClients.clientId))
      .where(eq(organizationClients.organizationId, organizationId))
      .orderBy(oauthClients.clientName),
  ]);

  return {
    sessions,
    total: countRow?.count ?? 0,
    page,
    pageSize,
    clients,
  };
}

export async function listActiveOrganizationSessions(
  organizationId: string,
  limit = MAX_ACTIVE_SESSIONS_LIMIT,
  nowMs = Date.now(),
): Promise<AdminActiveSessionSummary[]> {
  const safeLimit = Math.max(1, Math.min(limit, MAX_ACTIVE_SESSIONS_LIMIT));
  const nowIso = new Date(nowMs).toISOString();

  return db
    .select({
      jti: refreshTokens.jti,
      familyId: refreshTokens.familyId,
      userId: refreshTokens.userId,
      username: users.username,
      email: users.email,
      clientId: refreshTokens.clientId,
      clientName: oauthClients.clientName,
      scope: refreshTokens.scope,
      issuedAt: refreshTokens.issuedAt,
      expiresAt: refreshTokens.expiresAt,
      authTime: refreshTokens.authTime,
    })
    .from(refreshTokens)
    .innerJoin(organizationClients, eq(refreshTokens.clientId, organizationClients.clientId))
    .innerJoin(oauthClients, eq(refreshTokens.clientId, oauthClients.clientId))
    .innerJoin(users, eq(refreshTokens.userId, users.id))
    .where(
      and(
        eq(organizationClients.organizationId, organizationId),
        isNull(refreshTokens.revokedAt),
        isNull(refreshTokens.consumedAt),
        gt(refreshTokens.expiresAt, nowIso),
      ),
    )
    .orderBy(desc(refreshTokens.issuedAt))
    .limit(safeLimit);
}

export async function countActiveOrganizationSessions(
  organizationId: string,
  nowMs = Date.now(),
): Promise<number> {
  const nowIso = new Date(nowMs).toISOString();
  const row = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(refreshTokens)
    .innerJoin(organizationClients, eq(refreshTokens.clientId, organizationClients.clientId))
    .where(
      and(
        eq(organizationClients.organizationId, organizationId),
        isNull(refreshTokens.revokedAt),
        isNull(refreshTokens.consumedAt),
        gt(refreshTokens.expiresAt, nowIso),
      ),
    )
    .get();
  return row?.count ?? 0;
}

export async function revokeOrganizationSession(
  organizationId: string,
  jti: string,
  nowMs = Date.now(),
): Promise<SessionServiceResult> {
  const token = await db
    .select({
      jti: refreshTokens.jti,
      familyId: refreshTokens.familyId,
      clientId: refreshTokens.clientId,
      accessTokenId: refreshTokens.accessTokenId,
      issuedAt: refreshTokens.issuedAt,
      expiresAt: refreshTokens.expiresAt,
    })
    .from(refreshTokens)
    .innerJoin(organizationClients, eq(refreshTokens.clientId, organizationClients.clientId))
    .where(
      and(
        eq(organizationClients.organizationId, organizationId),
        eq(refreshTokens.jti, jti),
        isNull(refreshTokens.revokedAt),
      ),
    )
    .get();

  if (!token) {
    return { ok: false, status: 404, error: "Active session not found in this organization." };
  }

  const nowIso = new Date(nowMs).toISOString();
  const targetCondition = token.familyId
    ? or(eq(refreshTokens.jti, token.jti), eq(refreshTokens.familyId, token.familyId))
    : eq(refreshTokens.jti, token.jti);

  const revokedRows = await db
    .update(refreshTokens)
    .set({ revokedAt: nowIso })
    .where(
      and(
        eq(refreshTokens.clientId, token.clientId),
        isNull(refreshTokens.revokedAt),
        targetCondition,
      ),
    )
    .returning({ jti: refreshTokens.jti });

  const issuedAtMs = Date.parse(token.issuedAt);
  const expiresAtMs = Date.parse(token.expiresAt);
  if (token.accessTokenId && Number.isFinite(expiresAtMs) && expiresAtMs > nowMs) {
    await revokeAccessToken(
      token.accessTokenId,
      Number.isFinite(issuedAtMs) ? issuedAtMs : nowMs,
      expiresAtMs,
    );
  }

  return {
    ok: true,
    revokedCount: revokedRows.length,
    message: revokedRows.length === 1 ? "Session revoked." : `${revokedRows.length} session tokens revoked.`,
  };
}

export async function revokeOrganizationUserSessions(
  organizationId: string,
  userId: string,
  nowMs = Date.now(),
): Promise<SessionServiceResult> {
  const nowIso = new Date(nowMs).toISOString();
  const activeTokens = await db
    .select({
      jti: refreshTokens.jti,
      clientId: refreshTokens.clientId,
      accessTokenId: refreshTokens.accessTokenId,
      issuedAt: refreshTokens.issuedAt,
      expiresAt: refreshTokens.expiresAt,
    })
    .from(refreshTokens)
    .innerJoin(organizationClients, eq(refreshTokens.clientId, organizationClients.clientId))
    .where(
      and(
        eq(organizationClients.organizationId, organizationId),
        eq(refreshTokens.userId, userId),
        isNull(refreshTokens.revokedAt),
      ),
    );

  if (activeTokens.length === 0) {
    return { ok: false, status: 404, error: "No active sessions found for that user." };
  }

  const orgClientIds = [...new Set(activeTokens.map((t) => t.clientId))];
  let revokedCount = 0;
  for (const clientId of orgClientIds) {
    const updated = await db
      .update(refreshTokens)
      .set({ revokedAt: nowIso })
      .where(
        and(
          eq(refreshTokens.clientId, clientId),
          eq(refreshTokens.userId, userId),
          isNull(refreshTokens.revokedAt),
        ),
      )
      .returning({ jti: refreshTokens.jti });
    revokedCount += updated.length;
  }

  for (const token of activeTokens) {
    const issuedAtMs = Date.parse(token.issuedAt);
    const expiresAtMs = Date.parse(token.expiresAt);
    if (token.accessTokenId && Number.isFinite(expiresAtMs) && expiresAtMs > nowMs) {
      await revokeAccessToken(
        token.accessTokenId,
        Number.isFinite(issuedAtMs) ? issuedAtMs : nowMs,
        expiresAtMs,
      );
    }
  }

  return {
    ok: true,
    revokedCount,
    message: `Revoked ${revokedCount} session${revokedCount === 1 ? "" : "s"} for this user.`,
  };
}

export async function revokeOrganizationClientSessions(
  organizationId: string,
  clientId: string,
  nowMs = Date.now(),
): Promise<SessionServiceResult> {
  const client = await db
    .select({ clientId: organizationClients.clientId })
    .from(organizationClients)
    .where(
      and(
        eq(organizationClients.organizationId, organizationId),
        eq(organizationClients.clientId, clientId),
      ),
    )
    .get();

  if (!client) {
    return { ok: false, status: 404, error: "Application not found in this organization." };
  }

  const nowIso = new Date(nowMs).toISOString();
  const activeTokens = await db
    .select({
      jti: refreshTokens.jti,
      accessTokenId: refreshTokens.accessTokenId,
      issuedAt: refreshTokens.issuedAt,
      expiresAt: refreshTokens.expiresAt,
    })
    .from(refreshTokens)
    .where(and(eq(refreshTokens.clientId, clientId), isNull(refreshTokens.revokedAt)));

  if (activeTokens.length === 0) {
    return { ok: true, revokedCount: 0, message: "No active sessions to revoke for this application." };
  }

  const updated = await db
    .update(refreshTokens)
    .set({ revokedAt: nowIso })
    .where(and(eq(refreshTokens.clientId, clientId), isNull(refreshTokens.revokedAt)))
    .returning({ jti: refreshTokens.jti });

  for (const token of activeTokens) {
    const issuedAtMs = Date.parse(token.issuedAt);
    const expiresAtMs = Date.parse(token.expiresAt);
    if (token.accessTokenId && Number.isFinite(expiresAtMs) && expiresAtMs > nowMs) {
      await revokeAccessToken(
        token.accessTokenId,
        Number.isFinite(issuedAtMs) ? issuedAtMs : nowMs,
        expiresAtMs,
      );
    }
  }

  return {
    ok: true,
    revokedCount: updated.length,
    message: `Revoked ${updated.length} session${updated.length === 1 ? "" : "s"} for this application.`,
  };
}
