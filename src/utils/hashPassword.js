import crypto from "node:crypto";

const SCRYPT_CONFIG = {
  N: 16384,
  r: 16,
  p: 1,
  dkLen: 64,
};

/**
 * Produces a Better Auth compatible scrypt hash (`saltHex:derivedKeyHex`).
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const normalized = password.normalize("NFKC");
  const derivedKey = crypto
    .scryptSync(normalized, salt, SCRYPT_CONFIG.dkLen, {
      N: SCRYPT_CONFIG.N,
      r: SCRYPT_CONFIG.r,
      p: SCRYPT_CONFIG.p,
      maxmem: 128 * SCRYPT_CONFIG.N * SCRYPT_CONFIG.r * 2,
    })
    .toString("hex");

  return `${salt}:${derivedKey}`;
}
