import "server-only";
import crypto from "node:crypto";

const ENCRYPTION_KEY = process.env.NEXT_PUBLIC_TOTP_ENCRYPTION_KEY;
if (!ENCRYPTION_KEY || ENCRYPTION_KEY.length < 64) {
  throw new Error(
    "A 32-byte (64-character hex) NEXT_PUBLIC_TOTP_ENCRYPTION_KEY must be set in .env",
  );
}
const encryptionKey = ENCRYPTION_KEY as string;

/** Encrypts a TOTP secret for storage with AES-GCM. */
export async function encryptTotpSecret(text: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    Buffer.from(encryptionKey, "hex") as BufferSource,
    { name: "AES-GCM" },
    false,
    ["encrypt"],
  );
  const iv = crypto.randomBytes(12);
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    new TextEncoder().encode(text) as BufferSource,
  );
  return `${iv.toString("hex")}:${Buffer.from(encrypted).toString("hex")}`;
}

/** Decrypts a stored TOTP secret for server-side verification. */
export async function decryptTotpSecret(
  encryptedText: string,
): Promise<string> {
  const [ivHex, encryptedHex] = encryptedText.split(":");
  if (!ivHex || !encryptedHex) throw new Error("Invalid encrypted text format");
  const key = await crypto.subtle.importKey(
    "raw",
    Buffer.from(encryptionKey, "hex") as BufferSource,
    { name: "AES-GCM" },
    false,
    ["decrypt"],
  );
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: Buffer.from(ivHex, "hex") as BufferSource },
    key,
    Buffer.from(encryptedHex, "hex") as BufferSource,
  );
  return new TextDecoder().decode(decrypted);
}
