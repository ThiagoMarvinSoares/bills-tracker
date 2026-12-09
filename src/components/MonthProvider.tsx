"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { garantirMeses } from "@/lib/data";
import { supabase } from "@/lib/supabase/client";
import { addMonths, monthKey, monthLong } from "@/lib/format";

type Ctx = { mes: string; setMes: (m: string) => void };
const MonthCtx = createContext<Ctx | null>(null);
const STORAGE = "financas:mes";

export function MonthProvider({ children }: { children: React.ReactNode }) {
  const [mes, setMesState] = useState<string | null>(null);

  // Rolls the fixed bills into the coming months once per visit (screens reload when it creates any).
  useEffect(() => {
    garantirMeses().catch((e) => console.error("Não foi possível criar os próximos meses", e));
  }, []);

  useEffect(() => {
    const saved = sessionStorage.getItem(STORAGE);
    if (saved) {
      setMesState(saved);
      return;
    }
    // Default: this month; if it has nothing yet, the first month ahead that has data.
    const atual = monthKey();
    supabase()
      .from("lancamentos")
      .select("mes")
      .gte("mes", atual)
      .order("mes")
      .limit(1)
      .then(({ data }: { data: { mes: string }[] | null }) => {
        setMesState(data?.[0]?.mes ?? atual);
      });
  }, []);

  const setMes = (m: string) => {
    sessionStorage.setItem(STORAGE, m);
    setMesState(m);
  };

  if (!mes) {
    return <div className="p-8 text-center text-slate-400">Carregando…</div>;
  }
  return <MonthCtx.Provider value={{ mes, setMes }}>{children}</MonthCtx.Provider>;
}

export function useMes() {
  const ctx = useContext(MonthCtx);
  if (!ctx) throw new Error("useMes fora do MonthProvider");
  return ctx;
}

export function MonthSwitcher() {
  const { mes, setMes } = useMes();
  const btn =
    "grid h-10 w-10 place-items-center rounded-full text-xl text-slate-600 hover:bg-slate-200 active:bg-slate-300";
  return (
    <div className="flex items-center justify-between gap-2 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-slate-200 sm:inline-flex sm:justify-start">
      <button className={btn} onClick={() => setMes(addMonths(mes, -1))} aria-label="Mês anterior">
        ‹
      </button>
      <span className="min-w-40 text-center font-semibold text-slate-800">{monthLong(mes)}</span>
      <button className={btn} onClick={() => setMes(addMonths(mes, 1))} aria-label="Próximo mês">
        ›
      </button>
    </div>
  );
}
