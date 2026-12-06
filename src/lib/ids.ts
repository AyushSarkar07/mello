import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHmac } from "node:crypto";

const ALPHABET = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Unguessable public slug: 16 chars from a 57-char alphabet (~93 bits). */
export function newSlug(length = 16): string {
  const bytes = randomBytes(length * 2);
  let out = "";
  for (let i = 0; i < bytes.length && out.length < length; i++) {
    const b = bytes[i];
    if (b < ALPHABET.length * 4) out += ALPHABET[b % ALPHABET.length];
  }
  return out;
}

export function newId(): string {
  return randomUUID();
}

/** Secret the creator's browser keeps to edit a gift. */
export function newEditToken(): string {
  return randomBytes(24).toString("base64url");
}

/**
 * Passcodes are answers people remember ("the name of your first dog"), typed on phones that
 * capitalise on their own. So capitals and extra spaces don't matter: "Bruno", "bruno " and
 * "BRUNO" are the same passcode.
 */
export function normalizePasscode(passcode: string): string {
  return passcode.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function hashPasscode(passcode: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(normalizePasscode(passcode), salt, 32);
  return `scrypt$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

export function verifyPasscode(passcode: string, stored: string): boolean {
  const [scheme, saltB64, hashB64] = stored.split("$");
  if (scheme !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64url");
  const matches = (candidate: string) => {
    const actual = scryptSync(candidate, Buffer.from(saltB64, "base64url"), expected.length);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  };
  // New passcodes are stored normalised. Ones set before this change were stored exactly as
  // typed (trimmed), so those still open with the original spelling.
  return matches(normalizePasscode(passcode)) || matches(passcode.trim());
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

function appSecret(): string {
  const s = process.env.APP_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("APP_SECRET must be set (16+ characters) in production.");
  }
  return "dev-only-secret-change-me-please";
}

/**
 * Key for viewing one photo in the studio. Derived from the edit token, so it never
 * reveals the token itself and only opens that single photo (it can't edit anything).
 */
export function photoViewKey(photoId: string, editToken: string): string {
  return createHmac("sha256", appSecret()).update(`photo:${photoId}:${editToken}`).digest("base64url").slice(0, 32);
}

/**
 * A one-way, keyed hash of the request's network address. Used only to count how many gifts
 * one source starts per hour; the address itself is never stored.
 */
export function creatorKeyFor(req: Request): string {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
  return createHmac("sha256", appSecret()).update(`creator:${ip}`).digest("base64url").slice(0, 24);
}

/** Signed value for the recipient's unlock cookie, tied to the current passcode hash. */
export function unlockSignature(slug: string, passcodeHash: string): string {
  return createHmac("sha256", appSecret()).update(`${slug}:${passcodeHash}`).digest("base64url");
}
