import { createClient } from "@/lib/supabase/server";
import { StoreHeader } from "@/components/tienda/header";
import { CartSheet } from "@/components/tienda/cart-sheet";

export default async function TiendaLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let nombre: string | null = null;
  let isStaff = false;
  if (user) {
    const [{ data: c }, { data: s }] = await Promise.all([
      supabase.from("clientes").select("nombre").eq("id", user.id).maybeSingle(),
      supabase.from("usuarios_staff").select("id").eq("id", user.id).eq("activo", true).maybeSingle(),
    ]);
    nombre = c?.nombre ?? user.email ?? null;
    isStaff = !!s;
  }

  return (
    <>
      <StoreHeader userName={nombre} isStaff={isStaff} />
      <main className="mx-auto w-full max-w-7xl px-4 pb-24 pt-6 sm:px-6">{children}</main>
      <CartSheet loggedIn={!!user} />
      <footer className="border-t border-ink-100 bg-surface/60 py-8 text-center text-sm text-ink-500">
        Papelería de Ile · Arandas, Jalisco · Envíos locales y recolección en tienda
      </footer>
    </>
  );
}
