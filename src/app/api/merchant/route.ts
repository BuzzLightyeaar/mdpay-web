import { NextRequest } from "next/server";
import { z } from "zod";
import QRCode from "qrcode";
import type { qr_codes } from "@prisma/client";
import { db } from "@/lib/db";
import { fail, ok, messageFrom, serverError, toAmount } from "@/lib/api";
import { TransferError } from "@/lib/transfer";
import { appBaseUrl, createInvoice } from "@/lib/invoice-create";
import { merchantFromRequest } from "@/lib/merchant";

const schema = z.object({
  amount: z.union([z.string(), z.number()]).transform((v) => String(v)),
  description: z.string().trim().max(200).optional(),
  reference: z.string().trim().max(100).optional(),
});

async function toResponse(inv: qr_codes) {
  const payUrl = inv.qr_text ?? "";
  return {
    invoice_id: inv.qr_id.toString(),
    amount: inv.amount ? inv.amount.toFixed(0) : "0",
    currency: "MNT",
    description: inv.description ?? "",
    reference: inv.reference ?? null,
    status: inv.status ?? "PENDING",
    expires_at: inv.expires_at ? inv.expires_at.toISOString() : null,
    payment_url: payUrl, // манай төлбөрийн хуудас
    qr_code: await QRCode.toDataURL(payUrl, { width: 400, margin: 2 }), // data:image/png;base64,...
  };
}

export async function POST(req: NextRequest) {
  const merchantId = await merchantFromRequest(req);
  if (merchantId === null) return fail("API key буруу байна", 401);

  try {
    const input = schema.parse(await req.json().catch(() => ({})));
    const amount = toAmount(input.amount);
    if (amount === null)
      return fail("amount буруу байна (бүхэл тоо, 1-ээс их)", 400);

    // Ижил reference-тэй төлөгдөөгүй нэхэмжлэл байвал дахин үүсгэхгүй
    if (input.reference) {
      const existing = await db.qr_codes.findFirst({
        where: {
          account_id: merchantId,
          reference: input.reference,
          status: "PENDING",
          expires_at: { gt: new Date() },
        },
      });
      if (existing) return ok(await toResponse(existing));
    }

    const created = await createInvoice({
      userId: merchantId,
      amount,
      description: input.description,
      baseUrl: appBaseUrl(req),
    });
    const inv = input.reference
      ? await db.qr_codes.update({
          where: { qr_id: created.qr_id },
          data: { reference: input.reference },
        })
      : created;
    return ok(await toResponse(inv), 201);
  } catch (e) {
    if (e instanceof TransferError) return fail(e.message, e.status);
    if (e instanceof z.ZodError) return fail(messageFrom(e), 400);
    return serverError("Нэхэмжлэл үүсгэхэд алдаа гарлаа", e);
  }
}

export async function GET(req: NextRequest) {
  const merchantId = await merchantFromRequest(req);
  if (merchantId === null) return fail("API key буруу байна", 401);

  const id = req.nextUrl.searchParams.get("invoice_id") ?? "";
  if (!/^\d{1,18}$/.test(id)) return fail("invoice_id буруу байна", 400);

  const inv = await db.qr_codes.findFirst({
    where: { qr_id: BigInt(id), account_id: merchantId },
  });
  if (!inv) return fail("Нэхэмжлэл олдсонгүй", 404);

  const expired =
    inv.status === "PENDING" &&
    !!inv.expires_at &&
    inv.expires_at.getTime() <= Date.now();
  return ok({
    invoice_id: inv.qr_id.toString(),
    status: expired ? "EXPIRED" : (inv.status ?? "PENDING"),
    paid: inv.status === "PAID",
    paid_at: inv.paid_at ? inv.paid_at.toISOString() : null,
    reference: inv.reference ?? null,
  });
}
