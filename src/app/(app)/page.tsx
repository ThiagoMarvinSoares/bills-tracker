"use client";

import Link from "next/link";
import { useState } from "react";
import { EntrySheet } from "@/components/EntrySheet";
import { MonthSwitcher, useMes } from "@/components/MonthProvider";
import { Faturas } from "@/components/Faturas";
import { QuickAdd } from "@/components/QuickAdd";
import { Bar, Card, ErrorBox, Loading, PageHeader } from "@/components/ui";
import { TIPO_CORES } from "@/lib/constants";
import { resumir, useCartoes, useRange } from "@/lib/data";
import { brl, pct } from "@/lib/format";

function Kpi({
  label,
  value,
  sub,
  color,
  action,
}: {
  label: string;
  value: string;
  sub?: string;
  color: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="mb-2 flex items-center justify-between">
        <div className={`h-1 w-8 rounded-full ${color}`} />
        {action}
      </div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 truncate text-xl font-bold text-slate-900 sm:text-2xl">{value}</p>
      {sub && <p className="mt-0.5 truncate text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

export default function ResumoPage() {
  const { mes } = useMes();
  const { rows, error, reload } = useRange(mes, mes);
  const { cartoes } = useCartoes();
  const [novaReceita, setNovaReceita] = useState(false);
  const r = rows ? resumir(rows) : null;
  const totalCategorias = r ? r.porCategoria.reduce((a, c) => a + c.total, 0) : 0;
  // Bars are relative to the biggest category so the ranking reads at a glance.
  const maiorCategoria = r?.porCategoria[0]?.total ?? 0;

  return (
    <>
      <PageHeader title="Resumo">
        <MonthSwitcher />
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="lg:col-span-2">
          <QuickAdd onSaved={reload} />
        </div>

        <ErrorBox error={error} />
        {!r && !error && <Loading />}

        {r && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:col-span-2 lg:grid-cols-4">
              <Kpi
                label="Receitas"
                value={brl(r.receitas)}
                sub={`Recebido: ${brl(r.recebido)}`}
                color="bg-emerald-600"
                action={
                  <button
                    onClick={() => setNovaReceita(true)}
                    className="-my-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
                  >
                    + Receita
                  </button>
                }
              />
              <Kpi label="Despesas" value={brl(r.despesas)} sub={`Já pago: ${brl(r.pago)}`} color="bg-rose-500" />
              <Kpi
                label="Sobra"
                value={brl(r.saldo)}
                sub={r.receitas > 0 ? `${pct(r.saldo / r.receitas)} da renda` : undefined}
                color={r.saldo >= 0 ? "bg-navy" : "bg-rose-600"}
              />
              <Kpi
                label="A pagar"
                value={brl(r.aPagar)}
                sub={r.aPagarQtd === 0 ? "Tudo pago" : `${r.aPagarQtd} conta${r.aPagarQtd > 1 ? "s" : ""} em aberto`}
                color="bg-amber-500"
              />
            </div>

            <Card
              title="Por categoria"
              action={<span className="text-xs text-slate-400">% das despesas</span>}
              className="lg:row-span-2"
            >
              {r.porCategoria.length === 0 && (
                <p className="text-sm text-slate-500">
                  Nada lançado neste mês.{" "}
                  <Link href="/lancamentos" className="font-medium text-navy underline">
                    Criar o mês
                  </Link>
                </p>
              )}
              <ul className="space-y-3.5">
                {r.porCategoria.map((c) => {
                  const parte = totalCategorias > 0 ? c.total / totalCategorias : 0;
                  return (
                    <li key={c.nome}>
                      <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                        <span className="font-medium text-slate-700">{c.nome}</span>
                        <span className="tabular-nums">
                          <span className="font-semibold text-slate-800">{brl(c.total)}</span>
                          <span className="ml-2 inline-block w-11 text-right text-xs text-slate-400">{pct(parte)}</span>
                        </span>
                      </div>
                      <Bar value={c.total} max={maiorCategoria} color="bg-navy" />
                    </li>
                  );
                })}
              </ul>
            </Card>

            {cartoes && <Faturas mes={mes} rows={rows!} cartoes={cartoes} onChanged={reload} />}

            <Card title="Tipo de gasto">
              <div className="mb-3 flex h-3 overflow-hidden rounded-full bg-slate-100">
                {r.porTipo.map((t) => (
                  <div
                    key={t.nome}
                    className={TIPO_CORES[t.nome]}
                    style={{ width: `${(t.total / r.despesas) * 100}%` }}
                    title={t.nome}
                  />
                ))}
              </div>
              <ul className="grid grid-cols-2 gap-2 text-sm">
                {r.porTipo.map((t) => (
                  <li key={t.nome} className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${TIPO_CORES[t.nome]}`} />
                    <span className="text-slate-700">{t.nome}</span>
                    <span className="ml-auto tabular-nums text-slate-500">{pct(t.total / r.despesas)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </>
        )}
      </div>
      <EntrySheet
        open={novaReceita}
        editing={null}
        kind="receita"
        mes={mes}
        onClose={() => setNovaReceita(false)}
        onSaved={reload}
      />
    </>
  );
}
