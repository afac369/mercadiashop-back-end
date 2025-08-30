// lib/supabase.ts
const url = process.env.SUPABASE_URL!;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;

type QueryState = {
  method: "GET" | "POST" | "PATCH";
  table: string;
  qs: URLSearchParams;
  body: any;
  single?: boolean;
};

type ExecResult<T> = { data: T };

export const supa = {
  from<T = any>(table: string) {
    const q: QueryState = { method: "GET", table, qs: new URLSearchParams(), body: null };
    const b = {
      select(cols: string) { q.qs.set("select", cols); return b as typeof b; },
      insert(rows: any) { q.method = "POST"; q.body = JSON.stringify(rows); return b as typeof b; },
      update(vals: any) { q.method = "PATCH"; q.body = JSON.stringify(vals); return b as typeof b; },
      eq(col: string, val: any) { q.qs.set(col, `eq.${val}`); return b as typeof b; },
      in(col: string, vals: any[]) { q.qs.set(col, `in.(${vals.join(",")})`); return b as typeof b; },
      single() { q.single = true; return b as typeof b; },
      async execute(): Promise<ExecResult<T>> {
        const qs = q.qs.toString();
        const res = await fetch(`${url}/rest/v1/${q.table}${qs ? `?${qs}` : ""}`, {
          method: q.method,
          headers: {
            Authorization: `Bearer ${key}`,
            apikey: key,
            "Content-Type": "application/json"
          },
          body: q.body
        });
        if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
        // algunos endpoints devuelven vacío en POST
        const text = await res.text();
        const data = text ? (JSON.parse(text) as T) : (null as unknown as T);
        return { data };
      }
    };
    return b;
  },
  async rpc<T = any>(fn: string, args?: Record<string, any>): Promise<ExecResult<T>> {
    const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        apikey: key,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(args || {})
    });
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
    const data = (await res.json()) as T;
    return { data };
  }
};
