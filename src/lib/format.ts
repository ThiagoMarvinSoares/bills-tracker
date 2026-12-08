const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

export function brl(n: number, decimals = 2): string {
  return n.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function pct(n: number): string {
  return n.toLocaleString("pt-BR", { style: "percent", maximumFractionDigits: 1 });
}

/** "2027-01-01" for the month containing `d` (local time). */
export function monthKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

export function dateKey(d: Date = new Date()): string {
  return `${monthKey(d).slice(0, 8)}${String(d.getDate()).padStart(2, "0")}`;
}

export function parseKey(key: string): { y: number; m: number } {
  const [y, m] = key.split("-").map(Number);
  return { y, m };
}

export function addMonths(key: string, n: number): string {
  const { y, m } = parseKey(key);
  return monthKey(new Date(y, m - 1 + n, 1));
}

export function monthsBetween(from: string, to: string): number {
  const a = parseKey(from);
  const b = parseKey(to);
  return (b.y - a.y) * 12 + (b.m - a.m);
}

/** "jan/27" */
export function monthShort(key: string): string {
  const { y, m } = parseKey(key);
  return `${MESES[m - 1].slice(0, 3)}/${String(y).slice(2)}`;
}

/** "Janeiro de 2027" */
export function monthLong(key: string): string {
  const { y, m } = parseKey(key);
  const nome = MESES[m - 1];
  return `${nome[0].toUpperCase()}${nome.slice(1)} de ${y}`;
}

/** Accepts "1.234,56", "1234,56", "1234.56", "R$ 230". Returns NaN when invalid. */
export function parseMoney(input: string): number {
  let s = input.replace(/[R$\s]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (s === "") return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

/** Value shown in an input: 1234.5 -> "1234,50" */
export function moneyInput(n: number | null | undefined): string {
  if (n === null || n === undefined) return "";
  return n.toFixed(2).replace(".", ",");
}
