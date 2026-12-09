import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Browsers' maximum cookie lifetime. Supabase refresh tokens don't expire, so this is how long a login lasts. */
const MANTER_LOGADO = 400 * 24 * 60 * 60;

/** Refreshes the Supabase session and sends anyone not logged in to /login. */
export async function proxy(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_DEMO === "1") return NextResponse.next();

  let response = NextResponse.next({ request });

  const regravados = new Set<string>();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookies) => {
          cookies.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookies.forEach(({ name, value, options }) => {
            regravados.add(name);
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isLogin = request.nextUrl.pathname.startsWith("/login");
  if (!user && !isLogin) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (user && isLogin) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  if (user) manterLogado(request, response, regravados);
  return response;
}

/**
 * Re-sends the session cookies from the server with a long lifetime on every visit.
 * Safari caps cookies written by JavaScript (the browser client's token refresh) at 7 days;
 * cookies set by the server keep their full lifetime, so a week without opening the app
 * no longer logs anyone out on iPhone.
 */
function manterLogado(request: NextRequest, response: NextResponse, jaGravados: Set<string>) {
  for (const { name, value } of request.cookies.getAll()) {
    if (!name.startsWith("sb-") || jaGravados.has(name)) continue;
    response.cookies.set(name, value, {
      path: "/",
      sameSite: "lax",
      httpOnly: false, // the browser client reads the session from these cookies
      secure: request.nextUrl.protocol === "https:",
      maxAge: MANTER_LOGADO,
    });
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest|demo-data.json).*)"],
};
