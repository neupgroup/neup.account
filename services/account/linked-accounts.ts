import { randomUUID } from "node:crypto";
import prisma, { Prisma } from "@neup/core/database/prisma";
import { logError } from "@/services/error-logger";

/*
::neup.documentation::bridge-linked-accounts-service
::title Bridge Linked Accounts Service

Stores third-party account-link callback payloads for later processing.

::public

Use this service to persist a linked-account callback payload together with the account that owns it and the account that initiated the connection.

::public end

::private

The service validates referenced accounts before inserting, stores the full callback payload in `tokenData`, and keeps request metadata in `moreDetails`.

::private end

::end
*/

type JsonRecord = Record<string, unknown>;

type StoreLinkedAccountInput = {
  platform: string;
  ownerId: string;
  connectedBy: string;
  tokenData: JsonRecord;
  moreDetails?: JsonRecord | null;
};

export type LinkedAccountSummary = {
  id: string;
  platform: string;
  createdOn: Date;
  ownerId: string;
  connectedBy: string;
  accountLabel: string | null;
};

export type LinkedAccountTokenRecord = {
  id: string;
  platform: string;
  createdOn: Date;
  ownerId: string;
  connectedBy: string;
  tokenData: JsonRecord;
};

type StoreLinkedAccountResult =
  | { success: true; id: string }
  | { success: false; status: number; error: string };

function toJsonb(value: unknown) {
  return Prisma.sql`CAST(${JSON.stringify(value)} AS JSONB)`;
}

function readJsonRecord(value: unknown): JsonRecord {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : {};
}

function readNestedString(value: unknown, path: string[]): string | null {
  let current: unknown = value;

  for (const key of path) {
    if (!current || typeof current !== "object" || Array.isArray(current)) {
      return null;
    }
    current = (current as JsonRecord)[key];
  }

  if (typeof current !== "string") return null;
  const trimmed = current.trim();
  return trimmed || null;
}

function extractLinkedAccountLabel(tokenData: unknown): string | null {
  const sources = [
    ["login"],
    ["username"],
    ["name"],
    ["email"],
    ["user", "login"],
    ["user", "name"],
    ["user", "email"],
    ["account", "login"],
    ["account", "name"],
    ["account", "email"],
    ["profile", "login"],
    ["profile", "name"],
    ["profile", "email"],
  ] as const;

  for (const source of sources) {
    const value = readNestedString(tokenData, [...source]);
    if (value) return value;
  }

  return null;
}

function extractOauthToken(tokenData: unknown): string | null {
  const sources = [
    ["access_token"],
    ["accessToken"],
    ["token"],
    ["oauth_token"],
    ["oauthToken"],
    ["data", "access_token"],
    ["data", "accessToken"],
    ["data", "token"],
    ["payload", "access_token"],
    ["payload", "accessToken"],
    ["payload", "token"],
    ["github", "access_token"],
    ["github", "accessToken"],
  ] as const;

  for (const source of sources) {
    const value = readNestedString(tokenData, [...source]);
    if (value) return value;
  }

  return null;
}

export async function storeLinkedAccount(
  input: StoreLinkedAccountInput,
): Promise<StoreLinkedAccountResult> {
  /**
   * ::neup.documentation::store-linked-account
   * ::function storeLinkedAccount(input)
   *
   * Persists one linked-account callback payload.
   *
   * ::public
   *
   * The payload is saved as-is in `tokenData`. Request and callback metadata may be saved in `moreDetails`.
   *
   * ::public end
   *
   * ::private
   *
   * Missing referenced accounts fail before insertion so the route can return a stable client error instead of a database constraint error.
   *
   * ::private end
   *
   * ::end
   */
  try {
    const [ownerAccount, connectedByAccount] = await Promise.all([
      prisma.account.findUnique({
        where: { id: input.ownerId },
        select: { id: true },
      }),
      prisma.account.findUnique({
        where: { id: input.connectedBy },
        select: { id: true },
      }),
    ]);

    if (!ownerAccount) {
      return {
        success: false,
        status: 404,
        error: "ownerId does not reference an existing account.",
      };
    }

    if (!connectedByAccount) {
      return {
        success: false,
        status: 404,
        error: "connectedBy does not reference an existing account.",
      };
    }

    const id = randomUUID();
    const rows = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      INSERT INTO "integrations" (
        "id",
        "platform",
        "created_on",
        "connected_by",
        "owner_id",
        "more_details",
        "token_data"
      )
      VALUES (
        ${id},
        ${input.platform},
        NOW(),
        ${input.connectedBy},
        ${input.ownerId},
        ${input.moreDetails ? toJsonb(input.moreDetails) : Prisma.sql`NULL`},
        ${toJsonb(input.tokenData)}
      )
      RETURNING "id"
    `);

    return { success: true, id: rows[0]?.id ?? id };
  } catch (error) {
    await logError(
      "database",
      error,
      `storeLinkedAccount:${input.platform}:${input.ownerId}:${input.connectedBy}`,
    );
    return {
      success: false,
      status: 500,
      error: "Failed to store linked account payload.",
    };
  }
}

export async function getLatestLinkedAccount(
  ownerId: string,
  platform: string,
): Promise<LinkedAccountSummary | null> {
  /**
   * ::neup.documentation::get-latest-linked-account
   * ::function getLatestLinkedAccount(ownerId, platform)
   *
   * Returns the most recent linked-account record for one owner and platform.
   *
   * ::public
   *
   * Use this to show current linked-account status in account-management UI.
   *
   * ::public end
   *
   * ::private
   *
   * The summary extracts a best-effort display label from the stored token payload and falls back to `null` when the callback has not yet captured profile identity data.
   *
   * ::private end
   *
   * ::end
   */
  try {
    const record = await prisma.integration.findFirst({
      where: { ownerId, platform },
      orderBy: { createdOn: "desc" },
      select: {
        id: true,
        platform: true,
        createdOn: true,
        ownerId: true,
        connectedBy: true,
        tokenData: true,
      },
    });

    if (!record) return null;

    return {
      id: record.id,
      platform: record.platform,
      createdOn: record.createdOn,
      ownerId: record.ownerId,
      connectedBy: record.connectedBy,
      accountLabel: extractLinkedAccountLabel(readJsonRecord(record.tokenData)),
    };
  } catch (error) {
    await logError(
      "database",
      error,
      `getLatestLinkedAccount:${ownerId}:${platform}`,
    );
    return null;
  }
}

export async function getLatestLinkedAccountTokenRecord(
  ownerId: string,
  platform: string,
): Promise<LinkedAccountTokenRecord | null> {
  /**
   * ::neup.documentation::get-latest-linked-account-token-record
   * ::function getLatestLinkedAccountTokenRecord(ownerId, platform)
   *
   * Returns the most recent linked-account record including its stored token payload.
   *
   * ::public
   *
   * Use this when a trusted server flow needs the raw stored callback token data instead of only display metadata.
   *
   * ::public end
   *
   * ::private
   *
   * The route layer remains responsible for validating the caller before using the stored token payload.
   *
   * ::private end
   *
   * ::end
   */
  try {
    const record = await prisma.integration.findFirst({
      where: { ownerId, platform },
      orderBy: { createdOn: "desc" },
      select: {
        id: true,
        platform: true,
        createdOn: true,
        ownerId: true,
        connectedBy: true,
        tokenData: true,
      },
    });

    if (!record) return null;

    return {
      id: record.id,
      platform: record.platform,
      createdOn: record.createdOn,
      ownerId: record.ownerId,
      connectedBy: record.connectedBy,
      tokenData: readJsonRecord(record.tokenData),
    };
  } catch (error) {
    await logError(
      "database",
      error,
      `getLatestLinkedAccountTokenRecord:${ownerId}:${platform}`,
    );
    return null;
  }
}

export async function getLatestLinkedAccountOauthToken(
  ownerId: string,
  platform: string,
): Promise<string | null> {
  /**
   * ::neup.documentation::get-latest-linked-account-oauth-token
   * ::function getLatestLinkedAccountOauthToken(ownerId, platform)
   *
   * Returns the latest stored OAuth access token for one linked-account platform.
   *
   * ::public
   *
   * Use this for trusted server-to-server handoff flows that need the stored third-party access token for the authenticated account owner.
   *
   * ::public end
   *
   * ::private
   *
   * Token extraction is best-effort across common callback shapes and returns `null` when no known access-token field is present.
   *
   * ::private end
   *
   * ::end
   */
  const record = await getLatestLinkedAccountTokenRecord(ownerId, platform);
  return record ? extractOauthToken(record.tokenData) : null;
}
