"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, NotebookPen, ShoppingBag, LayoutDashboard, User } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useCart, selectCount } from "@/stores/cart";
import { createClient } from "@/lib/supabase/client";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export function StoreHeader({ userName, isStaff }: { userName: string | null; isStaff: boolean }) {
  const router = useRouter();
  const count = useCart(selectCount);
  const hydrated = useCart((s) => s.hydrated);
  const setOpen = useCart((s) => s.setOpen);

  async function signOut() {
    await createClient().auth.signOut();
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-30 border-b border-ink-100/80 bg-surface/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/tienda" className="flex items-center gap-2.5 font-extrabold tracking-tight">
          <span className="grid size-9 place-items-center rounded-xl bg-brand-600 text-white shadow-pop">
            <NotebookPen className="size-5" aria-hidden />
          </span>
          <span className="text-lg text-ink-900">
            Papelería <span className="text-brand-600">de Ile</span>
          </span>
        </Link>

        <nav className="flex items-center gap-2" aria-label="Cuenta, tema y carrito">
          <ThemeToggle />

          {isStaff && (
            <Link
              href="/admin/pos"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-50 px-3 text-sm font-bold text-brand-700 ring-1 ring-brand-200/70 transition-colors duration-150 hover:bg-brand-100"
            >
              <LayoutDashboard className="size-4" aria-hidden />
              <span className="hidden sm:inline">Panel Admin</span>
            </Link>
          )}
          {userName ? (
            <>
              <span className="hidden items-center gap-1.5 px-2 text-sm font-semibold text-ink-700 md:inline-flex">
                <User className="size-4 text-brand-600" aria-hidden /> {userName.split(" ")[0]}
              </span>
              <button
                onClick={signOut}
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
                className="grid size-10 place-items-center rounded-xl text-ink-500 transition-colors duration-150 hover:bg-ink-100/70 hover:text-ink-900"
              >
                <LogOut className="size-4" />
              </button>
            </>
          ) : (
            <Link
              href="/acceso"
              className="inline-flex h-10 items-center rounded-xl bg-brand-50 px-4 text-sm font-bold text-brand-700 transition-colors duration-150 hover:bg-brand-100"
            >
              Ingresar
            </Link>
          )}

          <button
            onClick={() => setOpen(true)}
            aria-label={`Abrir carrito (${hydrated ? count : 0} artículos)`}
            className="relative grid size-10 place-items-center rounded-xl bg-surface text-ink-900 ring-1 ring-ink-100 transition-[transform,border-color,background-color] duration-150 ease-out-strong hover:bg-brand-50 hover:ring-brand-300 active:scale-[0.97]"
          >
            <ShoppingBag className="size-5" aria-hidden />
            <AnimatePresence>
              {hydrated && count > 0 && (
                <motion.span
                  key={count}
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.9, opacity: 0 }}
                  transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                  className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-brand-600 px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums text-white shadow-sm"
                >
                  {count}
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        </nav>
      </div>
    </header>
  );
}
