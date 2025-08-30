import type { VercelRequest, VercelResponse } from "@vercel/node";
import { supa } from "../../lib/supabase";
import { qstash } from "../../lib/qstash";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).end("Method Not Allowed");

  try {
    const body = (typeof req.body === "string" ? JSON.parse(req.body) : req.body) as any;
    const paymentId = body?.data?.id || (req.query["id"] as string | undefined);
    if (!paymentId) return res.status(400).json({ ok: false, message: "sin payment id" });

    // DEMO si no hay MP_ACCESS_TOKEN
    if (!process.env.MP_ACCESS_TOKEN) {
      const orderId = String(req.query["external_reference"] || req.query["order_id"] || "");
      if (!orderId) return res.status(400).json({ ok: false, message: "falta order_id (demo)" });
      await supa.from("orders").update({ status: "paid", provider_payment_id: String(paymentId) }).eq("id", orderId).execute();
      await qstash.publishJSON({ url: `${process.env.BACKEND_BASE_URL}/api/orders/fulfill`, body: { order_id: orderId } });
      return res.status(200).json({ ok: true, demo: true });
    }

    const r = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
      headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}` }
    });
    if (!r.ok) return res.status(400).json({ ok: false, message: "MP error", detail: await r.text() });
    const payment: any = await r.json();

    let orderId: string | undefined = payment.external_reference || undefined;
    if (!orderId) {
      const { data: match } = await supa.from<{ id: string }[]>("orders")
        .select("id")
        .eq("provider_payment_id", String(paymentId))
        .execute();
      orderId = match?.[0]?.id;
    }
    if (!orderId) return res.status(400).json({ ok: false, message: "no se pudo mapear order" });

    if (payment.status === "approved") {
      await supa.from("orders").update({
        status: "paid", provider_payment_id: String(paymentId)
      }).eq("id", orderId).execute();

      await qstash.publishJSON({
        url: `${process.env.BACKEND_BASE_URL}/api/orders/fulfill`,
        body: { order_id: orderId }
      });
      return res.status(200).json({ ok: true });
    } else {
      await supa.from("orders").update({ status: payment.status || "failed" }).eq("id", orderId).execute();
      return res.status(200).json({ ok: true, status: payment.status });
    }
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ ok: false, message: "error", detail: e?.message || String(e) });
  }
}
