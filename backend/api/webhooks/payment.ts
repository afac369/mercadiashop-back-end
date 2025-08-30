import type { VercelRequest, VercelResponse } from "@vercel/node";
import { supa } from "../../lib/supabase";
import { qstash } from "../../lib/qstash";

/**
 * Webhook de pago (ejemplo Mercado Pago).
 * - Verifica el pago (pull a la API del PSP).
 * - Si "approved": marca orden "paid" y publica fulfillment a QStash.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).end("Method Not Allowed");

  try {
    const { data } = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const paymentId = data?.id || req.query["id"];
    if (!paymentId) return res.status(400).json({ ok: false, message: "sin payment id" });

    // Si no configuraste MP aún: DEMO → marca pagado y encola fulfillment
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
    if (!r.ok) {
      const t = await r.text();
      return res.status(400).json({ ok: false, message: "MP error", detail: t });
    }
    const payment = await r.json();

    const externalRef = payment.external_reference;
    let orderId = externalRef as string;

    if (!orderId) {
      const { data: match } = await supa.from("orders").select("id").eq("provider_payment_id", String(paymentId)).execute();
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
    return res.status(500).json({ ok: false, message: "error", detail: e.message });
  }
}
