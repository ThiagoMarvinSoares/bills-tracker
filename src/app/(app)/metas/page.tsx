"use client";

import { useCallback, useEffect, useState } from "react";
import { useMes } from "@/components/MonthProvider";
import { Bar, Card, ErrorBox, Field, Loading, PageHeader, Sheet, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { resumir, useRange } from "@/lib/data";
import { brl, monthKey, monthLong, monthShort, monthsBetween, moneyInput, parseMoney, pct } from "@/lib/format";
import { supabase } from "@/lib/supabase/client";
import type { Meta } from "@/lib/types";

function porMes(m: Meta, hoje: string) {
  const falta = Math.max(0, m.alvo - m.guardado);
  if (!m.prazo || falta === 0) return 0;
  return falta / Math.max(1, monthsBetween(hoje, m.prazo));
}

export default function MetasPage() {
  const { mes } = useMes();
  const hoje = monthKey();
  const [metas, setMetas] = useState<Meta[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ open: boolean; editing: Meta | null }>({ open: false, editing: null });
  const [guardar, setGuardar] = useState<Meta | null>(null);
  const { rows } = useRange(mes, mes);
  const saldo = rows ? resumir(rows).saldo : null;

  const reload = useCallback(async () => {
    const { data, error } = await supabase().from("metas").select("*").order("created_at");
    if (error) setError(error.message);
    else
      setMetas(
        (data as Meta[]).map((m) => ({ ...m, alvo: Number(m.alvo), guardado: Number(m.guardado) })),
      );
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);

  const totalMes = (metas ?? []).reduce((a, m) => a + porMes(m, hoje), 0);

  return (
    <>
      <PageHeader title="Metas">
        <button onClick={() => setSheet({ open: true, editing: null })} className={btnPrimary}>
          + Nova meta
        </button>
      </PageHeader>
      <ErrorBox error={error} />
      {metas === null && !error && <Loading />}

      {metas && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card title="Cabe no orçamento?" className="lg:order-last">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Sobra em {monthShort(mes)}</dt>
                <dd className="font-semibold tabular-nums">{saldo === null ? "…" : brl(saldo)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Guardar por mês nas metas</dt>
                <dd className="font-semibold tabular-nums">{brl(totalMes)}</dd>
              </div>
              {saldo !== null && (
                <div className="flex justify-between border-t border-slate-100 pt-2">
                  <dt className="font-medium text-slate-700">Sobra depois das metas</dt>
                  <dd className={`font-bold tabular-nums ${saldo - totalMes >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                    {brl(saldo - totalMes)}
                  </dd>
                </div>
              )}
            </dl>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
            {metas.map((m) => {
              const p = m.alvo > 0 ? m.guardado / m.alvo : 0;
              return (
                <Card key={m.id}>
                  <div className="mb-1 flex items-start justify-between gap-2">
                    <button className="text-left" onClick={() => setSheet({ open: true, editing: m })}>
                      <p className="font-semibold text-slate-800">{m.nome}</p>
                      {m.prazo && <p className="text-xs text-slate-500">até {monthLong(m.prazo).toLowerCase()}</p>}
                    </button>
                    <span className="text-sm font-semibold text-emerald-700">{pct(Math.min(1, p))}</span>
                  </div>
                  <p className="mb-2 text-sm tabular-nums">
                    <b>{brl(m.guardado, 0)}</b> <span className="text-slate-400">de {brl(m.alvo, 0)}</span>
                  </p>
                  <Bar value={m.guardado} max={m.alvo} color="bg-emerald-500" />
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">
                      {porMes(m, hoje) > 0 ? (
                        <>
                          guardar <b className="text-slate-700">{brl(porMes(m, hoje), 0)}</b>/mês
                        </>
                      ) : p >= 1 ? (
                        "Meta atingida 🎉"
                      ) : (
                        "sem prazo"
                      )}
                    </span>
                    <button onClick={() => setGuardar(m)} className="rounded-lg bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-100">
                      + Guardar
                    </button>
                  </div>
                  {m.observacao && <p className="mt-2 text-xs text-slate-400">{m.observacao}</p>}
                </Card>
              );
            })}
          </div>
        </div>
      )}

      <MetaSheet
        open={sheet.open}
        editing={sheet.editing}
        onClose={() => setSheet({ open: false, editing: null })}
        onSaved={reload}
      />
      <GuardarSheet meta={guardar} onClose={() => setGuardar(null)} onSaved={reload} />
    </>
  );
}

function GuardarSheet({ meta, onClose, onSaved }: { meta: Meta | null; onClose: () => void; onSaved: () => void }) {
  const [valor, setValor] = useState("");
  const [error, setError] = useState<string | null>(null);
  const v = parseMoney(valor);
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!meta || Number.isNaN(v) || v === 0) return;
    // Re-read right before writing so a deposit made on the other phone is not overwritten.
    const { data: atual, error: e1 } = await supabase().from("metas").select("guardado").eq("id", meta.id).single();
    if (e1) return setError(e1.message);
    const { error } = await supabase()
      .from("metas")
      .update({ guardado: Number(atual.guardado) + v })
      .eq("id", meta.id);
    if (error) return setError(error.message);
    setValor("");
    onSaved();
    onClose();
  }
  return (
    <Sheet open={meta !== null} onClose={onClose} title={`Guardar em ${meta?.nome ?? ""}`}>
      <form onSubmit={salvar} className="space-y-4">
        <Field label="Quanto guardou agora (R$)" hint="Use valor negativo para retirar.">
          <input className={inputCls} inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} autoFocus placeholder="0,00" />
        </Field>
        {error && <p className="text-sm text-rose-700">Erro: {error}</p>}
        <button className={`${btnPrimary} w-full`} disabled={Number.isNaN(v) || v === 0}>
          Salvar
        </button>
      </form>
    </Sheet>
  );
}

function MetaSheet({
  open,
  editing,
  onClose,
  onSaved,
}: {
  open: boolean;
  editing: Meta | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [nome, setNome] = useState("");
  const [alvo, setAlvo] = useState("");
  const [guardado, setGuardado] = useState("");
  const [prazo, setPrazo] = useState("");
  const [obs, setObs] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNome(editing?.nome ?? "");
    setAlvo(moneyInput(editing?.alvo));
    setGuardado(moneyInput(editing?.guardado ?? 0));
    setPrazo(editing?.prazo?.slice(0, 7) ?? "");
    setObs(editing?.observacao ?? "");
  }, [open, editing]);

  const alvoN = parseMoney(alvo);
  const guardN = guardado.trim() === "" ? 0 : parseMoney(guardado);
  const valido = nome.trim() !== "" && alvoN > 0 && !Number.isNaN(guardN);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!valido) return;
    const payload = {
      nome: nome.trim(),
      alvo: alvoN,
      guardado: guardN,
      prazo: prazo ? `${prazo}-01` : null,
      observacao: obs.trim() || null,
    };
    const q = editing
      ? supabase().from("metas").update(payload).eq("id", editing.id)
      : supabase().from("metas").insert(payload);
    const { error } = await q;
    if (error) return setError(error.message);
    onSaved();
    onClose();
  }

  async function excluir() {
    if (!editing || !confirm(`Excluir a meta "${editing.nome}"?`)) return;
    const { error } = await supabase().from("metas").delete().eq("id", editing.id);
    if (error) return setError(error.message);
    onSaved();
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} title={editing ? "Editar meta" : "Nova meta"}>
      <form onSubmit={salvar} className="space-y-4">
        <Field label="Nome">
          <input className={inputCls} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Reserva de emergência" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valor alvo (R$)">
            <input className={inputCls} inputMode="decimal" value={alvo} onChange={(e) => setAlvo(e.target.value)} />
          </Field>
          <Field label="Já guardado (R$)">
            <input className={inputCls} inputMode="decimal" value={guardado} onChange={(e) => setGuardado(e.target.value)} />
          </Field>
        </div>
        <Field label="Prazo (opcional)">
          <input type="month" className={inputCls} value={prazo} onChange={(e) => setPrazo(e.target.value)} />
        </Field>
        <Field label="Observação">
          <input className={inputCls} value={obs} onChange={(e) => setObs(e.target.value)} />
        </Field>
        {error && <p className="text-sm text-rose-700">Erro: {error}</p>}
        <div className="flex gap-2">
          {editing && (
            <button type="button" onClick={excluir} className={`${btnGhost} text-rose-600`}>
              Excluir
            </button>
          )}
          <button className={`${btnPrimary} flex-1`} disabled={!valido}>
            Salvar
          </button>
        </div>
      </form>
    </Sheet>
  );
}
