"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { EntrySheet } from "@/components/EntrySheet";
import { Faturas } from "@/components/Faturas";
import { MonthSwitcher, useMes } from "@/components/MonthProvider";
import { Card, Chips, ErrorBox, Loading, PageHeader, btnPrimary, inputCls } from "@/components/ui";
import {
  buscar,
  fetchRange,
  insertRows,
  mesAnterior,
  mesCriado,
  nomeLancamento,
  proximoMes,
  updateRow,
  useCartoes,
  useRange,
} from "@/lib/data";
import { brl, monthShort } from "@/lib/format";
import type { Cartao, Kind, Lancamento } from "@/lib/types";

const FILTROS = ["Todos", "A pagar", "Pagos"] as const;
const KINDS = ["Despesas", "Receitas"] as const;
const ESCOPOS = ["Todos os meses", "Só este mês"] as const;
const MAX_RESULTADOS = 200;

type Campo = "nome" | "valor" | "pago";
/** null = the list's own order (month order, or relevance in search). */
type Ordem = { campo: Campo; dir: 1 | -1 } | null;

/** First click picks the most useful direction; second flips it; third goes back to the original order. */
const PRIMEIRA: Record<Campo, 1 | -1> = { nome: 1, valor: -1, pago: 1 };

function proximaOrdem(atual: Ordem, campo: Campo): Ordem {
  if (atual?.campo !== campo) return { campo, dir: PRIMEIRA[campo] };
  if (atual.dir === PRIMEIRA[campo]) return { campo, dir: (-atual.dir) as 1 | -1 };
  return null;
}

const nomeCmp = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

function ordenar(rows: Lancamento[], ordem: Ordem): Lancamento[] {
  if (!ordem) return rows;
  const cmp: Record<Campo, (a: Lancamento, b: Lancamento) => number> = {
    nome: (a, b) => nomeCmp.compare(nomeLancamento(a), nomeLancamento(b)),
    valor: (a, b) => a.valor - b.valor,
    pago: (a, b) => Number(a.pago) - Number(b.pago), // em aberto (false) first
  };
  // Stable sort: ties keep the original order.
  return [...rows].sort((a, b) => ordem.dir * cmp[ordem.campo](a, b));
}

export default function LancamentosPage() {
  const { mes } = useMes();
  const { rows, error, reload, setRows } = useRange(mes, mes);
  const { cartoes } = useCartoes();
  const [aba, setAba] = useState<(typeof KINDS)[number]>("Despesas");
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]>("Todos");
  const [sheet, setSheet] = useState<{ open: boolean; editing: Lancamento | null }>({ open: false, editing: null });
  const [criando, setCriando] = useState(false);
  const [erroCriar, setErroCriar] = useState<string | null>(null);
  const [ordem, setOrdem] = useState<Ordem>(null);

  // Search: every month is loaded only once someone types.
  const [consulta, setConsulta] = useState("");
  const [escopo, setEscopo] = useState<(typeof ESCOPOS)[number]>("Todos os meses");
  const [todos, setTodos] = useState<Lancamento[] | null>(null);
  const [erroBusca, setErroBusca] = useState<string | null>(null);
  const buscando = consulta.trim() !== "";
  const precisaTodos = buscando && escopo === "Todos os meses";

  const carregarTodos = useCallback(async () => {
    try {
      setTodos(await fetchRange("1900-01-01", "2999-12-01"));
      setErroBusca(null);
    } catch (e) {
      setErroBusca(e instanceof Error ? e.message : String(e));
    }
  }, []);
  useEffect(() => {
    if (precisaTodos && todos === null) carregarTodos();
  }, [precisaTodos, todos, carregarTodos]);

  const resultados = useMemo(() => {
    if (!buscando) return [];
    const base = escopo === "Só este mês" ? (rows ?? []) : (todos ?? []);
    return buscar(base, consulta, cartoes);
  }, [buscando, escopo, rows, todos, consulta, cartoes]);

  const kind: Kind = aba === "Despesas" ? "despesa" : "receita";
  const lista = useMemo(() => {
    // Card purchases are listed inside their card's bill, above.
    const xs = (rows ?? []).filter((r) => r.kind === kind && !r.cartao_id);
    if (filtro === "A pagar") return xs.filter((r) => !r.pago);
    if (filtro === "Pagos") return xs.filter((r) => r.pago);
    return xs;
  }, [rows, kind, filtro]);

  const total = lista.reduce((a, r) => a + r.valor, 0);
  const totalPago = lista.filter((r) => r.pago).reduce((a, r) => a + r.valor, 0);

  /** After any change: refresh the month and, if it was loaded, the search base. */
  const recarregar = useCallback(() => {
    reload();
    if (todos !== null) carregarTodos();
  }, [reload, todos, carregarTodos]);

  async function togglePago(r: Lancamento) {
    const patch = { pago: !r.pago };
    const aplicar = (xs: Lancamento[] | null) => xs?.map((x) => (x.id === r.id ? { ...x, ...patch } : x)) ?? null;
    setRows(aplicar);
    setTodos(aplicar);
    try {
      await updateRow(r.id, patch);
    } catch (e) {
      alert(`Não foi possível salvar: ${e instanceof Error ? e.message : String(e)}`);
      recarregar();
    }
  }

  async function criarMes() {
    setCriando(true);
    setErroCriar(null);
    try {
      // Re-check after the click: the other phone may have created the month meanwhile.
      const atual = await fetchRange(mes, mes);
      if (mesCriado(atual)) {
        await reload();
        throw new Error(`${monthShort(mes)} já foi criado (talvez no outro celular).`);
      }
      const anterior = await fetchRange(mesAnterior(mes), mesAnterior(mes));
      const novos = proximoMes(anterior, mes);
      if (novos.length === 0) throw new Error(`${monthShort(mesAnterior(mes))} também está vazio.`);
      await insertRows(novos);
      await recarregar();
    } catch (e) {
      setErroCriar(e instanceof Error ? e.message : String(e));
    } finally {
      setCriando(false);
    }
  }

  // Installments and card purchases may already sit in a future month; it still needs its bills.
  const vazio = rows !== null && !mesCriado(rows);
  const editar = (r: Lancamento) => setSheet({ open: true, editing: r });

  return (
    <>
      <PageHeader title="Lançamentos">
        <MonthSwitcher />
      </PageHeader>

      <div className="mb-4 space-y-2">
        <div className="relative">
          <svg
            viewBox="0 0 24 24"
            className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            type="search"
            className={`${inputCls} pl-10 pr-10`}
            placeholder="Buscar: mercado, aluguel, fixo, parcelado, 230…"
            value={consulta}
            onChange={(e) => setConsulta(e.target.value)}
            aria-label="Buscar lançamentos por nome, tipo ou valor"
          />
          {buscando && (
            <button
              onClick={() => setConsulta("")}
              className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-slate-400 hover:bg-slate-100"
              aria-label="Limpar busca"
            >
              ✕
            </button>
          )}
        </div>
        {buscando && <Chips options={ESCOPOS} value={escopo} onChange={setEscopo} />}
      </div>

      {buscando ? (
        <Resultados
          resultados={resultados}
          ordem={ordem}
          onOrdem={setOrdem}
          carregando={precisaTodos ? todos === null : rows === null}
          erro={precisaTodos ? erroBusca : error}
          cartoes={cartoes}
          onEdit={editar}
          onTogglePago={togglePago}
        />
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
              {KINDS.map((k) => (
                <button
                  key={k}
                  onClick={() => setAba(k)}
                  className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${aba === k ? "bg-white text-navy shadow-sm" : "text-slate-500"}`}
                >
                  {k}
                </button>
              ))}
            </div>
            <Chips options={FILTROS} value={filtro} onChange={setFiltro} />
          </div>

          <ErrorBox error={error} />
          {rows === null && !error && <Loading />}

          {vazio && (
            <Card className="mb-4 text-center">
              <p className="mb-1 font-semibold text-slate-800">{monthShort(mes)} ainda não tem as contas do mês</p>
              <p className="mb-4 text-sm text-slate-500">
                Copio as contas fixas, as variáveis e as receitas que repetem de {monthShort(mesAnterior(mes))}.
                Parcelas e compras no cartão já estão lá. Gastos e receitas &quot;só este mês&quot; não são copiados.
              </p>
              <button onClick={criarMes} disabled={criando} className={btnPrimary}>
                {criando ? "Criando…" : `Criar ${monthShort(mes)} a partir de ${monthShort(mesAnterior(mes))}`}
              </button>
              {erroCriar && <p className="mt-3 text-sm text-rose-700">{erroCriar}</p>}
            </Card>
          )}

          {rows && cartoes && kind === "despesa" && (
            <div className="mb-4">
              <Faturas mes={mes} rows={rows} cartoes={cartoes} onChanged={recarregar} onEdit={editar} />
            </div>
          )}

          {rows && rows.length > 0 && (
            <Card className="!p-0">
              <Cabecalho ordem={ordem} onChange={setOrdem} />
              <ul className="divide-y divide-slate-100">
                {ordenar(lista, ordem).map((r) => (
                  <Linha key={r.id} r={r} onEdit={editar} onTogglePago={togglePago} />
                ))}
                {lista.length === 0 && <li className="px-5 py-8 text-center text-sm text-slate-400">Nada aqui.</li>}
              </ul>
              <div className="flex items-center justify-between rounded-b-2xl bg-slate-50 px-4 py-3 text-sm sm:px-5">
                <span className="text-slate-500">
                  {lista.length} itens{kind === "despesa" && cartoes?.length ? " fora do cartão" : ""}
                </span>
                <span className="tabular-nums">
                  <span className="text-slate-500">Total </span>
                  <b>{brl(total)}</b>
                  <span className="ml-3 text-slate-500">{kind === "despesa" ? "Pago" : "Recebido"} </span>
                  <b>{brl(totalPago)}</b>
                </span>
              </div>
            </Card>
          )}
        </>
      )}

      <button
        onClick={() => setSheet({ open: true, editing: null })}
        className="fixed bottom-24 right-5 z-30 grid h-14 w-14 place-items-center rounded-full bg-navy text-3xl text-white shadow-lg hover:bg-navy-dark lg:bottom-8 lg:right-8"
        aria-label={`Nova ${kind}`}
      >
        +
      </button>

      <EntrySheet
        open={sheet.open}
        editing={sheet.editing}
        kind={sheet.editing?.kind ?? kind}
        mes={mes}
        onClose={() => setSheet({ open: false, editing: null })}
        onSaved={recarregar}
      />
    </>
  );
}

function Resultados({
  resultados,
  ordem,
  onOrdem,
  carregando,
  erro,
  cartoes,
  onEdit,
  onTogglePago,
}: {
  resultados: Lancamento[];
  ordem: Ordem;
  onOrdem: (o: Ordem) => void;
  carregando: boolean;
  erro: string | null;
  cartoes: Cartao[] | null;
  onEdit: (r: Lancamento) => void;
  onTogglePago: (r: Lancamento) => void;
}) {
  if (erro) return <ErrorBox error={erro} />;
  if (carregando) return <Loading />;
  const mostrados = ordenar(resultados, ordem).slice(0, MAX_RESULTADOS);
  const somar = (k: Kind) => resultados.filter((r) => r.kind === k).reduce((a, r) => a + r.valor, 0);
  const despesas = somar("despesa");
  const receitas = somar("receita");
  const nomeCartao = (id: string | null) => (id ? cartoes?.find((c) => c.id === id)?.nome : undefined);
  return (
    <Card className="!p-0">
      {resultados.length > 0 && <Cabecalho ordem={ordem} onChange={onOrdem} />}
      <ul className="divide-y divide-slate-100">
        {mostrados.map((r) => (
          <Linha key={r.id} r={r} onEdit={onEdit} onTogglePago={onTogglePago} mes cartao={nomeCartao(r.cartao_id)} />
        ))}
        {resultados.length === 0 && (
          <li className="px-5 py-8 text-center text-sm text-slate-400">
            Nada encontrado. Tente outra palavra ou um valor (ex.: 230).
          </li>
        )}
      </ul>
      {resultados.length > 0 && (
        <div className="flex items-center justify-between rounded-b-2xl bg-slate-50 px-4 py-3 text-sm sm:px-5">
          <span className="text-slate-500">
            {resultados.length} resultado{resultados.length > 1 ? "s" : ""}
            {resultados.length > MAX_RESULTADOS && ` (mostrando ${MAX_RESULTADOS})`}
          </span>
          <span className="tabular-nums">
            {despesas > 0 && (
              <>
                <span className="text-slate-500">Despesas </span>
                <b>{brl(despesas)}</b>
              </>
            )}
            {receitas > 0 && (
              <>
                <span className="ml-3 text-slate-500">Receitas </span>
                <b className="text-emerald-700">{brl(receitas)}</b>
              </>
            )}
          </span>
        </div>
      )}
    </Card>
  );
}

function Cabecalho({ ordem, onChange }: { ordem: Ordem; onChange: (o: Ordem) => void }) {
  const col = (campo: Campo, label: string, className: string) => {
    const ativo = ordem?.campo === campo;
    const seta = !ativo ? "↕" : (campo === "valor" ? ordem.dir === -1 : ordem.dir === 1) ? "↓" : "↑";
    return (
      <button
        type="button"
        onClick={() => onChange(proximaOrdem(ordem, campo))}
        className={`flex items-center gap-1 text-xs font-semibold uppercase tracking-wide ${className} ${
          ativo ? "text-navy" : "text-slate-400 hover:text-slate-600"
        }`}
        aria-label={`Ordenar por ${label}`}
      >
        {label}
        <span className={ativo ? "" : "opacity-50"}>{seta}</span>
      </button>
    );
  };
  return (
    <div className="flex items-center gap-3 rounded-t-2xl border-b border-slate-100 bg-slate-50 px-4 py-2 sm:px-5">
      {col("nome", "Nome", "min-w-0 flex-1")}
      {col("valor", "Valor", "justify-end")}
      {col("pago", "Pago", "w-20 shrink-0 justify-center")}
    </div>
  );
}

function Linha({
  r,
  onEdit,
  onTogglePago,
  mes = false,
  cartao,
}: {
  r: Lancamento;
  onEdit: (r: Lancamento) => void;
  onTogglePago: (r: Lancamento) => void;
  mes?: boolean;
  cartao?: string;
}) {
  const despesa = r.kind === "despesa";
  return (
    <li className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 sm:px-5">
      <button className="min-w-0 flex-1 text-left" onClick={() => onEdit(r)}>
        <p className="truncate font-medium text-slate-800">
          {mes && (
            <span className="mr-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">
              {monthShort(r.mes)}
            </span>
          )}
          {nomeLancamento(r)}
        </p>
        <p className="truncate text-xs text-slate-500">
          {[despesa ? r.categoria : "Receita", despesa ? r.tipo : r.tipo === "Pontual" ? "Só este mês" : "Todo mês", cartao && `💳 ${cartao}`].filter(Boolean).join(" · ")}
          {r.observacao && <span className="text-slate-400"> — {r.observacao}</span>}
        </p>
      </button>
      <p className={`font-semibold tabular-nums ${despesa ? "text-slate-900" : "text-emerald-700"}`}>{brl(r.valor)}</p>
      <button
        onClick={() => onTogglePago(r)}
        className={`w-20 shrink-0 rounded-full py-1 text-xs font-semibold ring-1 ${
          r.pago ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-white text-slate-500 ring-slate-300"
        }`}
        aria-label={r.pago ? "Marcar como não pago" : "Marcar como pago"}
      >
        {r.pago ? (despesa ? "✓ Pago" : "✓ Recebido") : despesa ? "Pagar" : "Receber"}
      </button>
    </li>
  );
}
