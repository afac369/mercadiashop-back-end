import { Resend } from "resend";
const resend = new Resend(process.env.RESEND_API_KEY || "");

export async function sendOrderEmail(params: {
  to: string; orderId: string; totalCents: number;
}) {
  const from = process.env.RESEND_FROM || "MercadIAshop <no-reply@example.com>";
  const bcc = process.env.ORDER_BCC || undefined;
  const html = `
    <div style="font-family:Arial,sans-serif">
      <h2>¡Gracias por tu compra!</h2>
      <p>Orden <strong>#${params.orderId}</strong> recibida.</p>
      <p>Total: <strong>${(params.totalCents/100).toLocaleString()}</strong></p>
      <p>— MercadIAshop</p>
    </div>`;
  const text = `¡Gracias por tu compra! Orden #${params.orderId} recibida. Total: ${(params.totalCents/100).toLocaleString()}.`;
  if (!process.env.RESEND_API_KEY) return; // modo silencioso si no configurado
  await resend.emails.send({
    from,
    to: params.to,
    subject: `Orden #${params.orderId} confirmada`,
    html,
    text,
    ...(bcc && { bcc }),
  });
}
