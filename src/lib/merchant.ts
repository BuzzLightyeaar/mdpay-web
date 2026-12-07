import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "crypto";
import { db } from "@/lib/db";

export const hashKey = (k: string) =>
  createHash("sha256").update(k).digest("hex");

// Шифрлэлтийн түлхүүр. MERCHANT_KEY_SECRET байвал түүнийг, үгүй бол AUTH_SECRET-ийг ашиглана.
const encKey = () => {
  const s = process.env.MERCHANT_KEY_SECRET || process.env.AUTH_SECRET;
  if (!s || s.length < 32)
    throw new Error("AUTH_SECRET must be set to >= 32 characters");
  return createHash("sha256")
    .update("merchant-key:" + s)
    .digest();
};

export function encryptKey(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", encKey(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data]
    .map((b) => b.toString("base64url"))
    .join(".");
}

export function decryptKey(enc: string): string | null {
  try {
    const [iv, tag, data] = enc
      .split(".")
      .map((p) => Buffer.from(p, "base64url"));
    const d = createDecipheriv("aes-256-gcm", encKey(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export function generateKey() {
  const key = "mdp_live_" + randomBytes(24).toString("base64url");
  return {
    key,
    hash: hashKey(key),
    prefix: key.slice(0, 13),
    enc: encryptKey(key),
  };
}

export async function merchantFromRequest(
  req: Request,
): Promise<number | null> {
  const h = req.headers.get("authorization") ?? "";
  const key = h.startsWith("Bearer ")
    ? h.slice(7).trim()
    : (req.headers.get("x-api-key") ?? "").trim();
  if (!key.startsWith("mdp_live_") || key.length > 100) return null;
  const rec = await db.merchant_keys.findUnique({
    where: { key_hash: hashKey(key) },
  });
  if (!rec) return null;
  await db.merchant_keys.update({
    where: { id: rec.id },
    data: { last_used_at: new Date() },
  });
  return rec.account_id;
}
