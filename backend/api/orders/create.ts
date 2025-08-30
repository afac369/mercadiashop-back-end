import type { VercelRequest, VercelResponse } from "@vercel/node";
import { supa } from "../../lib/supabase";
import { handlePreflight, setCors } from "../../lib/cors";

type Item = { product_id: string; quantity: number };
type Body = { email?: string; session_id?: string; currency?: string; items: Item[] };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (handlePreflight(req, res)) return;
  if (req.method !== "POST") {
    setCors(res);
    return res.status(405).end("Method Not Allowed");
  }

  setCors(res);
  try {
    const { email, session_id, currency = "CLP", items } =
      (typeof req.body === "string" ? JSON.parse(req.body) : req.body) as Body;
    if (!items || !items.length) return res.status(400).json({ ok: false, message: "items vacíos" });

    const ids = items.map(i => i.product_id);
    const { data: products } = await supa.from("products")
      .select("id, price_cents, currency, name")
      .in("id", ids)
      .execute();

    const priceLookup = new Map((products || []).map((p: any) => [p.id, p]));
    let total = 0;
    for (const it of items) {
      const p = priceLookup.get(it.product_id);
      if (!p) return res.status(400).json({ ok: false, message: `producto ${it.product_id} no existe` });
      total += (p.price_cents || 0) * it.quantity;
    }

    const orderRow = {
      email: email || null,
      session_id: session_id || null,
      status: "pending",
      currency,
      total_cents: total,
      payment_provider: "mp",
      provider_payment_id: null
    };

    const { data: orderInserted } = await supa.from("orders").insert(orderRow).execute();
    const order = orderInserted[0];

    const orderItems = items.map(it => ({
      order_id: order.id,
      product_id: it.product_id,
      quantity: it.quantity,
      unit_price_cents: (priceLookup.get(it.product_id)?.price_cents || 0)
    }));
    await supa.from("order_items").insert(orderItems).execute();

    return res.status(200).json({ ok: true, order_id: order.id, total_cents: total });
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ ok: false, message: "error", detail: e.message });
  }
}
