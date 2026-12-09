"use client";

import { useEffect, useState } from "react";
import { CATEGORIAS, TIPOS, TIPO_AJUDA } from "@/lib/constants";
import {
  deleteRow,
  excluirDaquiEmDiante,
  dividir,
  fetchProximos,
  fimDaSerie,
  linhasParcelas,
  inserirAte,
  inserirSemFim,
  insertRows,
  MESES_REPETIR,
  mesDaFatura,
  recorrente,
  salvarDaquiEmDiante,
  type Duracao,
  updateGrupo,
  updateRow,
  useCartoes,
} from "@/lib/data";
import { addMonths, brl, monthShort, monthsBetween, moneyInput, parseMoney } from "@/lib/format";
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

type Payload = Pick<
  Lancamento,
  "kind" | "mes" | "descricao" | "categoria" | "tipo" | "cartao_id" | "valor" | "pago" | "observacao"
>;

/** A receita either repeats ("Criar mês" copies it) or happens once (Pontual). */
const REPETE = ["Todo mês", "Só este mês"] as const;
const MODO_VALOR = ["Valor da parcela", "Valor total"] as const;
/** How long a repeating bill lasts: no end (the default, like a rent) or until a chosen month. */
const DURACAO = ["Sem data para acabar", "Até um mês"] as const;
const VEZES = Array.from({ length: 47 }, (_, i) => i + 2); // 2..48

export function EntrySheet({ open, onClose, onSaved, kind, mes, editing }: Props) {
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [categoria, setCategoria] = useState<string>(CATEGORIAS[0]);
  const [tipo, setTipo] = useState<(typeof TIPOS)[number]>("Fixo");
  const [repete, setRepete] = useState<(typeof REPETE)[number]>("Todo mês");
  const [cartaoId, setCartaoId] = useState("");
  const { cartoes } = useCartoes();
  const [mesSel, setMesSel] = useState(mes.slice(0, 7));
  /** Last month a new repeating row is created in (YYYY-MM). */
  const [ateSel, setAteSel] = useState(addMonths(mes, MESES_REPETIR - 1).slice(0, 7));
  const [duracao, setDuracao] = useState<(typeof DURACAO)[number]>("Sem data para acabar");
  /** How the edited bill lasted when the form opened, to tell whether that changed. */
  const [inicial, setInicial] = useState<{ semFim: boolean; ate: string } | null>(null);
  /** Set while asking whether an edit goes to the following months too. */
  const [aplicar, setAplicar] = useState<{ payload: Payload; n: number; ultimo: string } | null>(null);
  const [pago, setPago] = useState(false);
  const [observacao, setObservacao] = useState("");
  const [verObs, setVerObs] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // New installment purchase: how many, which one falls in the chosen month, what the value means.
  const [vezes, setVezes] = useState(10);
  const [parcelaAtual, setParcelaAtual] = useState(1);
  const [modoValor, setModoValor] = useState<(typeof MODO_VALOR)[number]>("Valor da parcela");
  /** Set while asking whether to delete only this month or the following ones too. */
  const [excluindo, setExcluindo] = useState<Lancamento[] | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setExcluindo(null);
    setDescricao(editing?.descricao ?? "");
    setValor(moneyInput(editing?.valor));
    setCategoria(editing?.categoria ?? CATEGORIAS[0]);
    setTipo((editing?.tipo as (typeof TIPOS)[number]) ?? "Variável");
    setRepete(editing?.tipo === "Pontual" ? "Só este mês" : "Todo mês");
    setCartaoId(editing?.cartao_id ?? "");
    setMesSel((editing?.mes ?? mes).slice(0, 7));
    setAteSel(addMonths(editing?.mes ?? mes, MESES_REPETIR - 1).slice(0, 7));
    setAplicar(null);
    // A bill "até um mês" is a grupo that isn't an installment purchase.
    const limitada = !!editing?.grupo && editing.tipo !== "Parcelado";
    setDuracao(limitada ? "Até um mês" : "Sem data para acabar");
    setInicial(editing && (limitada || recorrente(editing)) ? { semFim: !limitada, ate: "" } : null);
    if (editing && limitada) {
      fimDaSerie(editing)
        .then((m) => {
          setAteSel(m.slice(0, 7));
          setInicial({ semFim: false, ate: m.slice(0, 7) });
        })
        .catch((e) => setError(e instanceof Error ? e.message : String(e)));
    }
    setPago(editing?.pago ?? false);
    setObservacao(editing?.observacao ?? "");
    setVerObs(!!editing?.observacao);
    setVezes(10);
    setParcelaAtual(1);
    setModoValor("Valor da parcela");
  }, [open, editing, kind, mes]);

  const isDesp = kind === "despesa";
  const valorN = parseMoney(valor);
  // New Fixo / Variável bills and "todo mês" receitas are created in the coming months too.
  const repetindo = isDesp ? tipo === "Fixo" || tipo === "Variável" : repete === "Todo mês";
  const semFim = duracao === "Sem data para acabar";
  const ateValido = !repetindo || semFim || ateSel >= mesSel;
  // A new Parcelado creates every remaining installment, like the quick box and the Parcelas tab.
  const parcelando = !editing && isDesp && tipo === "Parcelado";
  const valoresParcelas =
    parcelando && valorN > 0 ? (modoValor === "Valor total" ? dividir(valorN, vezes) : Array(vezes).fill(valorN)) : [];
  const restantes = valoresParcelas.slice(parcelaAtual - 1);
  const motivo =
    descricao.trim() === ""
      ? isDesp
        ? "Falta a descrição."
        : "Falta dizer de onde vem."
      : !(valorN > 0)
        ? "Falta o valor (ex.: 227,59)."
        : !ateValido
          ? '"Repetir até" tem que ser o mesmo mês do lançamento ou depois.'
          : !/^\d{4}-\d{2}$/.test(mesSel)
            ? "Escolha o mês."
            : null;
  const valido = motivo === null;

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!valido) return;
    setSaving(true);
    setError(null);
    const payload: Payload = {
      kind,
      mes: `${mesSel}-01`,
      descricao: descricao.trim(),
      categoria: isDesp ? categoria : null,
      tipo: isDesp ? tipo : repete === "Só este mês" ? ("Pontual" as const) : ("Fixo" as const),
      cartao_id: isDesp && cartaoId ? cartaoId : null,
      valor: valorN,
      pago,
      observacao: observacao.trim() || null,
    };
    try {
      if (editing) {
        const mudouDuracao =
          repetindo && (inicial === null || inicial.semFim !== semFim || (!semFim && inicial.ate !== ateSel));
        if (mudouDuracao) {
          // Becoming repeating, or a new end: only makes sense from this month on.
          await salvarDaquiEmDiante(editing, payload, duracaoEscolhida());
        } else {
          const proximos =
            editing.grupo || recorrente(editing) ? (await fetchProximos(editing)).filter((x) => x.mes > payload.mes) : [];
          if (proximos.length > 0) {
            setAplicar({ payload, n: proximos.length, ultimo: proximos[proximos.length - 1].mes });
            return;
          }
          await salvarSo(editing, payload);
        }
      } else {
        const novo = { ...payload, data: null, grupo: null, parcela_atual: null, parcela_total: null };
        if (parcelando) {
          const linhas = linhasParcelas({
            descricao: payload.descricao,
            valores: valoresParcelas,
            inicio: payload.mes,
            categoria,
            cartao_id: payload.cartao_id,
            desde: parcelaAtual,
          }).map((l, i) => (i === 0 ? { ...l, pago, observacao: payload.observacao ?? l.observacao } : l));
          await insertRows(linhas);
        } else if (repetindo) {
          if (semFim) await inserirSemFim(novo);
          else await inserirAte(novo, `${ateSel}-01`);
        }
        else await insertRows([novo]);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  function duracaoEscolhida(): Duracao | null {
    if (!repetindo) return null;
    return semFim ? { semFim: true } : { semFim: false, ate: `${ateSel}-01` };
  }

  /** Saves an edit on this month only. */
  async function salvarSo(r: Lancamento, payload: Payload) {
    // The card belongs to the whole purchase, not to one installment.
    // Move the whole purchase first: a failure here leaves nothing split.
    if (r.grupo && r.tipo === "Parcelado" && payload.cartao_id !== r.cartao_id) {
      await updateGrupo(r.grupo, { cartao_id: payload.cartao_id });
    }
    await updateRow(r.id, payload);
  }

  /** Answer to "only this month or from here on?" for an edit. */
  async function confirmarAplicar(daquiEmDiante: boolean) {
    if (!editing || !aplicar) return;
    setSaving(true);
    setError(null);
    try {
      if (daquiEmDiante) await salvarDaquiEmDiante(editing, aplicar.payload, duracaoEscolhida());
      else await salvarSo(editing, aplicar.payload);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  /** Asks how far to delete when the same bill exists in later months; otherwise a plain confirm. */
  async function pedirExclusao() {
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      const proximos = await fetchProximos(editing);
      if (proximos.length > 0) setExcluindo(proximos);
      else if (confirm(`Excluir "${editing.descricao}"?`)) await excluir([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  async function excluir(proximos: Lancamento[]) {
    if (!editing) return;
    setSaving(true);
    try {
      if (proximos.length > 0) await excluirDaquiEmDiante(editing, proximos);
      else await deleteRow(editing.id);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  const titulo = `${editing ? "Editar" : "Nova"} ${isDesp ? "despesa" : "receita"}`;

  const campoValor = (
    <Field label={parcelando ? `${modoValor} (R$)` : "Valor (R$)"}>
      <input
        className={inputCls}
        inputMode="decimal"
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        placeholder="0,00"
        autoFocus={!editing && !isDesp}
      />
    </Field>
  );

  return (
    <Sheet open={open} onClose={onClose} title={titulo}>
      <form onSubmit={salvar} className="space-y-4">
        {!isDesp && campoValor}

        <Field label={isDesp ? "Descrição" : "De onde vem"}>
          <input
            className={inputCls}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder={isDesp ? undefined : "Ex.: Salário, freela, reembolso"}
            autoFocus={!editing && isDesp}
          />
        </Field>
        {editing?.parcela_total && (
          <p className="-mt-2 text-xs text-slate-500">
            Parcela {editing.parcela_atual}/{editing.parcela_total}. Mudanças valem só para esta parcela; a compra inteira fica na aba Parcelas.
          </p>
        )}

        {isDesp && campoValor}

        {isDesp ? (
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
            {parcelando && (
              <div className="space-y-3 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
                <Chips options={MODO_VALOR} value={modoValor} onChange={setModoValor} />
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Em quantas vezes">
                    <select
                      className={inputCls}
                      value={vezes}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setVezes(v);
                        setParcelaAtual((p) => Math.min(p, v));
                      }}
                    >
                      {VEZES.map((v) => (
                        <option key={v} value={v}>
                          {v}×
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={`Parcela de ${monthShort(`${mesSel}-01`)}`}>
                    <select className={inputCls} value={parcelaAtual} onChange={(e) => setParcelaAtual(Number(e.target.value))}>
                      {Array.from({ length: vezes }, (_, i) => i + 1).map((k) => (
                        <option key={k} value={k}>
                          {k}/{vezes}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                {restantes.length > 0 && (
                  <p className="text-sm text-amber-900">
                    Cria {restantes.length === 1 ? "a parcela" : `as parcelas ${parcelaAtual} a ${vezes}`}:{" "}
                    {restantes.length}× de <b>{brl(restantes[0])}</b>
                    {restantes[restantes.length - 1] !== restantes[0] && <> (última {brl(restantes[restantes.length - 1])})</>}, de{" "}
                    {monthShort(`${mesSel}-01`)} a {monthShort(addMonths(`${mesSel}-01`, restantes.length - 1))}.
                  </p>
                )}
              </div>
            )}
          </>
        ) : (
          <Field
            label="Repete?"
            hint={repete === "Todo mês" ? "entra de novo quando criar o próximo mês" : "só neste mês"}
          >
            <Chips options={REPETE} value={repete} onChange={setRepete} />
          </Field>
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
          <Field label={isDesp ? "Pago?" : "Já recebeu?"}>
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

        {repetindo && (
          <Field
            label="Até quando?"
            hint={
              semFim
                ? "Entra neste mês e em todos os seguintes, até vocês excluírem (Excluir → deste mês em diante)."
                : ateValido
                  ? `Cria em ${monthsBetween(`${mesSel}-01`, `${ateSel}-01`) + 1} meses, de ${monthShort(`${mesSel}-01`)} a ${monthShort(`${ateSel}-01`)}.`
                  : "Tem que ser o mesmo mês ou depois."
            }
          >
            <div className="space-y-2">
              <Chips options={DURACAO} value={duracao} onChange={setDuracao} />
              {!semFim && (
                <input type="month" className={inputCls} value={ateSel} min={mesSel} onChange={(e) => setAteSel(e.target.value)} required />
              )}
            </div>
          </Field>
        )}

        {verObs ? (
          <Field label="Observação">
            <input className={inputCls} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
          </Field>
        ) : (
          <button type="button" onClick={() => setVerObs(true)} className="text-sm font-semibold text-navy">
            + Observação
          </button>
        )}

        {error && <p className="text-sm text-rose-700">Erro: {error}</p>}

        {editing && aplicar ? (
          <div className="space-y-2 rounded-xl bg-sky-50 p-3 ring-1 ring-sky-200">
            <p className="text-sm text-sky-900">
              <b>{editing.descricao}</b> também está em {aplicar.n} {aplicar.n > 1 ? "meses seguintes" : "mês seguinte"} (até{" "}
              {monthShort(aplicar.ultimo)}). A mudança vale para:
            </p>
            <button type="button" onClick={() => confirmarAplicar(true)} disabled={saving} className={`${btnPrimary} w-full`}>
              {monthShort(aplicar.payload.mes)} em diante ({aplicar.n + 1} meses)
            </button>
            <button type="button" onClick={() => confirmarAplicar(false)} disabled={saving} className={`${btnGhost} w-full`}>
              Só {monthShort(aplicar.payload.mes)}
            </button>
            <button type="button" onClick={() => setAplicar(null)} disabled={saving} className={`${btnGhost} w-full`}>
              Cancelar
            </button>
            <p className="text-center text-xs text-sky-800">O &quot;pago&quot; de cada mês não muda.</p>
          </div>
        ) : editing && excluindo ? (
          <ExcluirEscolha
            r={editing}
            proximos={excluindo}
            saving={saving}
            onSo={() => excluir([])}
            onTodos={() => excluir(excluindo)}
            onCancelar={() => setExcluindo(null)}
          />
        ) : (
          <div className="flex gap-2 pt-1">
            {editing && (
              <button type="button" onClick={pedirExclusao} disabled={saving} className={`${btnGhost} text-rose-600`}>
                Excluir
              </button>
            )}
            <button type="submit" disabled={!valido || saving} className={`${btnPrimary} flex-1`}>
              {saving ? "Salvando…" : parcelando && restantes.length > 1 ? `Salvar ${restantes.length} parcelas` : "Salvar"}
            </button>
          </div>
        )}
        {motivo && !excluindo && !aplicar && <p className="text-center text-sm text-slate-500">{motivo}</p>}
      </form>
    </Sheet>
  );
}

function ExcluirEscolha({
  r,
  proximos,
  saving,
  onSo,
  onTodos,
  onCancelar,
}: {
  r: Lancamento;
  proximos: Lancamento[];
  saving: boolean;
  onSo: () => void;
  onTodos: () => void;
  onCancelar: () => void;
}) {
  const ultimo = proximos[proximos.length - 1].mes;
  const n = proximos.length;
  const oque = r.grupo ? `parcela${n > 1 ? "s" : ""} seguinte${n > 1 ? "s" : ""}` : `mes${n > 1 ? "es" : ""} seguinte${n > 1 ? "s" : ""}`;
  const total = [r, ...proximos].reduce((a, x) => a + x.valor, 0);
  return (
    <div className="space-y-2 rounded-xl bg-rose-50 p-3 ring-1 ring-rose-200">
      <p className="text-sm text-rose-900">
        <b>{r.descricao}</b> também está em {n} {oque} (até {monthShort(ultimo)}).
      </p>
      <button type="button" onClick={onTodos} disabled={saving} className="w-full rounded-xl bg-rose-600 px-4 py-3 font-semibold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50">
        Excluir de {monthShort(r.mes)} em diante ({n + 1}× · {brl(total)})
      </button>
      <button type="button" onClick={onSo} disabled={saving} className={`${btnGhost} w-full text-rose-700`}>
        Excluir só em {monthShort(r.mes)}
      </button>
      <button type="button" onClick={onCancelar} disabled={saving} className={`${btnGhost} w-full`}>
        Cancelar
      </button>
    </div>
  );
}
