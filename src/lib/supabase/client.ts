import { createBrowserClient } from "@supabase/ssr";
import { demoClient } from "./demo";

type Client = ReturnType<typeof createBrowserClient>;
let client: Client | undefined;

export const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

export function supabase(): Client {
  if (!client) {
    client = DEMO
      ? (demoClient as unknown as Client)
      : createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  }
  return client;
}
