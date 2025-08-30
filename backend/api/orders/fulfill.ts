import type { VercelRequest, VercelResponse } from "@vercel/node";
import { receiver } from "../../lib/qstash";
import { supa } from "../../lib/supabase";
import { sendOrderEmail } from "../../lib/email";

/**
 * Endpoint protegido por firma de QStash.
 * Recibe { order_id }, simula pedido a proveedor, crea fulfillment y envía email.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).end("Method Not Allowed");

  try {
    const signature = (req.headers["upstash-signature"] || req.headers["Upstash-Signature"]) as string;
    const url = `${process.env.BACKEND_BASE_URL}/api/orders/fulfill`;

    const rawBody = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
    await receiver.verify({ signature, body: rawBody, url });

    const { order_id } = JSON.parse(rawBody);
    if (!order_id) return res.status(400).json({ ok: false, message: "order_id requerido" });

    // 1) Llamada a proveedor (simulada)
    const tracking = `TRK-${String(order_id).slice(0, 6).toUpperCase()}`;

    // 2) Guarda fulfillment
    await supa.from("fulfillments").insert({
      order_id,
      status: "processing",
      tracking,
      provider_response: { ok: true }
    }).execute();

    // 3) Email al cliente (si hay email)
    const { data: ord } = await supa.from("orders").select("email,total_cents").eq("id", order_id).execute();
    const email = ord?.[0]?.email;
    const total = ord?.[0]?.total_cents ?? 0;
    if (email) {
      await sendOrderEmail({ to: email, orderId: order_id, totalCents: total });
    }

    return res.status(200).json({ ok: true, tracking });
  } catch (e: any) {
    console.error("fulfill error", e);
    return res.status(401).json({ ok: false, message: "verification failed or error", detail: e.message });
  }
}
