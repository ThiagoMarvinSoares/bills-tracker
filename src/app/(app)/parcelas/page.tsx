"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bar, Card, ErrorBox, Field, Loading, PageHeader, Sheet, btnPrimary, inputCls } from "@/components/ui";
import { CATEGORIAS } from "@/lib/constants";
import { cartaoPadrao, insertRows, lembrarCartao, linhasParcelas, useCartoes } from "@/lib/data";
import { supabase } from "@/lib/supabase/client";
import { addMonths, brl, monthKey, monthShort, parseMoney } from "@/lib/format";
import type { Lancamento } from "@/lib/types";

type Compra = {
  grupo: string;
  descricao: string;
  categoria: string | null;
  cartao_id: string | null;
  valor: number;
  total: number;
  ultima: string;
  restantes: Lancamento[];
};

export default function ParcelasPage() {
  const [rows, setRows] = useState<Lancamento[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [novo, setNovo] = useState(false);
  const hoje = monthKey();
  const { cartoes } = useCartoes();
  const nomeCartao = (id: string | null) => (id ? `💳 ${cartoes?.find((c) => c.id === id)?.nome ?? "cartão"}` : null);

  const reload = useCallback(async () => {
    const { data, error } = await supabase()
      .from("lancamentos")
      .select("*")
      .not("grupo", "is", null)
      .order("mes");
    if (error) setError(error.message);
    else setRows((data as Lancamento[]).map((r) => ({ ...r, valor: Number(r.valor) })));
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);

  const compras: Compra[] = useMemo(() => {
    const map = new Map<string, Lancamento[]>();
    for (const r of rows ?? []) map.set(r.grupo!, [...(map.get(r.grupo!) ?? []), r]);
    return [...map.entries()]
      .map(([grupo, xs]) => {
        const last = xs[xs.length - 1];
        return {
          grupo,
          descricao: last.descricao,
          categoria: last.categoria,
          cartao_id: last.cartao_id,
          valor: last.valor,
          total: last.parcela_total ?? xs.length,
          ultima: last.mes,
          restantes: xs.filter((x) => x.mes >= hoje && !x.pago),
        };
      })
      .sort((a, b) => a.ultima.localeCompare(b.ultima));
  }, [rows, hoje]);

  const ativas = compras.filter((c) => c.restantes.length > 0);
  // Cancelled purchases (open installments deleted) are not "paid off".
  const quitadas = compras.filter((c) => c.restantes.length === 0 && c.ultima < hoje);

  // 12-month outlook of installments, from this month (or the first month ahead that has any)
  const inicio = rows?.find((r) => r.mes >= hoje)?.mes ?? hoje;
  const meses = Array.from({ length: 12 }, (_, i) => addMonths(inicio, i));
  const porMes = meses.map((m) => (rows ?? []).filter((r) => r.mes === m).reduce((a, r) => a + r.valor, 0));
  const maxMes = Math.max(1, ...porMes);

  async function excluirFuturas(c: Compra) {
    if (!confirm(`Excluir as ${c.restantes.length} parcelas em aberto de "${c.descricao}"?`)) return;
    const { error } = await supabase().from("lancamentos").delete().in("id", c.restantes.map((r) => r.id));
    if (error) setError(error.message);
    reload();
  }

  return (
    <>
      <PageHeader title="Parcelas">
        <button onClick={() => setNovo(true)} className={btnPrimary}>
          + Nova compra parcelada
        </button>
      </PageHeader>
      <ErrorBox error={error} />
      {rows === null && !error && <Loading />}

      {rows && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Quanto sai em parcelas nos próximos meses" className="lg:col-span-2">
            <div className="flex h-40 items-end gap-1.5 sm:gap-3">
              {meses.map((m, i) => (
                <div key={m} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <span className="hidden text-[10px] tabular-nums text-slate-500 sm:block">
                    {porMes[i] > 0 ? brl(porMes[i], 0) : ""}
                  </span>
                  <div
                    className="w-full rounded-t-md bg-navy/80"
                    style={{ height: `${(porMes[i] / maxMes) * 100}%`, minHeight: porMes[i] > 0 ? 4 : 0 }}
                    title={`${monthShort(m)}: ${brl(porMes[i])}`}
                  />
                  <span className="text-[10px] text-slate-500">{monthShort(m).slice(0, 3)}</span>
                </div>
              ))}
            </div>
            {porMes[0] > 0 && (
              <p className="mt-3 text-sm text-slate-600">
                Hoje saem <b>{brl(porMes[0])}</b> por mês em parcelas. Em {monthShort(meses[11])} serão{" "}
                <b>{brl(porMes[11])}</b>: <b className="text-emerald-700">{brl(porMes[0] - porMes[11])}</b> a mais livres por mês.
              </p>
            )}
          </Card>

          {ativas.map((c) => {
            const pagas = c.total - c.restantes.length;
            return (
              <Card key={c.grupo}>
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-800">{c.descricao}</p>
                    <p className="text-xs text-slate-500">
                      {[c.categoria, nomeCartao(c.cartao_id), `${brl(c.valor)} por mês`].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                    termina {monthShort(c.ultima)}
                  </span>
                </div>
                <Bar value={pagas} max={c.total} color="bg-amber-500" />
                <div className="mt-2 flex justify-between text-sm">
                  <span className="text-slate-500">
                    {pagas}/{c.total} pagas
                  </span>
                  <span>
                    falta <b className="tabular-nums">{brl(c.restantes.reduce((a, r) => a + r.valor, 0))}</b>
                  </span>
                </div>
                <button onClick={() => excluirFuturas(c)} className="mt-3 text-xs text-slate-400 hover:text-rose-600">
                  Excluir parcelas em aberto
                </button>
              </Card>
            );
          })}

          {ativas.length === 0 && (
            <Card className="lg:col-span-2">
              <p className="text-center text-sm text-slate-500">Nenhuma parcela em aberto. 🎉</p>
            </Card>
          )}

          {quitadas.length > 0 && (
            <Card title="Quitadas" className="lg:col-span-2">
              <ul className="flex flex-wrap gap-2 text-sm">
                {quitadas.map((c) => (
                  <li key={c.grupo} className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">
                    ✓ {c.descricao} <span className="text-emerald-600/70">({monthShort(c.ultima)})</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      <NovaCompra open={novo} onClose={() => setNovo(false)} onSaved={reload} />
    </>
  );
}

function NovaCompra({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [n, setN] = useState("10");
  const [inicio, setInicio] = useState(monthKey().slice(0, 7));
  const [categoria, setCategoria] = useState<string>("Moradia");
  const { cartoes } = useCartoes();
  // null = not chosen yet -> default card; "" = boleto/carnê/débito.
  const [escolha, setEscolha] = useState<string | null>(null);
  const cartaoId = escolha ?? cartaoPadrao(cartoes)?.id ?? "";
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const v = parseMoney(valor);
  const total = parseInt(n, 10);
  const valido = descricao.trim() !== "" && v > 0 && total >= 1 && total <= 120;

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!valido) return;
    setSaving(true);
    setError(null);
    const rows = linhasParcelas({
      descricao: descricao.trim(),
      valores: Array.from({ length: total }, () => v),
      inicio: `${inicio}-01`,
      categoria,
      cartao_id: cartaoId || null,
    });
    try {
      await insertRows(rows);
      lembrarCartao(cartaoId || null);
      setDescricao("");
      setValor("");
      setEscolha(null);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Nova compra parcelada">
      <form onSubmit={salvar} className="space-y-4">
        <Field label="O que foi comprado">
          <input className={inputCls} value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: Máquina de lavar" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valor da parcela (R$)">
            <input className={inputCls} inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" />
          </Field>
          <Field label="Nº de parcelas">
            <input className={inputCls} inputMode="numeric" value={n} onChange={(e) => setN(e.target.value)} />
          </Field>
        </div>
        <Field label="Mês da 1ª parcela">
          <input type="month" className={inputCls} value={inicio} onChange={(e) => setInicio(e.target.value)} required />
        </Field>
        <Field label="Categoria">
          <select className={inputCls} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            {CATEGORIAS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Pago com">
          <select className={inputCls} value={cartaoId} onChange={(e) => setEscolha(e.target.value)}>
            <option value="">Boleto / carnê / débito</option>
            {(cartoes ?? [])
              .filter((c) => c.ativo)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  💳 {c.nome}
                </option>
              ))}
          </select>
        </Field>
        {valido && (
          <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
            {total}× {brl(v)} = <b>{brl(v * total)}</b>, de {monthShort(`${inicio}-01`)} a{" "}
            {monthShort(addMonths(`${inicio}-01`, total - 1))}.
          </p>
        )}
        {error && <p className="text-sm text-rose-700">Erro: {error}</p>}
        <button type="submit" disabled={!valido || saving || cartoes === null} className={`${btnPrimary} w-full`}>
          {saving ? "Salvando…" : "Criar parcelas"}
        </button>
      </form>
    </Sheet>
  );
}
