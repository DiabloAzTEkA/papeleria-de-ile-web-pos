"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Boxes,
  KanbanSquare,
  LogOut,
  NotebookPen,
  ScanBarcode,
  Settings,
  ShoppingBag,
  Smartphone,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { cn } from "@/lib/utils";

interface Module {
  href: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  ready: boolean;
  external?: boolean;
  inMobileApp?: boolean;
}

// Módulos del panel de administración y pedidos
const MODULES: Module[] = [
  { href: "/admin/pedidos", label: "Pedidos (Kanban)", shortLabel: "Pedidos", icon: KanbanSquare, ready: true, inMobileApp: true },
  { href: "/admin/envios", label: "Repartidor y envíos", shortLabel: "Repartidor", icon: Truck, ready: true, inMobileApp: true },
  { href: "/admin/pos", label: "Punto de venta", shortLabel: "POS", icon: ScanBarcode, ready: true, inMobileApp: false },
  { href: "/admin/inventario", label: "Inventario", shortLabel: "Inventario", icon: Boxes, ready: true, inMobileApp: true },
  { href: "/admin/caja", label: "Caja y cortes", icon: Wallet, ready: true, inMobileApp: false },
  { href: "/admin/clientes", label: "Clientes", icon: Users, ready: true, inMobileApp: false },
  { href: "/admin/reportes", label: "Reportes", shortLabel: "Reportes", icon: BarChart3, ready: true, inMobileApp: true },
  { href: "/admin/configuracion", label: "Zonas y ajustes", icon: Settings, ready: true, inMobileApp: false },
  { href: "/tienda", label: "Tienda en línea", shortLabel: "Tienda", icon: ShoppingBag, ready: true, external: true, inMobileApp: true },
];

export function AdminSidebar({ nombre, rol }: { nombre: string; rol: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isMobileApp, setIsMobileApp] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent || "";
    const params = new URLSearchParams(window.location.search);
    if (ua.includes("IleAdminApp") || params.get("app") === "1") {
      try {
        sessionStorage.setItem("ile-mobile-app", "1");
      } catch {
        // Ignorar si sessionStorage no está disponible
      }
      setIsMobileApp(true);
    } else {
      try {
        if (sessionStorage.getItem("ile-mobile-app") === "1") setIsMobileApp(true);
      } catch {
        // Ignorar
      }
    }
  }, []);

  const visibleModules = isMobileApp ? MODULES.filter((m) => m.inMobileApp) : MODULES;
  const mobileBottomTabs = MODULES.filter((m) => m.inMobileApp);

  async function signOut() {
    await createClient().auth.signOut();
    router.replace("/acceso");
    router.refresh();
  }

  return (
    <aside className="flex shrink-0 flex-col gap-4 border-b border-ink-100 bg-surface/90 p-3 backdrop-blur lg:sticky lg:top-0 lg:h-dvh lg:w-64 lg:border-b-0 lg:border-r lg:p-4">
      <div className="flex items-center justify-between gap-2 px-1">
        <Link href="/admin/pedidos" className="flex items-center gap-2.5 font-extrabold tracking-tight text-ink-900">
          <span className="grid size-9 place-items-center rounded-xl bg-brand-600 text-white shadow-pop">
            <NotebookPen className="size-5" />
          </span>
          <span>
            Ile <span className="text-brand-600">Admin</span>
          </span>
        </Link>
        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          <button
            type="button"
            onClick={signOut}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            className="grid size-9 place-items-center rounded-xl text-ink-500 ring-1 ring-ink-100 hover:bg-ink-100/70 hover:text-ink-900 lg:hidden"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>

      <nav
        aria-label="Módulos"
        className="scroll-thin -mx-1 flex gap-1 overflow-x-auto px-1 lg:flex-1 lg:flex-col lg:overflow-y-auto"
      >
        {visibleModules.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-10 shrink-0 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors duration-150",
                active
                  ? "bg-brand-600 text-white shadow-pop"
                  : "text-ink-700 hover:bg-brand-50 hover:text-brand-700",
              )}
            >
              <Icon className="size-[18px]" aria-hidden />
              <span className="whitespace-nowrap">{label}</span>
            </Link>
          );
        })}
      </nav>

      {!isMobileApp && (
        <a
          href="/Papeleria_de_Ile_Admin.apk"
          download="Papeleria_de_Ile_Admin.apk"
          className="hidden h-10 items-center justify-center gap-2 rounded-xl bg-brand-50 px-3 text-xs font-extrabold text-brand-700 ring-1 ring-brand-200 transition-colors hover:bg-brand-100 lg:flex"
        >
          <Smartphone className="size-4" />
          <span>Descargar APK Android</span>
        </a>
      )}

      <div className="hidden items-center gap-3 rounded-2xl bg-paper p-3 ring-1 ring-ink-100 lg:flex">
        <div className="grid size-9 place-items-center rounded-full bg-brand-600 text-sm font-extrabold text-white">
          {nombre.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-ink-900">{nombre}</p>
          <p className="text-xs capitalize text-ink-500">{rol}</p>
        </div>
        <button
          onClick={signOut}
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
          className="grid size-8 place-items-center rounded-lg text-ink-500 transition-colors duration-150 hover:bg-ink-100/70 hover:text-ink-900"
        >
          <LogOut className="size-4" />
        </button>
      </div>

      {/* Barra inferior fija en móvil con los 5 módulos */}
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-ink-100 bg-surface/95 px-1 py-1.5 backdrop-blur lg:hidden"
      >
        {mobileBottomTabs.map(({ href, shortLabel, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[10px] font-bold transition-colors",
                active ? "text-brand-600" : "text-ink-500",
              )}
            >
              <Icon className="size-5" />
              <span className="truncate">{shortLabel ?? label}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
