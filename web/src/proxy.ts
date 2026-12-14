import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/session";

// Next.js 16: `proxy.ts` reemplaza a `middleware.ts`
export async function proxy(request: NextRequest) {
  const { response, user } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  const isPrivate =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/tienda/checkout") ||
    pathname.startsWith("/tienda/gracias");

  if (!user && isPrivate) {
    const url = request.nextUrl.clone();
    url.pathname = "/acceso";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
