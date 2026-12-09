/**
 * Demo mode (NEXT_PUBLIC_DEMO=1): a tiny in-browser stand-in for the Supabase
 * client, backed by localStorage and seeded from /demo-data.json.
 * Implements only the query-builder calls this app uses.
 */
type Row = Record<string, unknown> & { id: string; created_at: string };
type Tables = Record<string, Row[]>;

const KEY = "financas:demo:v3"; // bump when demo-data.json changes shape
let cache: Tables | null = null;
let seq = 0;

async function load(): Promise<Tables> {
  if (cache) return cache;
  const saved = localStorage.getItem(KEY);
  if (saved) {
    cache = JSON.parse(saved) as Tables;
    return cache;
  }
  const res = await fetch("/demo-data.json");
  const seed = res.ok ? ((await res.json()) as Record<string, Record<string, unknown>[]>) : {};
  cache = {};
  for (const [t, rows] of Object.entries(seed)) cache[t] = rows.map(withMeta);
  save();
  return cache;
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(cache));
}

function withMeta(r: Record<string, unknown>): Row {
  seq += 1;
  return {
    ...r,
    id: (r.id as string) ?? crypto.randomUUID(),
    created_at: (r.created_at as string) ?? new Date(Date.now() + seq).toISOString(),
  } as Row;
}

type Filter = (r: Row) => boolean;
type Result = { data: unknown; error: { message: string } | null };

class Query implements PromiseLike<Result> {
  private filters: Filter[] = [];
  private orders: { col: string; dir: 1 | -1 }[] = [];
  private max = Infinity;
  private one = false;
  private op: "select" | "insert" | "update" | "delete" = "select";
  private payload: unknown;

  constructor(private table: string) {}

  select() {
    return this;
  }
  insert(rows: unknown) {
    this.op = "insert";
    this.payload = rows;
    return this;
  }
  update(patch: unknown) {
    this.op = "update";
    this.payload = patch;
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }
  eq(col: string, v: unknown) {
    this.filters.push((r) => r[col] === v);
    return this;
  }
  gte(col: string, v: string) {
    this.filters.push((r) => String(r[col]) >= v);
    return this;
  }
  lte(col: string, v: string) {
    this.filters.push((r) => String(r[col]) <= v);
    return this;
  }
  in(col: string, vs: unknown[]) {
    this.filters.push((r) => vs.includes(r[col]));
    return this;
  }
  not(col: string, _op: "is", _v: null) {
    this.filters.push((r) => r[col] !== null && r[col] !== undefined);
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orders.push({ col, dir: opts?.ascending === false ? -1 : 1 });
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  single() {
    this.one = true;
    return this;
  }

  private async run(): Promise<Result> {
    const db = await load();
    const rows = (db[this.table] ??= []);
    const match = (r: Row) => this.filters.every((f) => f(r));
    if (this.op === "insert") {
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload]) as Record<string, unknown>[];
      rows.push(...list.map(withMeta));
      save();
      return { data: null, error: null };
    }
    if (this.op === "update") {
      rows.forEach((r, i) => {
        if (match(r)) rows[i] = { ...r, ...(this.payload as object) };
      });
      save();
      return { data: null, error: null };
    }
    if (this.op === "delete") {
      db[this.table] = rows.filter((r) => !match(r));
      save();
      return { data: null, error: null };
    }
    const out = rows.filter(match).sort((a, b) => {
      for (const { col, dir } of this.orders) {
        const d = String(a[col]).localeCompare(String(b[col]));
        if (d) return d * dir;
      }
      return 0;
    });
    if (this.one) {
      return out.length === 1
        ? { data: structuredClone(out[0]), error: null }
        : { data: null, error: { message: `esperava 1 linha, veio ${out.length}` } };
    }
    return { data: structuredClone(out.slice(0, this.max)), error: null };
  }

  then<A = Result, B = never>(
    ok?: ((v: Result) => A | PromiseLike<A>) | null,
    fail?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return this.run().then(ok, fail);
  }
}

export const demoClient = {
  from: (table: string) => new Query(table),
  /** Mirrors the SQL function pagar_fatura (supabase/schema.sql). */
  rpc: async (fn: string, a: { p_cartao: string; p_mes: string; p_pago: boolean }): Promise<Result> => {
    if (fn !== "pagar_fatura") return { data: null, error: { message: `rpc ${fn} não existe no demo` } };
    const db = await load();
    for (const r of db.lancamentos ?? []) {
      if (r.cartao_id !== a.p_cartao || r.mes !== a.p_mes) continue;
      r.pago = a.p_pago;
    }
    save();
    return { data: null, error: null };
  },
  auth: {
    signInWithPassword: async () => ({ error: null }),
    signOut: async () => {
      localStorage.removeItem(KEY);
      cache = null;
      return { error: null };
    },
  },
};
