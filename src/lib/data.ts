"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase/client";
import type { Cartao, Lancamento, NovoLancamento } from "./types";
import { addMonths, monthKey, monthsBetween, parseMoney } from "./format";
import { CATEGORIAS, TIPOS } from "./constants";

function norm(r: Lancamento): Lancamento {
  return { ...r, valor: Number(r.valor ?? 0) };
}

/** Fired after rows change outside the screen's own actions (e.g. months created on startup). */
const MUDOU = "financas:lancamentos-mudaram";
const avisarMudanca = () => window.dispatchEvent(new Event(MUDOU));

/** Rows with mes in [from, to] (inclusive), ordered for display. */
export async function fetchRange(from: string, to: string): Promise<Lancamento[]> {
  const { data, error } = await supabase()
    .from("lancamentos")
    .select("*")
    .gte("mes", from)
    .lte("mes", to)
    .order("mes")
    .order("created_at");
  if (error) throw error;
  return (data as Lancamento[]).map(norm);
}

export function useRange(from: string, to: string) {
  const [rows, setRows] = useState<Lancamento[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      setRows(await fetchRange(from, to));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [from, to]);
  useEffect(() => {
    setRows(null);
    reload();
  }, [reload]);
  useEffect(() => {
    window.addEventListener(MUDOU, reload);
    return () => window.removeEventListener(MUDOU, reload);
  }, [reload]);
  return { rows, error, reload, setRows };
}

export async function insertRows(rows: NovoLancamento[]) {
  if (rows.length === 0) return;
  const { error } = await supabase().from("lancamentos").insert(rows);
  if (error) throw error;
}

export async function updateRow(id: string, patch: Partial<Lancamento>) {
  const { error } = await supabase().from("lancamentos").update(patch).eq("id", id);
  if (error) throw error;
}

export async function deleteRow(id: string) {
  const { error } = await supabase().from("lancamentos").delete().eq("id", id);
  if (error) throw error;
}

export async function deleteRows(ids: string[]) {
  if (ids.length === 0) return;
  const { error } = await supabase().from("lancamentos").delete().in("id", ids);
  if (error) throw error;
}

export type Resumo = {
  receitas: number;
  recebido: number;
  despesas: number;
  pago: number;
  saldo: number;
  aPagar: number;
  aPagarQtd: number;
  porCategoria: { nome: string; total: number }[];
  porTipo: { nome: string; total: number }[];
};

export function resumir(rows: Lancamento[]): Resumo {
  const desp = rows.filter((r) => r.kind === "despesa");
  const rec = rows.filter((r) => r.kind === "receita");
  const sum = (xs: Lancamento[], f: (r: Lancamento) => number) => xs.reduce((a, r) => a + f(r), 0);
  const valor = (r: Lancamento) => r.valor;
  const receitas = sum(rec, valor);
  const despesas = sum(desp, valor);
  const pendentes = desp.filter((r) => !r.pago && r.valor > 0);

  const cats = [...CATEGORIAS, ...new Set(desp.map((r) => r.categoria ?? "Outros"))];
  const porCategoria = [...new Set(cats)]
    .map((nome) => {
      const xs = desp.filter((r) => (r.categoria ?? "Outros") === nome);
      return { nome, total: sum(xs, valor) };
    })
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);

  const porTipo = TIPOS.map((nome) => ({
    nome,
    total: sum(desp.filter((r) => r.tipo === nome), valor),
  })).filter((t) => t.total > 0);

  return {
    receitas,
    recebido: sum(rec.filter((r) => r.pago), valor),
    despesas,
    pago: sum(desp.filter((r) => r.pago), valor),
    saldo: receitas - despesas,
    aPagar: sum(pendentes, valor),
    // A card's purchases are one bill to pay, as shown in Faturas.
    aPagarQtd:
      pendentes.filter((r) => !r.cartao_id).length + new Set(pendentes.flatMap((r) => r.cartao_id ?? [])).size,
    porCategoria,
    porTipo,
  };
}

/**
 * Rows that repeat every month: Fixo / Variável bills and receitas. One-offs are Pontual,
 * on either side ("só este mês" for a receita); receitas saved before that choice have no tipo and repeat.
 */
export const recorrente = (r: Pick<Lancamento, "kind" | "tipo" | "valor" | "grupo">) =>
  // A grupo ties rows of a series with an end (installments, a bill "até um mês"): never copied.
  !r.grupo &&
  (r.kind === "receita" ? r.tipo !== "Pontual" : (r.tipo === "Fixo" || r.tipo === "Variável") && r.valor > 0);

/** A month is "created" once it has its recurring rows; installments and card purchases alone don't count. */
export const mesCriado = (rows: Pick<Lancamento, "kind" | "tipo" | "valor" | "grupo">[]) => rows.some(recorrente);

/**
 * Builds next month from `rows` of the previous month: only `recorrente` rows are copied.
 * Pontual (one-off purchases, on card or not) is left out. Parcelado is skipped:
 * every installment row is created up front (NovaCompra, QuickAdd, the import).
 */
export function proximoMes(rows: NovoLancamento[], destino: string): NovoLancamento[] {
  const out: NovoLancamento[] = [];
  for (const r of rows.filter(recorrente)) {
    out.push({
      kind: r.kind,
      mes: destino,
      data: null,
      descricao: r.descricao,
      categoria: r.categoria,
      tipo: r.tipo,
      valor: r.valor,
      pago: false,
      observacao: null,
      grupo: null,
      cartao_id: r.cartao_id, // a fixed charge on a card (e.g. streaming) stays on that card
      parcela_atual: null,
      parcela_total: null,
    });
  }
  return out;
}

export const mesAnterior = (mes: string) => addMonths(mes, -1);

/** Default reach of a bill "até um mês": this month and the next 11. */
export const MESES_REPETIR = 12;

/** Months kept created ahead of today, so the coming months already show the fixed bills. */
const MESES_A_FRENTE = 11;

const porMes = <T extends { mes: string }>(rows: T[]) => {
  const m = new Map<string, T[]>();
  for (const r of rows) m.set(r.mes, [...(m.get(r.mes) ?? []), r]);
  return m;
};

/**
 * Copies the previous month's repeating rows into `mes`, unless it already has its own.
 * Re-reads both months, so a month the other phone just created is left alone.
 */
export async function criarMes(mes: string): Promise<"criado" | "ja-existe" | "anterior-vazio"> {
  if (mesCriado(await fetchRange(mes, mes))) return "ja-existe";
  const novos = proximoMes(await fetchRange(mesAnterior(mes), mesAnterior(mes)), mes);
  if (novos.length === 0) return "anterior-vazio";
  await insertRows(novos);
  avisarMudanca();
  return "criado";
}

/**
 * Creates every month after the last created one up to `ate` (default: 11 months from now),
 * each copied from the one before. This is what makes a bill "sem data para acabar" go on:
 * it rolls into each new month. Only looks back a few months, so a long pause is left to "Criar mês".
 * Returns how many months were created.
 */
export function garantirMeses(ate = addMonths(monthKey(), MESES_A_FRENTE)): Promise<number> {
  // One run at a time (app start, a save, React's double effect in dev): each re-reads
  // after the previous one finished, so no month is created twice from this phone.
  const run = filaMeses.then(() => criarAte(ate));
  filaMeses = run.catch(() => 0);
  return run;
}
let filaMeses: Promise<unknown> = Promise.resolve();

async function criarAte(ate: string): Promise<number> {
  const rows = await fetchRange(addMonths(monthKey(), -3), ate);
  const meses = porMes(rows);
  const criados = [...meses.keys()].filter((m) => mesCriado(meses.get(m)!)).sort();
  const ultimo = criados[criados.length - 1];
  if (!ultimo || ultimo >= ate) return 0;
  let anterior: NovoLancamento[] = meses.get(ultimo)!;
  let n = 0;
  for (let m = addMonths(ultimo, 1); m <= ate; m = addMonths(m, 1)) {
    const novos = proximoMes(anterior, m);
    if (novos.length === 0) break;
    await insertRows(novos);
    anterior = novos;
    n++;
  }
  if (n > 0) avisarMudanca();
  return n;
}

/** Months from `mes` on that already have the same repeating bill (same kind and name). */
function mesesComMesmo(rows: Lancamento[], novo: NovoLancamento) {
  return new Set(rows.filter((r) => r.kind === novo.kind && r.descricao === novo.descricao && recorrente(r)).map((r) => r.mes));
}

/**
 * A bill with no end date: goes into `novo.mes` and every month after it that is already
 * created; months not created yet get it when they are (garantirMeses / Criar mês copy it).
 * Months that already have it are skipped. Returns how many months got it.
 */
export async function inserirSemFim(novo: NovoLancamento): Promise<number> {
  // A far-ahead month must first get the other bills, or it would hold only this one.
  await garantirMeses(novo.mes > addMonths(monthKey(), MESES_A_FRENTE) ? novo.mes : undefined);
  const depois = await fetchRange(novo.mes, "2999-12-01");
  const jaTem = mesesComMesmo(depois, novo);
  const meses = porMes(depois);
  const alvo = [novo.mes, ...[...meses.keys()].filter((m) => m > novo.mes && mesCriado(meses.get(m)!) && !jaTem.has(m))].sort();
  await insertRows(alvo.map((mes) => ({ ...novo, mes })));
  // The first bill ever (or one in the last created month) starts the following months.
  await garantirMeses();
  return alvo.length;
}

/**
 * A bill "até um mês": one row per month from `novo.mes` to `ate`, tied by a `grupo`
 * so it never rolls past `ate` and can be deleted as a whole. Months that already have
 * the same repeating bill are skipped. Returns how many months got it.
 */
export async function inserirAte(novo: NovoLancamento, ate: string): Promise<number> {
  const n = Math.max(0, monthsBetween(novo.mes, ate)) + 1;
  const jaTem = mesesComMesmo(await fetchRange(novo.mes, ate), novo);
  const grupo = crypto.randomUUID();
  const linhas = Array.from({ length: n }, (_, i) => addMonths(novo.mes, i))
    .filter((m) => m === novo.mes || !jaTem.has(m))
    .map((mes) => ({ ...novo, mes, grupo }));
  await insertRows(linhas);
  return linhas.length;
}

/**
 * The same bill in the months after `r`: the rest of an installment purchase, or the copies
 * "Criar mês" made of a recurring row (same kind and name). One-off rows have none.
 */
export async function fetchProximos(r: Lancamento): Promise<Lancamento[]> {
  if (!r.grupo && !recorrente(r)) return [];
  const base = supabase().from("lancamentos").select("*").gte("mes", addMonths(r.mes, 1));
  const { data, error } = await (r.grupo ? base.eq("grupo", r.grupo) : base.eq("kind", r.kind).eq("descricao", r.descricao)).order("mes");
  if (error) throw error;
  const xs = (data as Lancamento[]).map(norm);
  return r.grupo ? xs : xs.filter(recorrente);
}

export function nomeLancamento(r: Pick<Lancamento, "descricao" | "parcela_atual" | "parcela_total">) {
  return r.parcela_total ? `${r.descricao} ${r.parcela_atual}/${r.parcela_total}` : r.descricao;
}

/** Splits `total` into `n` installments in cents; the last one absorbs the rounding (100/3 -> 33.33, 33.33, 33.34). */
export function dividir(total: number, n: number): number[] {
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? cents - base * (n - 1) : base) / 100);
}

/**
 * One row per installment, linked by a new `grupo`, starting at `inicio` (YYYY-MM-01).
 * `valores` has every installment; `desde` (1-based, default 1) skips the ones already paid
 * before the app, so a purchase on its 6th of 10 installments starts at 6/10 in `inicio`.
 */
export function linhasParcelas(p: {
  descricao: string;
  valores: number[];
  inicio: string;
  categoria: string;
  cartao_id: string | null;
  desde?: number;
}): NovoLancamento[] {
  const grupo = crypto.randomUUID();
  const total = p.valores.length;
  const pular = Math.min(Math.max((p.desde ?? 1) - 1, 0), total - 1);
  return p.valores.slice(pular).map((valor, j) => {
    const i = j + pular;
    return {
    kind: "despesa" as const,
    mes: addMonths(p.inicio, j),
    data: null,
    descricao: p.descricao,
    categoria: p.categoria,
    tipo: "Parcelado" as const,
    valor,
    pago: false,
    observacao: i === total - 1 ? "Última parcela" : null,
    grupo,
    cartao_id: p.cartao_id,
    parcela_atual: i + 1,
    parcela_total: total,
    };
  });
}

// ---------------------------------------------------------------- cartões

export async function fetchCartoes(): Promise<Cartao[]> {
  const { data, error } = await supabase().from("cartoes").select("*").order("created_at");
  if (error) throw error;
  return data as Cartao[];
}

export function useCartoes() {
  const [cartoes, setCartoes] = useState<Cartao[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      setCartoes(await fetchCartoes());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  return { cartoes, error, reload };
}

/**
 * Month whose bill a purchase made on `dia` (YYYY-MM-DD) lands in.
 * Bought before the closing day -> that cycle's bill; on/after it -> the next one.
 * The bill is due in the closing month when the due day comes after the closing
 * day, otherwise in the month after. Without a closing day: the purchase month.
 */
export function mesDaFatura(dia: string, c: Pick<Cartao, "dia_fechamento" | "dia_vencimento"> | null): string {
  const [y, m, d] = dia.split("-").map(Number);
  const compra = monthKey(new Date(y, m - 1, 1));
  if (!c?.dia_fechamento) return compra;
  const fechamento = d < c.dia_fechamento ? compra : addMonths(compra, 1);
  const venceNoMesmo = c.dia_vencimento !== null && c.dia_vencimento > c.dia_fechamento;
  return venceNoMesmo ? fechamento : addMonths(fechamento, 1);
}

export type Fatura = { cartao: Cartao; itens: Lancamento[]; total: number; pago: boolean };

/** One bill per card for the rows of a month (cards without purchases that month are included while active). */
export function faturas(rows: Lancamento[], cartoes: Cartao[]): Fatura[] {
  return cartoes
    .map((cartao) => {
      const itens = rows.filter((r) => r.cartao_id === cartao.id);
      return {
        cartao,
        itens,
        total: itens.reduce((a, r) => a + r.valor, 0),
        pago: itens.length > 0 && itens.every((r) => r.pago),
      };
    })
    .filter((f) => f.cartao.ativo || f.itens.length > 0);
}

/** Marks every purchase of a card's bill as paid (or not), atomically, including ones added on the other phone. */
export async function pagarFatura(cartaoId: string, mes: string, pago: boolean) {
  const { error } = await supabase().rpc("pagar_fatura", { p_cartao: cartaoId, p_mes: mes, p_pago: pago });
  if (error) throw error;
}

/** Applies `patch` to every installment of a purchase. */
export async function updateGrupo(grupo: string, patch: Partial<Lancamento>) {
  const { error } = await supabase().from("lancamentos").update(patch).eq("grupo", grupo);
  if (error) throw error;
}

const ULTIMO_CARTAO = "financas:cartao";

/** Default "Pago com": the last card used, else the first active card; débito/PIX only when there are no cards. */
export function cartaoPadrao(cartoes: Cartao[] | null): Cartao | null {
  const ativos = (cartoes ?? []).filter((c) => c.ativo);
  const ultimo = typeof window === "undefined" ? null : localStorage.getItem(ULTIMO_CARTAO);
  return ativos.find((c) => c.id === ultimo) ?? ativos[0] ?? null;
}

/** Remembers the card used, so it becomes the default next time (débito/PIX is not remembered). */
export function lembrarCartao(id: string | null) {
  if (id) localStorage.setItem(ULTIMO_CARTAO, id);
}

// ---------------------------------------------------------------- busca

/** Lowercase, no accents: "Saúde" and "saude" match. */
export const normalizar = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** "230", "230,50", "1.200", "r$230" are amounts; anything else is text. */
const ehValor = (t: string) => /^(r\$)?\d[\d.,]*$/.test(t);

/** How close an amount must be to count as a match: 10%, at least R$ 1. */
export const margemValor = (n: number) => Math.max(n * 0.1, 1);

/**
 * Rows matching every word of `consulta`. Text words must appear in the name,
 * category, type, card, note or installment ("3/10"); amounts match values
 * within `margemValor`. With an amount, closest value first; then newest month first.
 */
export function buscar(rows: Lancamento[], consulta: string, cartoes: Cartao[] | null): Lancamento[] {
  const tokens = normalizar(consulta).split(/\s+/).filter((t) => t && t !== "r$");
  if (tokens.length === 0) return [];
  const valores = tokens.filter(ehValor).map(parseMoney).filter((n) => n > 0);
  const textos = tokens.filter((t) => !ehValor(t));
  const nomeCartao = new Map((cartoes ?? []).map((c) => [c.id, c.nome]));
  return rows
    .filter((r) => {
      if (!valores.every((n) => Math.abs(r.valor - n) <= margemValor(n))) return false;
      const texto = normalizar(
        [
          r.descricao,
          r.categoria,
          r.tipo,
          r.observacao,
          r.cartao_id ? nomeCartao.get(r.cartao_id) : null,
          r.kind,
          r.parcela_total ? `${r.parcela_atual}/${r.parcela_total}` : null,
        ]
          .filter(Boolean)
          .join(" "),
      );
      return textos.every((t) => texto.includes(t));
    })
    .sort((a, b) => {
      const dist = (r: Lancamento) => valores.reduce((s, n) => s + Math.abs(r.valor - n), 0);
      return dist(a) - dist(b) || b.mes.localeCompare(a.mes) || (b.created_at ?? "").localeCompare(a.created_at ?? "");
    });
}

// ---------------------------------------------------------------- editar daqui em diante

/** How long a repeating bill lasts: rolling on forever, or until a month (YYYY-MM-01). */
export type Duracao = { semFim: true } | { semFim: false; ate: string };

/** The fields of a bill that go to the following months; each month keeps its own pago. */
type CamposConta = Pick<Lancamento, "descricao" | "valor" | "categoria" | "tipo" | "cartao_id" | "observacao">;

async function updateIds(ids: string[], patch: Partial<Lancamento>) {
  if (ids.length === 0) return;
  const { error } = await supabase().from("lancamentos").update(patch).in("id", ids);
  if (error) throw error;
}

/** Last month of a bill "até um mês" (its grupo), to show in the form when editing it. */
export async function fimDaSerie(r: Lancamento): Promise<string> {
  const proximos = await fetchProximos(r);
  return proximos.length ? proximos[proximos.length - 1].mes : r.mes;
}

/**
 * Saves `patch` on `r` and the bill's fields on the same bill in the following months
 * (fetchProximos). With `duracao`, also reshapes the series:
 * - sem fim: drops the grupo and fills the already created months after the series, then
 *   keeps the coming months created (garantirMeses);
 * - até um mês: ties the rows up to that month with a grupo, deletes the ones after it and
 *   creates the missing months up to it.
 * Without `duracao` (installments, or a bill that stopped repeating) only the fields change.
 */
export async function salvarDaquiEmDiante(
  r: Lancamento,
  patch: CamposConta & Pick<Lancamento, "pago" | "mes">,
  duracao: Duracao | null,
) {
  const proximos = (await fetchProximos(r)).filter((x) => x.mes > patch.mes);
  const campos: CamposConta = {
    descricao: patch.descricao,
    valor: patch.valor,
    categoria: patch.categoria,
    tipo: patch.tipo,
    cartao_id: patch.cartao_id,
    observacao: patch.observacao,
  };
  const modelo = (mes: string, grupo: string | null): NovoLancamento => ({
    ...campos,
    kind: r.kind,
    mes,
    data: null,
    pago: false,
    grupo,
    parcela_atual: null,
    parcela_total: null,
  });

  if (!duracao) {
    await updateRow(r.id, patch);
    await updateIds(proximos.map((x) => x.id), campos);
    return;
  }

  if (duracao.semFim) {
    await updateRow(r.id, { ...patch, grupo: null });
    await updateIds(proximos.map((x) => x.id), { ...campos, grupo: null });
    const ultimo = proximos.length ? proximos[proximos.length - 1].mes : patch.mes;
    const depois = await fetchRange(addMonths(ultimo, 1), "2999-12-01");
    const meses = porMes(depois);
    const jaTem = new Set(
      depois.filter((x) => x.kind === r.kind && x.descricao === campos.descricao && recorrente(x)).map((x) => x.mes),
    );
    const faltam = [...meses.keys()].filter((m) => mesCriado(meses.get(m)!) && !jaTem.has(m)).sort();
    await insertRows(faltam.map((m) => modelo(m, null)));
    await garantirMeses();
    return;
  }

  const ate = duracao.ate;
  const grupo = r.grupo ?? (await encerrarAntes(r, patch.mes));
  const dentro = proximos.filter((x) => x.mes <= ate);
  await deleteRows(proximos.filter((x) => x.mes > ate).map((x) => x.id));
  await updateRow(r.id, { ...patch, grupo });
  await updateIds(dentro.map((x) => x.id), { ...campos, grupo });
  const ultimo = dentro.length ? dentro[dentro.length - 1].mes : patch.mes;
  if (ultimo < ate) {
    const ja = await fetchRange(addMonths(ultimo, 1), ate);
    const jaTem = new Set(
      ja.filter((x) => x.kind === r.kind && x.descricao === campos.descricao && recorrente(x)).map((x) => x.mes),
    );
    const n = monthsBetween(ultimo, ate);
    const novos = Array.from({ length: n }, (_, i) => addMonths(ultimo, i + 1)).filter((m) => !jaTem.has(m));
    await insertRows(novos.map((m) => modelo(m, grupo)));
  }
}

/**
 * A bill with no end gets one: its rows before `antesDe` join a new grupo, so no month is
 * ever copied from them again ("Criar mês" and garantirMeses only copy rows without grupo).
 * Returns that grupo, for the rows that stay. Does nothing to a bill that already has one.
 */
async function encerrarAntes(r: Lancamento, antesDe: string): Promise<string> {
  const grupo = crypto.randomUUID();
  if (r.grupo || !recorrente(r)) return r.grupo ?? grupo;
  const { data, error } = await supabase()
    .from("lancamentos")
    .select("*")
    .lte("mes", addMonths(antesDe, -1))
    .eq("kind", r.kind)
    .eq("descricao", r.descricao);
  if (error) throw error;
  await updateIds((data as Lancamento[]).map(norm).filter(recorrente).map((x) => x.id), { grupo });
  return grupo;
}

/**
 * Deletes `r` and `proximos` (from fetchProximos). A bill with no end stops there: its earlier
 * months are closed (encerrarAntes), or a new month would copy it back from the last one.
 */
export async function excluirDaquiEmDiante(r: Lancamento, proximos: Lancamento[]) {
  await encerrarAntes(r, r.mes);
  await deleteRows([r.id, ...proximos.map((x) => x.id)]);
}
