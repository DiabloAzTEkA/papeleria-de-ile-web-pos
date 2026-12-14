"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "ile-theme";

export function ThemeToggle({ className, showLabel = false }: { className?: string; showLabel?: boolean }) {
  const [dark, setDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    const root = document.documentElement;
    root.classList.toggle("dark", next);
    try {
      localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {
      /* almacenamiento restringido */
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      title={dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      className={cn(
        "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-surface px-2.5 text-sm font-semibold text-ink-700 ring-1 ring-ink-100",
        "transition-[transform,background-color,border-color,color] duration-150 ease-out-strong",
        "hover:bg-brand-50 hover:text-brand-700 active:scale-[0.97]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
        !showLabel && "w-10 px-0",
        className,
      )}
    >
      {mounted && dark ? (
        <>
          <Sun className="size-[18px] text-amber-400" aria-hidden />
          {showLabel && <span>Modo claro</span>}
        </>
      ) : (
        <>
          <Moon className="size-[18px] text-brand-600" aria-hidden />
          {showLabel && <span>Modo oscuro</span>}
        </>
      )}
    </button>
  );
}
