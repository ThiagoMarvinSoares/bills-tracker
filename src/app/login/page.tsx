"use client";

import { useState } from "react";
import { APP_NAME } from "@/lib/app";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { Field, btnPrimary, inputCls } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await supabase().auth.signInWithPassword({ email, password: senha });
    setLoading(false);
    if (error) {
      setError(error.message === "Invalid login credentials" ? "E-mail ou senha incorretos." : error.message);
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="grid min-h-dvh place-items-center p-5">
      <form onSubmit={entrar} className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <div className="mb-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Finanças</p>
          <h1 className="text-2xl font-bold text-navy">{APP_NAME}</h1>
        </div>
        <Field label="E-mail">
          <input className={inputCls} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label="Senha">
          <input className={inputCls} type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required />
        </Field>
        {error && <p className="text-sm text-rose-700">{error}</p>}
        <button className={`${btnPrimary} w-full`} disabled={loading}>
          {loading ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </main>
  );
}
