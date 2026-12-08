"use client";

import Link from "next/link";
import { useState } from "react";
import { faturas, nomeLancamento, pagarFatura } from "@/lib/data";
import { brl, monthShort } from "@/lib/format";
import type { Cartao, Lancamento } from "@/lib/types";
import { Card } from "./ui";

/**
 * One line per card with the month's bill total; tap to see the purchases,
 * "Pagar fatura" marks all of them as paid.
 */
export function Faturas({
  mes,
  rows,
  cartoes,
  onChanged,
  onEdit,
}: {
  mes: string;
  rows: Lancamento[];
  cartoes: Cartao[];
  onChanged: () => void;
  onEdit?: (r: Lancamento) => void;
}) {
  const [aberto, setAberto] = useState<string | null>(null);
  const [salvando, setSalvando] = useState<string | null>(null);
  const lista = faturas(rows, cartoes);
  const total = lista.reduce((a, f) => a + f.total, 0);

  if (cartoes.length === 0) {
    return (
      <Card title="Cartões">
        <p className="text-sm text-slate-500">
          Nenhum cartão cadastrado.{" "}
          <Link href="/cartoes" className="font-medium text-navy underline">
            Cadastrar cartões
          </Link>
        </p>
      </Card>
    );
  }

  async function pagar(f: (typeof lista)[number]) {
    setSalvando(f.cartao.id);
    try {
      await pagarFatura(f.cartao.id, mes, !f.pago);
    } catch (e) {
      alert(`Não foi possível salvar: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSalvando(null);
      onChanged();
    }
  }

  return (
    <Card
      title={`Faturas de ${monthShort(mes)}`}
      action={<span className="text-sm font-semibold tabular-nums text-slate-700">{brl(total)}</span>}
    >
      <ul className="divide-y divide-slate-100">
        {lista.map((f) => (
          <li key={f.cartao.id} className="py-2.5">
            <div className="flex items-center gap-3">
              <button
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
                onClick={() => setAberto(aberto === f.cartao.id ? null : f.cartao.id)}
                aria-expanded={aberto === f.cartao.id}
              >
                <span className="grid h-8 w-11 shrink-0 place-items-center rounded-md bg-gradient-to-br from-navy to-sky-700 text-[10px] font-bold text-white">
                  💳
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium text-slate-800">{f.cartao.nome}</span>
                  <span className="block text-xs text-slate-500">
                    {f.itens.length === 0 ? "sem compras" : `${f.itens.length} compra${f.itens.length > 1 ? "s" : ""}`}
                    {f.cartao.dia_vencimento && ` · vence dia ${f.cartao.dia_vencimento}`}
                  </span>
                </span>
              </button>
              <span className="font-semibold tabular-nums text-slate-900">{brl(f.total)}</span>
              {f.itens.length > 0 && (
                <button
                  onClick={() => pagar(f)}
                  disabled={salvando === f.cartao.id}
                  className={`w-24 shrink-0 rounded-full py-1 text-xs font-semibold ring-1 disabled:opacity-50 ${
                    f.pago ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-white text-slate-500 ring-slate-300"
                  }`}
                >
                  {f.pago ? "✓ Paga" : "Pagar fatura"}
                </button>
              )}
            </div>
            {aberto === f.cartao.id && f.itens.length > 0 && (
              <ul className="mt-2 space-y-1 rounded-xl bg-slate-50 p-3 text-sm">
                {f.itens.map((r) => (
                  <li key={r.id}>
                    <button
                      className="flex w-full justify-between gap-3 text-left disabled:cursor-default"
                      onClick={() => onEdit?.(r)}
                      disabled={!onEdit}
                    >
                      <span className="min-w-0 truncate text-slate-700">
                        {nomeLancamento(r)} <span className="text-slate-400">· {r.categoria}</span>
                      </span>
                      <span className="tabular-nums text-slate-600">{brl(r.valor)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
