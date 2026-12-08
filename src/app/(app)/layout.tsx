import { MonthProvider } from "@/components/MonthProvider";
import { Nav } from "@/components/Nav";
import { DEMO } from "@/lib/supabase/client";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Nav />
      <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 sm:px-6 lg:ml-60 lg:px-10 lg:pb-12 lg:pt-8">
        {DEMO && (
          <p className="mb-4 rounded-xl bg-amber-100 px-3 py-2 text-center text-sm text-amber-800">
            Modo demonstração: os dados ficam só neste navegador. &quot;Sair&quot; volta aos dados da planilha.
          </p>
        )}
        <MonthProvider>{children}</MonthProvider>
      </main>
    </>
  );
}
