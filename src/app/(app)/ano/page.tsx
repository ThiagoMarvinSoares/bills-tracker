"use client";

import { useState } from "react";
import { useMes } from "@/components/MonthProvider";
import { Card, ErrorBox, Loading, PageHeader } from "@/components/ui";
import { resumir, useRange } from "@/lib/data";
import { brl, monthShort, parseKey } from "@/lib/format";

export default function AnoPage() {
  const { mes, setMes } = useMes();
  const [ano, setAno] = useState(parseKey(mes).y);
  const { rows, error } = useRange(`${ano}-01-01`, `${ano}-12-01`);

  const meses = Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, "0")}-01`);
  let acumulado = 0;
  const dados = meses.map((m) => {
    const r = resumir((rows ?? []).filter((x) => x.mes === m));
    acumulado += r.saldo;
    return { mes: m, ...r, acumulado };
  });
  const max = Math.max(1, ...dados.map((d) => Math.max(d.receitas, d.despesas)));
  const tot = {
    rec: dados.reduce((a, d) => a + d.receitas, 0),
    desp: dados.reduce((a, d) => a + d.despesas, 0),
  };

  const btn = "grid h-10 w-10 place-items-center rounded-full text-xl text-slate-600 hover:bg-slate-200";

  return (
    <>
      <PageHeader title="Visão do ano">
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-slate-200 sm:inline-flex">
          <button className={btn} onClick={() => setAno(ano - 1)} aria-label="Ano anterior">‹</button>
          <span className="min-w-20 text-center font-semibold">{ano}</span>
          <button className={btn} onClick={() => setAno(ano + 1)} aria-label="Próximo ano">›</button>
        </div>
      </PageHeader>
      <ErrorBox error={error} />
      {rows === null && !error && <Loading />}

      {rows && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            {[
              { l: "Receitas", v: tot.rec, c: "text-emerald-700" },
              { l: "Despesas", v: tot.desp, c: "text-rose-600" },
              { l: "Sobra no ano", v: tot.rec - tot.desp, c: "text-navy" },
            ].map((k) => (
              <div key={k.l} className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200 sm:p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 sm:text-xs">{k.l}</p>
                <p className={`mt-1 truncate text-base font-bold tabular-nums sm:text-2xl ${k.c}`}>{brl(k.v, 0)}</p>
              </div>
            ))}
          </div>

          <Card title="Receitas x despesas" action={
            <span className="flex gap-3 text-xs text-slate-500">
              <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-emerald-500" />Receitas</span>
              <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-rose-400" />Despesas</span>
            </span>
          }>
            <div className="flex h-44 items-end gap-1 sm:gap-3">
              {dados.map((d) => (
                <button
                  key={d.mes}
                  onClick={() => setMes(d.mes)}
                  className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                  title={`${monthShort(d.mes)}: sobra ${brl(d.saldo)}`}
                >
                  <div className="flex h-full w-full items-end justify-center gap-0.5">
                    <div className="w-1/2 max-w-4 rounded-t bg-emerald-500" style={{ height: `${(d.receitas / max) * 100}%` }} />
                    <div className="w-1/2 max-w-4 rounded-t bg-rose-400" style={{ height: `${(d.despesas / max) * 100}%` }} />
                  </div>
                  <span className={`text-[10px] ${d.mes === mes ? "font-bold text-navy" : "text-slate-500"}`}>
                    {monthShort(d.mes).slice(0, 3)}
                  </span>
                </button>
              ))}
            </div>
          </Card>

          <Card className="!p-0 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Mês</th>
                    <th className="px-4 py-3 text-right">Receitas</th>
                    <th className="px-4 py-3 text-right">Despesas</th>
                    <th className="px-4 py-3 text-right">Sobra</th>
                    <th className="px-4 py-3 text-right">Acumulado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {dados.map((d) => (
                    <tr key={d.mes} className={d.mes === mes ? "bg-sky-50" : ""}>
                      <td className="px-4 py-2.5 font-medium">{monthShort(d.mes)}</td>
                      <td className="px-4 py-2.5 text-right text-emerald-700">{brl(d.receitas, 0)}</td>
                      <td className="px-4 py-2.5 text-right text-rose-600">{brl(d.despesas, 0)}</td>
                      <td className={`px-4 py-2.5 text-right font-semibold ${d.saldo < 0 ? "text-rose-600" : ""}`}>{brl(d.saldo, 0)}</td>
                      <td className="px-4 py-2.5 text-right text-slate-600">{brl(d.acumulado, 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <p className="text-xs text-slate-400">
            O ano só conta o que está lançado: gastos de época (IPVA, IPTU, material escolar, presentes) entram como Pontual no mês certo.
          </p>
        </div>
      )}
    </>
  );
}
