"use client";

import Link from "next/link";
import { APP_NAME } from "@/lib/app";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";

const ITEMS = [
  { href: "/", label: "Resumo", icon: "M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10" },
  { href: "/lancamentos", label: "Lançamentos", icon: "M4 6h16M4 12h16M4 18h10" },
  { href: "/cartoes", label: "Cartões", icon: "M3 6h18v12H3zM3 10h18M7 15h4" },
  { href: "/parcelas", label: "Parcelas", icon: "M4 4h16v16H4zM4 9h16M9 4v16" },
  { href: "/metas", label: "Metas", icon: "M12 21a9 9 0 100-18 9 9 0 000 18zm0-5a4 4 0 100-8 4 4 0 000 8zm0-3a1 1 0 100-2 1 1 0 000 2z" },
  { href: "/ano", label: "Ano", icon: "M4 20V10M10 20V4M16 20v-7M22 20H2" },
];

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

export function Nav() {
  const path = usePathname();
  const router = useRouter();
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  async function sair() {
    await supabase().auth.signOut();
    router.replace("/login");
  }

  return (
    <>
      {/* Desktop: sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-slate-200 bg-white p-4 lg:flex">
        <div className="mb-8 px-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Finanças</p>
          <p className="text-xl font-bold text-navy">{APP_NAME}</p>
        </div>
        <nav className="flex flex-1 flex-col gap-1">
          {ITEMS.map((it) => (
            <Link
              key={it.href}
              href={it.href}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 font-medium ${
                active(it.href) ? "bg-navy text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Icon d={it.icon} />
              {it.label}
            </Link>
          ))}
        </nav>
        <button onClick={sair} className="rounded-xl px-3 py-2 text-left text-sm text-slate-500 hover:bg-slate-100">
          Sair
        </button>
      </aside>

      {/* Mobile: bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {ITEMS.map((it) => (
          <Link
            key={it.href}
            href={it.href}
            className={`flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium ${
              active(it.href) ? "text-navy" : "text-slate-400"
            }`}
          >
            <Icon d={it.icon} />
            {it.label}
          </Link>
        ))}
      </nav>
    </>
  );
}

export function SairMobile() {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        await supabase().auth.signOut();
        router.replace("/login");
      }}
      className="text-sm text-slate-400 lg:hidden"
    >
      Sair
    </button>
  );
}
