import crypto from "crypto";
import prisma from "@neup/core/database/prisma";

export const grantPlatforms = [
  "web",
  "android",
  "ios",
  "macos",
  "windows",
] as const;
export type GrantContext = {
  app: string;
  platform: string;
  authorizesTo: string;
  state: string;
  challenge: string;
};
export type ProofGrantInput = Partial<GrantContext> & {
  tempcode?: string;
  proof?: string;
};
const contextKeys = [
  "app",
  "platform",
  "authorizesTo",
  "state",
  "challenge",
] as const;

export function parseGrantContext(input: unknown): GrantContext | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const value = input as Record<string, unknown>;
  if (
    contextKeys.some(
      (key) =>
        typeof value[key] !== "string" ||
        !value[key] ||
        (value[key] as string).length > 2048,
    )
  )
    return null;
  const context = value as GrantContext;
  if (context.app !== context.app.trim().toLowerCase()) return null;
  if (!(grantPlatforms as readonly string[]).includes(context.platform))
    return null;
  // SHA-256 encoded as unpadded base64url (32 bytes, 43 characters).
  if (
    !/^[A-Za-z0-9_-]{43}@base/.test(context.challenge) ||
    Buffer.from(context.challenge, "base64url").toString("base64url") !==
      context.challenge
  )
    return null;
  return Object.fromEntries(
    contextKeys.map((key) => [key, context[key]]),
  ) as GrantContext;
}

export async function isRegisteredProofGrantCallback(context: GrantContext) {
  // Existing callback registrations remain usable; new registrations can bind a platform in details.
  const records = await prisma.applicationBridge.findMany({
    where: {
      appId: context.app,
      type: { in: ["authorizesTo", "authenticatesTo"] },
      value: context.authorizesTo,
    },
    select: { type: true, details: true },
  });
  return records.some((record) => {
    const details = record.details as { platform?: unknown } | null;
    return (
      details?.platform === context.platform ||
      (record.type === "authenticatesTo" && !details?.platform)
    );
  });
}

/** Creates the one-time database record used by the proof exchange. */
export async function createProofGrant(
  context: GrantContext,
  accountId: string,
): Promise<string> {
  const tempcode = crypto.randomBytes(32).toString("base64url");
  await prisma.authnRequest.create({
    data: {
      id: crypto.createHash("sha256").update(tempcode).digest("hex"),
      type: "proof_grant",
      status: "pending",
      data: context,
      accountId,
      expiresAt: new Date(Date.now() + 5 * 60_000),
    },
  });
  return tempcode;
}

export async function consumeProofGrant(input: ProofGrantInput) {
  const context = parseGrantContext(input);
  if (
    !context ||
    typeof input.tempcode !== "string" ||
    !/^[A-Za-z0-9_-]{43}@base/.test(input.tempcode) ||
    typeof input.proof !== "string" ||
    !/^[A-Za-z0-9._~-]{43,128}@base/.test(input.proof)
  )
    return null;
  const id = crypto.createHash("sha256").update(input.tempcode).digest("hex");
  const request = await prisma.authnRequest.findUnique({ where: { id } });
  if (
    !request ||
    request.type !== "proof_grant" ||
    request.status !== "pending" ||
    !request.accountId ||
    request.expiresAt <= new Date()
  )
    return null;
  const stored = parseGrantContext(request.data);
  if (!stored || contextKeys.some((key) => stored[key] !== context[key]))
    return null;
  const actual = crypto
    .createHash("sha256")
    .update(input.proof, "ascii")
    .digest();
  if (
    !crypto.timingSafeEqual(actual, Buffer.from(stored.challenge, "base64url"))
  )
    return null;
  if (!(await isRegisteredProofGrantCallback(stored))) return null;
  // Only a correct proof can consume the code. Concurrent exchanges have one winner.
  const consumed = await prisma.authnRequest.updateMany({
    where: {
      id,
      type: "proof_grant",
      status: "pending",
      expiresAt: { gt: new Date() },
    },
    data: { status: "used" },
  });
  return consumed.count === 1 ? request : null;
}
