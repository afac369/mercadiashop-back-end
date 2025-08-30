import type { VercelRequest, VercelResponse } from "@vercel/node";
import { supa } from "../../lib/supabase";
import { handlePreflight, setCors } from "../../lib/cors";

type Item = { product_id: string; quantity: number };
type Body = { email?: string; session_id?: string; currency?: string; items: Item[] };
type ProductRow = { id: string; price_cents: number; currency: string; name: string };
type OrderRow = { id: string };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (handlePreflight(req, res)) return;
  if (req.method !== "POST") { setCors(res); return res.status(405).end("Method Not Allowed"); }
  setCors(res);

  try {
    const parsed = (typeof req.body === "string" ? JSON.parse(req.body) : req.body) as Partial<Body> | undefined;
    const email = parsed?.email;
    const session_id = parsed?.session_id;
    const currency = parsed?.currency ?? "CLP";
    const items = parsed?.items ?? [];
    if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ ok: false, message: "items vacíos" });

    // Trae precios de productos
    const ids = items.map(i => i.product_id);
    const { data: products } = await supa.from<ProductRow[]>("products")
      .select("id, price_cents, currency, name")
      .in("id", ids)
      .execute();

    const priceLookup = new Map(products.map((p) => [p.id, p]));
    let total = 0;
    for (const it of items) {
      const p = priceLookup.get(it.product_id);
      if (!p) return res.status(400).json({ ok: false, message: `producto ${it.product_id} no existe` });
      total += (p.price_cents || 0) * it.quantity;
    }

    // Crea orden + items
    const orderInsert = {
      email: email || null,
      session_id: session_id || null,
      status: "pending",
      currency,
      total_cents: total,
      payment_provider: "mp",
      provider_payment_id: null as string | null
    };

    const { data: orderInserted } = await supa.from<OrderRow[]>("orders").insert(orderInsert).execute();
    const order = orderInserted[0];

    const orderItems = items.map(it => ({
      order_id: order.id,
      product_id: it.product_id,
      quantity: it.quantity,
      unit_price_cents: priceLookup.get(it.product_id)?.price_cents ?? 0
    }));
    await supa.from("order_items").insert(orderItems).execute();

    return res.status(200).json({ ok: true, order_id: order.id, total_cents: total });
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ ok: false, message: "error", detail: e?.message || String(e) });
  }
}
