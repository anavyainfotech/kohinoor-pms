import { createCipheriv, randomBytes } from "node:crypto";

/** @param {string} idNumber @param {string} bookingId @param {string} idType */
export function encryptGuestId(idNumber, bookingId, idType) {
  const key = Buffer.from(process.env.KYC_ENCRYPTION_KEY ?? "", "base64");
  if (key.length !== 32) throw new Error("KYC_ENCRYPTION_KEY must contain 32 base64-encoded bytes.");

  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  const suffix = idNumber.replace(/[^a-z\d]/gi, "").slice(-4);
  cipher.setAAD(Buffer.from(JSON.stringify([bookingId, idType, suffix])));
  const ciphertext = Buffer.concat([cipher.update(idNumber, "utf8"), cipher.final()]);
  return ["v1", nonce.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url"), suffix].join(":");
}
