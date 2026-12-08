"use client";

import Link from "next/link";
import { useState } from "react";
import { CATEGORIAS } from "@/lib/constants";
import { cartaoPadrao, dividir, insertRows, lembrarCartao, linhasParcelas, mesDaFatura, useCartoes } from "@/lib/data";
import { addMonths, brl, dateKey, monthKey, monthShort, parseMoney } from "@/lib/format";
import { Card, Chips, Field, btnPrimary, inputCls } from "./ui";

const FORMAS = ["À vista", "Parcelado"] as const;
const VEZES = Array.from({ length: 23 }, (_, i) => i + 2); // 2x … 24x

export function QuickAdd({ onSaved }: { onSaved: () => void }) {
  const { cartoes } = useCartoes();
  const ativos = (cartoes ?? []).filter((c) => c.ativo);

  const [valor, setValor] = useState("");
  const [categoria, setCategoria] = useState("");
  const [descricao, setDescricao] = useState("");
  // null = not chosen yet -> default card; "" = débito/PIX; otherwise a card id.
  const [escolha, setEscolha] = useState<string | null>(null);
  const [data, setData] = useState(dateKey());
  const [forma, setForma] = useState<(typeof FORMAS)[number]>("À vista");
  const [vezes, setVezes] = useState(10);
  const [inicioManual, setInicioManual] = useState<string | null>(null);
  const [mais, setMais] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const cartao =
    escolha === null ? cartaoPadrao(cartoes) : escolha === "" ? null : (ativos.find((c) => c.id === escolha) ?? null);
  const parcelado = forma === "Parcelado";
  const n = parseMoney(valor);
  const valido = n > 0 && categoria !== "";
  const parcelas = parcelado && n > 0 ? dividir(n, vezes) : [];

  // Card purchases go to the bill they fall into; the user can still pick another month.
  const mesSugerido = cartao ? mesDaFatura(data, cartao) : monthKey();
  const inicio = inicioManual ?? mesSugerido.slice(0, 7);
  const ultimoMes = addMonths(`${inicio}-01`, vezes - 1);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!valido) return;
    setSaving(true);
    setMsg(null);
    const nome = descricao.trim() || categoria;
    const onde = cartao ? ` no ${cartao.nome}` : "";
    try {
      if (parcelado) {
        await insertRows(
          linhasParcelas({
            descricao: nome,
            valores: parcelas,
            inicio: `${inicio}-01`,
            categoria,
            cartao_id: cartao?.id ?? null,
          }),
        );
        setMsg({
          ok: true,
          text: `${nome}${onde}: ${vezes}× de ${brl(parcelas[0])}, de ${monthShort(`${inicio}-01`)} a ${monthShort(ultimoMes)}.`,
        });
      } else if (cartao) {
        const mes = `${inicio}-01`;
        await insertRows([
          {
            kind: "despesa",
            mes,
            data,
            descricao: nome,
            categoria,
            tipo: "Pontual",
            valor: n,
            pago: false, // paid together with the card bill
            observacao: null,
            grupo: null,
            cartao_id: cartao.id,
            parcela_atual: null,
            parcela_total: null,
          },
        ]);
        setMsg({ ok: true, text: `${brl(n)}${onde}, na fatura de ${monthShort(mes)}.` });
      } else {
        const [y, m, d] = data.split("-").map(Number);
        const mes = monthKey(new Date(y, m - 1, d));
        await insertRows([
          {
            kind: "despesa",
            mes,
            data,
            descricao: nome,
            categoria,
            tipo: "Pontual", // a one-off purchase: not copied to next month
            valor: n,
            pago: true,
            observacao: null,
            grupo: null,
            cartao_id: null,
            parcela_atual: null,
            parcela_total: null,
          },
        ]);
        setMsg({ ok: true, text: `${brl(n)} em ${categoria} lançado em ${monthShort(mes)}.` });
      }
      lembrarCartao(cartao?.id ?? null);
      setValor("");
      setDescricao("");
      setCategoria("");
      setForma("À vista");
      setInicioManual(null);
      setEscolha(null);
      onSaved();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Lançar gasto">
      <form onSubmit={salvar} className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">R$</span>
            <input
              className={`${inputCls} pl-10 text-lg font-semibold`}
              inputMode="decimal"
              placeholder={parcelado ? "total" : "0,00"}
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              aria-label={parcelado ? "Valor total da compra" : "Valor"}
            />
          </div>
          <select
            className={inputCls}
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
            aria-label="Categoria"
          >
            <option value="" disabled>
              Categoria…
            </option>
            {CATEGORIAS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            className={`${inputCls} col-span-2 sm:col-span-1`}
            value={cartao?.id ?? ""}
            onChange={(e) => {
              setEscolha(e.target.value);
              setInicioManual(null);
            }}
            aria-label="Pago com"
          >
            <option value="">Débito / PIX</option>
            {ativos.map((c) => (
              <option key={c.id} value={c.id}>
                💳 {c.nome}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Chips options={FORMAS} value={forma} onChange={setForma} />
          {cartoes && ativos.length === 0 && (
            <Link href="/cartoes" className="text-xs font-medium text-navy underline">
              Cadastrar cartões
            </Link>
          )}
        </div>

        {(parcelado || cartao) && (
          <div className="space-y-3 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
            {parcelado && (
              <Field label="O que foi comprado / qual a dívida">
                <input
                  className={inputCls}
                  placeholder="Ex.: Máquina de lavar, empréstimo"
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                />
              </Field>
            )}
            <div className="grid grid-cols-2 gap-3">
              {parcelado && (
                <Field label="Em quantas vezes">
                  <select className={inputCls} value={vezes} onChange={(e) => setVezes(Number(e.target.value))}>
                    {VEZES.map((v) => (
                      <option key={v} value={v}>
                        {v}×
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label={parcelado ? "1ª parcela em" : "Entra na fatura de"}>
                <input
                  type="month"
                  className={inputCls}
                  value={inicio}
                  onChange={(e) => e.target.value && setInicioManual(e.target.value)}
                  required
                />
              </Field>
            </div>
            <p className="text-sm text-amber-900">
              {!(n > 0) ? (
                "Digite acima o valor" + (parcelado ? " total da compra ou da dívida." : ".")
              ) : parcelado ? (
                <>
                  {vezes}× de <b>{brl(parcelas[0])}</b>
                  {parcelas[vezes - 1] !== parcelas[0] && <> (última {brl(parcelas[vezes - 1])})</>}, de{" "}
                  {monthShort(`${inicio}-01`)} a <b>{monthShort(ultimoMes)}</b>
                  {cartao ? `, na fatura do ${cartao.nome}.` : ". Cada parcela vira uma conta a pagar no seu mês."}
                </>
              ) : (
                <>
                  <b>{brl(n)}</b> entra na fatura de <b>{monthShort(`${inicio}-01`)}</b> do {cartao!.nome}.
                  {!cartao!.dia_fechamento && " (Cadastre o dia de fechamento do cartão para o mês vir certo sozinho.)"}
                </>
              )}
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={() => setMais((v) => !v)}
          className="block text-sm font-medium text-navy hover:underline"
        >
          {mais ? "− Menos opções" : parcelado ? "+ Data da compra" : "+ Descrição e data"}
        </button>

        {mais && (
          <div className="space-y-3 rounded-xl bg-slate-50 p-3">
            {!parcelado && (
              <input
                className={inputCls}
                placeholder="Descrição (opcional, ex.: Mercado)"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
              />
            )}
            <Field label="Data da compra">
              <input
                type="date"
                className={inputCls}
                value={data}
                onChange={(e) => {
                  setData(e.target.value);
                  setInicioManual(null);
                }}
              />
            </Field>
          </div>
        )}

        <button
          type="submit"
          disabled={!valido || saving || cartoes === null}
          className={`${btnPrimary} w-full sm:w-auto sm:px-8`}
        >
          {cartoes === null ? "Carregando…" : saving ? "Salvando…" : parcelado ? `Lançar ${vezes}×` : "Lançar"}
        </button>

        {msg && (
          <p className={`text-sm ${msg.ok ? "text-emerald-700" : "text-rose-700"}`}>
            {msg.ok ? "✓ " : "Erro: "}
            {msg.text}
          </p>
        )}
      </form>
    </Card>
  );
}
