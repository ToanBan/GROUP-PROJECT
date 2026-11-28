import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

type EncryptedInvitationToken = {
  ciphertext: string;
  iv: string;
  authTag: string;
};

export function createInvitationToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function invitationTokenHashesMatch(left: string, right: string): boolean {
  const leftHash = Buffer.from(left, "hex");
  const rightHash = Buffer.from(right, "hex");
  return leftHash.length === rightHash.length && timingSafeEqual(leftHash, rightHash);
}

export function encryptInvitationToken(token: string, keyBase64: string): EncryptedInvitationToken {
  const key = Buffer.from(keyBase64, "base64");
  if (key.length !== 32) {
    throw new Error("Invitation token encryption key must decode to 32 bytes");
  }

  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);

  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
  };
}

export function decryptInvitationToken(
  encrypted: EncryptedInvitationToken,
  keyBase64: string,
): string {
  const key = Buffer.from(keyBase64, "base64");
  if (key.length !== 32) {
    throw new Error("Invitation token encryption key must decode to 32 bytes");
  }

  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(encrypted.iv, "base64"));
  decipher.setAuthTag(Buffer.from(encrypted.authTag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted.ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
