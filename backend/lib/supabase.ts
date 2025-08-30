const url = process.env.SUPABASE_URL!;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;

type Query = {
  method: "GET" | "POST" | "PATCH";
  table: string;
  qs: URLSearchParams;
  body: any;
  single?: boolean;
};

export const supa = {
  from(table: string) {
    const q: Query = { method: "GET", table, qs: new URLSearchParams(), body: null };
    const b = {
      select(cols: string) { q.qs.set("select", cols); return b; },
      insert(rows: any) { q.method = "POST"; q.body = JSON.stringify(rows); return b; },
      update(vals: any) { q.method = "PATCH"; q.body = JSON.stringify(vals); return b; },
      eq(col: string, val: any) { q.qs.set(col, `eq.${val}`); return b; },
      in(col: string, vals: any[]) { q.qs.set(col, `in.(${vals.join(",")})`); return b; },
      single() { q.single = true; return b; },
      async execute() {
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
        const data = await res.json().catch(() => null);
        return { data };
      }
    };
    return b;
  },
  async rpc(fn: string, args?: Record<string, any>) {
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
    return { data: await res.json() };
  }
};
