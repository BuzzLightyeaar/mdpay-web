import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { fail, ok, serverError, validOrigin } from "@/lib/api";
import { generateKey } from "@/lib/merchant";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return fail("Нэвтэрнэ үү", 401);
  const rec = await db.merchant_keys.findUnique({
    where: { account_id: user.account_id },
  });
  return ok({
    exists: !!rec,
    prefix: rec?.key_prefix ?? null,
    createdAt: rec?.created_at ?? null,
    lastUsedAt: rec?.last_used_at ?? null,
  });
}

// Үүсгэх эсвэл шинээр солих. Key зөвхөн энэ хариунд нэг удаа харагдана.
export async function POST(req: NextRequest) {
  if (!validOrigin(req))
    return fail("Хүсэлтийн эх сурвалж баталгаажаагүй", 403);
  const user = await getCurrentUser();
  if (!user) return fail("Нэвтэрнэ үү", 401);
  try {
    const { key, hash, prefix } = generateKey();
    await db.merchant_keys.upsert({
      where: { account_id: user.account_id },
      create: {
        account_id: user.account_id,
        key_hash: hash,
        key_prefix: prefix,
      },
      update: {
        key_hash: hash,
        key_prefix: prefix,
        created_at: new Date(),
        last_used_at: null,
      },
    });
    return ok({ key, prefix }, 201);
  } catch (e) {
    return serverError("Key үүсгэхэд алдаа гарлаа", e);
  }
}
