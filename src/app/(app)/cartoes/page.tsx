"use client";

import { useEffect, useState } from "react";
import { EntrySheet } from "@/components/EntrySheet";
import { Faturas } from "@/components/Faturas";
import { MonthSwitcher, useMes } from "@/components/MonthProvider";
import { Card, ErrorBox, Field, Loading, PageHeader, Sheet, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { useCartoes, useRange } from "@/lib/data";
import { addMonths, brl, monthShort } from "@/lib/format";
import { supabase } from "@/lib/supabase/client";
import type { Cartao, Lancamento } from "@/lib/types";

const PROXIMOS = 6;

export default function CartoesPage() {
  const { mes } = useMes();
  const { cartoes, error: errCartoes, reload: reloadCartoes } = useCartoes();
  const ate = addMonths(mes, PROXIMOS - 1);
  const { rows, error, reload } = useRange(mes, ate);
  const [editCartao, setEditCartao] = useState<{ open: boolean; cartao: Cartao | null }>({ open: false, cartao: null });
  const [editItem, setEditItem] = useState<Lancamento | null>(null);

  const doMes = (rows ?? []).filter((r) => r.mes === mes);
  const meses = Array.from({ length: PROXIMOS }, (_, i) => addMonths(mes, i));
  const ativos = (cartoes ?? []).filter((c) => c.ativo);
  const totalCartaoMes = (id: string, m: string) =>
    (rows ?? []).filter((r) => r.cartao_id === id && r.mes === m).reduce((a, r) => a + r.valor, 0);

  return (
    <>
      <PageHeader title="Cartões">
        <MonthSwitcher />
      </PageHeader>
      <ErrorBox error={errCartoes ?? error} />
      {(cartoes === null || rows === null) && !(errCartoes ?? error) && <Loading />}

      {cartoes && rows && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="lg:col-span-2">
            <Faturas mes={mes} rows={doMes} cartoes={cartoes} onChanged={reload} onEdit={setEditItem} />
          </div>

          {ativos.length > 0 && (
            <Card title="Próximas faturas" className="lg:col-span-2">
              <p className="-mt-2 mb-3 text-xs text-slate-500">Só o que já está lançado: parcelas e compras feitas.</p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-sm tabular-nums">
                  <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="py-2 pr-3 font-semibold">Cartão</th>
                      {meses.map((m) => (
                        <th key={m} className="px-2 py-2 text-right font-semibold">
                          {monthShort(m)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ativos.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2 pr-3 font-medium text-slate-700">{c.nome}</td>
                        {meses.map((m) => {
                          const v = totalCartaoMes(c.id, m);
                          return (
                            <td key={m} className={`px-2 py-2 text-right ${v ? "text-slate-800" : "text-slate-300"}`}>
                              {v ? brl(v, 0) : "–"}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    <tr className="font-semibold">
                      <td className="py-2 pr-3">Total</td>
                      {meses.map((m) => (
                        <td key={m} className="px-2 py-2 text-right">
                          {brl(
                            ativos.reduce((a, c) => a + totalCartaoMes(c.id, m), 0),
                            0,
                          )}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card
            title="Cartões cadastrados"
            className="lg:col-span-2"
            action={
              <button onClick={() => setEditCartao({ open: true, cartao: null })} className="text-sm font-semibold text-navy">
                + Adicionar
              </button>
            }
          >
            <ul className="divide-y divide-slate-100">
              {ativos.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => setEditCartao({ open: true, cartao: c })}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left"
                  >
                    <span className="font-medium text-slate-800">💳 {c.nome}</span>
                    <span className="text-xs text-slate-500">
                      {c.dia_fechamento ? `fecha dia ${c.dia_fechamento}` : "sem dia de fechamento"}
                      {c.dia_vencimento ? ` · vence dia ${c.dia_vencimento}` : ""}
                    </span>
                  </button>
                </li>
              ))}
              {ativos.length === 0 && <li className="py-6 text-center text-sm text-slate-400">Nenhum cartão ainda.</li>}
            </ul>
          </Card>
        </div>
      )}

      <CartaoSheet
        open={editCartao.open}
        cartao={editCartao.cartao}
        onClose={() => setEditCartao({ open: false, cartao: null })}
        onSaved={() => {
          reloadCartoes();
          reload();
        }}
      />
      <EntrySheet
        open={editItem !== null}
        editing={editItem}
        kind="despesa"
        mes={mes}
        onClose={() => setEditItem(null)}
        onSaved={reload}
      />
    </>
  );
}

function dia(v: string): number | null {
  const n = parseInt(v, 10);
  return n >= 1 && n <= 31 ? n : null;
}

function CartaoSheet({
  open,
  cartao,
  onClose,
  onSaved,
}: {
  open: boolean;
  cartao: Cartao | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [nome, setNome] = useState("");
  const [fechamento, setFechamento] = useState("");
  const [vencimento, setVencimento] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNome(cartao?.nome ?? "");
    setFechamento(cartao?.dia_fechamento?.toString() ?? "");
    setVencimento(cartao?.dia_vencimento?.toString() ?? "");
  }, [open, cartao]);

  const diaInvalido = (v: string) => v.trim() !== "" && dia(v) === null;
  const valido = nome.trim() !== "" && !diaInvalido(fechamento) && !diaInvalido(vencimento);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!valido) return;
    setSaving(true);
    const payload = { nome: nome.trim(), dia_fechamento: dia(fechamento), dia_vencimento: dia(vencimento) };
    const { error } = cartao
      ? await supabase().from("cartoes").update(payload).eq("id", cartao.id)
      : await supabase().from("cartoes").insert({ ...payload, ativo: true });
    setSaving(false);
    if (error) return setError(error.message);
    onSaved();
    onClose();
  }

  async function remover() {
    if (!cartao) return;
    setSaving(true);
    const { data, error: e1 } = await supabase().from("lancamentos").select("id").eq("cartao_id", cartao.id).limit(1);
    if (e1) {
      setSaving(false);
      return setError(e1.message);
    }
    const temCompras = (data as unknown[]).length > 0;
    const pergunta = temCompras
      ? `"${cartao.nome}" tem compras lançadas. Ele sai das opções, mas as compras e faturas antigas continuam. Remover?`
      : `Remover "${cartao.nome}"?`;
    if (!confirm(pergunta)) return setSaving(false);
    // With purchases the card is only hidden, so past bills keep their name.
    const { error } = temCompras
      ? await supabase().from("cartoes").update({ ativo: false }).eq("id", cartao.id)
      : await supabase().from("cartoes").delete().eq("id", cartao.id);
    setSaving(false);
    if (error) return setError(error.message);
    onSaved();
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} title={cartao ? "Editar cartão" : "Novo cartão"}>
      <form onSubmit={salvar} className="space-y-4">
        <Field label="Nome do cartão">
          <input
            className={inputCls}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex.: Visa do Fulano"
            autoFocus={!cartao}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Dia que fecha" hint="Compras a partir desse dia vão para a fatura seguinte.">
            <input className={inputCls} inputMode="numeric" value={fechamento} onChange={(e) => setFechamento(e.target.value)} placeholder="Ex.: 25" />
          </Field>
          <Field label="Dia que vence">
            <input className={inputCls} inputMode="numeric" value={vencimento} onChange={(e) => setVencimento(e.target.value)} placeholder="Ex.: 5" />
          </Field>
        </div>
        {(diaInvalido(fechamento) || diaInvalido(vencimento)) && (
          <p className="text-sm text-rose-700">Os dias precisam ser de 1 a 31.</p>
        )}
        {error && <p className="text-sm text-rose-700">Erro: {error}</p>}
        <div className="flex gap-2">
          {cartao && (
            <button type="button" onClick={remover} disabled={saving} className={`${btnGhost} text-rose-600`}>
              Remover
            </button>
          )}
          <button className={`${btnPrimary} flex-1`} disabled={!valido || saving}>
            {saving ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
