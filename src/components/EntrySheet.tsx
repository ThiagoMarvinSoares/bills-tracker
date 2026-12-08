"use client";

import { useEffect, useState } from "react";
import { CATEGORIAS, TIPOS, TIPO_AJUDA } from "@/lib/constants";
import { deleteRow, insertRows, mesDaFatura, updateGrupo, updateRow, useCartoes } from "@/lib/data";
import { moneyInput, parseMoney } from "@/lib/format";
import type { Kind, Lancamento } from "@/lib/types";
import { Chips, Field, Sheet, btnGhost, btnPrimary, inputCls } from "./ui";

type Props = {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  kind: Kind;
  mes: string;
  editing: Lancamento | null;
};

export function EntrySheet({ open, onClose, onSaved, kind, mes, editing }: Props) {
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [categoria, setCategoria] = useState<string>(CATEGORIAS[0]);
  const [tipo, setTipo] = useState<(typeof TIPOS)[number]>("Fixo");
  const [cartaoId, setCartaoId] = useState("");
  const { cartoes } = useCartoes();
  const [mesSel, setMesSel] = useState(mes.slice(0, 7));
  const [pago, setPago] = useState(false);
  const [observacao, setObservacao] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDescricao(editing?.descricao ?? "");
    setValor(moneyInput(editing?.valor));
    setCategoria(editing?.categoria ?? CATEGORIAS[0]);
    setTipo((editing?.tipo as (typeof TIPOS)[number]) ?? (kind === "receita" ? "Fixo" : "Variável"));
    setCartaoId(editing?.cartao_id ?? "");
    setMesSel((editing?.mes ?? mes).slice(0, 7));
    setPago(editing?.pago ?? false);
    setObservacao(editing?.observacao ?? "");
  }, [open, editing, kind, mes]);

  const isDesp = kind === "despesa";
  const valorN = parseMoney(valor);
  const valido = descricao.trim() !== "" && valorN > 0;

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!valido) return;
    setSaving(true);
    setError(null);
    const payload = {
      kind,
      mes: `${mesSel}-01`,
      descricao: descricao.trim(),
      categoria: isDesp ? categoria : null,
      tipo: isDesp ? tipo : null,
      cartao_id: isDesp && cartaoId ? cartaoId : null,
      valor: valorN,
      pago,
      observacao: observacao.trim() || null,
    };
    try {
      if (editing) {
        // The card belongs to the whole purchase, not to one installment.
        // Move the whole purchase first: a failure here leaves nothing split.
        if (editing.grupo && payload.cartao_id !== editing.cartao_id) {
          await updateGrupo(editing.grupo, { cartao_id: payload.cartao_id });
        }
        await updateRow(editing.id, payload);
      } else {
        await insertRows([{ ...payload, data: null, grupo: null, parcela_atual: null, parcela_total: null }]);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  async function excluir() {
    if (!editing || !confirm(`Excluir "${editing.descricao}"?`)) return;
    setSaving(true);
    try {
      await deleteRow(editing.id);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  const titulo = `${editing ? "Editar" : "Nova"} ${isDesp ? "despesa" : "receita"}`;

  return (
    <Sheet open={open} onClose={onClose} title={titulo}>
      <form onSubmit={salvar} className="space-y-4">
        <Field label="Descrição">
          <input className={inputCls} value={descricao} onChange={(e) => setDescricao(e.target.value)} autoFocus={!editing} />
        </Field>
        {editing?.parcela_total && (
          <p className="-mt-2 text-xs text-slate-500">
            Parcela {editing.parcela_atual}/{editing.parcela_total}. Mudanças valem só para esta parcela; a compra inteira fica na aba Parcelas.
          </p>
        )}

        <Field label="Valor (R$)">
          <input className={inputCls} inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" />
        </Field>

        {isDesp && (
          <>
            <Field label="Categoria">
              <select className={inputCls} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                {CATEGORIAS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="Tipo" hint={TIPO_AJUDA[tipo]}>
              <Chips options={TIPOS} value={tipo} onChange={setTipo} />
            </Field>
          </>
        )}

        {isDesp && (
          <Field
            label="Pago com"
            hint={editing?.grupo ? "Muda o cartão de todas as parcelas desta compra." : undefined}
          >
            <select
              className={inputCls}
              value={cartaoId}
              onChange={(e) => {
                setCartaoId(e.target.value);
                // A single purchase follows its new card's bill; installments keep their months.
                const novo = cartoes?.find((c) => c.id === e.target.value);
                if (editing?.data && !editing.grupo && novo) setMesSel(mesDaFatura(editing.data, novo).slice(0, 7));
              }}
            >
              <option value="">Débito / PIX / boleto</option>
              {(cartoes ?? [])
                .filter((c) => c.ativo || c.id === cartaoId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    💳 {c.nome}
                  </option>
                ))}
            </select>
          </Field>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Mês">
            <input type="month" className={inputCls} value={mesSel} onChange={(e) => setMesSel(e.target.value)} required />
          </Field>
          <Field label={isDesp ? "Pago?" : "Recebido?"}>
            <button
              type="button"
              onClick={() => setPago((v) => !v)}
              className={`w-full rounded-xl px-3 py-2.5 font-semibold ring-1 ${
                pago ? "bg-emerald-50 text-emerald-700 ring-emerald-300" : "bg-rose-50 text-rose-700 ring-rose-200"
              }`}
            >
              {pago ? "Sim" : "Não"}
            </button>
          </Field>
        </div>

        <Field label="Observação">
          <input className={inputCls} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
        </Field>

        {error && <p className="text-sm text-rose-700">Erro: {error}</p>}

        <div className="flex gap-2 pt-1">
          {editing && (
            <button type="button" onClick={excluir} disabled={saving} className={`${btnGhost} text-rose-600`}>
              Excluir
            </button>
          )}
          <button type="submit" disabled={!valido || saving} className={`${btnPrimary} flex-1`}>
            {saving ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
