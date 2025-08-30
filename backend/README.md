# MercadIAshop – Backend (Vercel Functions)

Serverless backend (Node/TS) para órdenes, webhooks de pago y fulfillment con **Upstash QStash**, emails con **Resend** y DB en **Supabase**.

## Endpoints
- `POST /api/orders/create` → crea orden pending + items (CORS)
- `POST /api/webhooks/payment` → verifica pago (MP demo/real), marca paid y publica QStash → `/api/orders/fulfill`
- `POST /api/orders/fulfill` → (solo QStash) crea fulfillment + email
- `GET /api/health` → ping

Configura variables (ver `.env.example`) en Vercel → Project Settings → Environment Variables.
