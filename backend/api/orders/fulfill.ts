import { receiver } from "../../lib/qstash.js";
import { supa } from "../../lib/supabase.js";
import { sendOrderEmail } from "../../lib/email.js";

type OrderEmailRow = { email: string | null; total_cents: number | null };

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") return res.status(405).end("Method Not Allowed");

  try {
    // Verificación QStash (si tienes claves). Si no, omite verificación en local:
    const signature = (req.headers["upstash-signature"] || req.headers["Upstash-Signature"]) as string | undefined;
    const url = `${process.env.BACKEND_BASE_URL}/api/orders/fulfill`;
    const rawBody = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
    if (signature && receiver) { await receiver.verify({ signature, body: rawBody, url }); }

    const body = JSON.parse(rawBody) as { order_id?: string };
    const order_id = body.order_id;
    if (!order_id) return res.status(400).json({ ok: false, message: "order_id requerido" });

    const tracking = `TRK-${order_id.slice(0, 6).toUpperCase()}`;

    await supa.from("fulfillments").insert({
      order_id, status: "processing", tracking, provider_response: { ok: true }
    }).execute();

    const { data: ord } = await supa.from<OrderEmailRow[]>("orders")
      .select("email,total_cents").eq("id", order_id).execute();

    const row = ord?.[0];
    if (row?.email) await sendOrderEmail({ to: row.email, orderId: order_id, totalCents: row.total_cents ?? 0 });

    return res.status(200).json({ ok: true, tracking });
  } catch (e: any) {
    console.error("fulfill error", e);
    return res.status(401).json({ ok: false, message: "verification failed or error", detail: e?.message || String(e) });
  }
}
