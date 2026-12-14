"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

// Modal sobre <dialog> nativo: focus trap, Esc y inertización del fondo sin librerías
export function Modal({
  open,
  onClose,
  title,
  children,
  className,
  dismissible = true,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
  dismissible?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onCancel={(e) => !dismissible && e.preventDefault()}
      onClick={(e) => dismissible && e.target === ref.current && onClose()}
      className={cn(
        "m-auto w-[min(92vw,30rem)] rounded-2xl bg-surface p-0 text-ink-900 shadow-2xl ring-1 ring-ink-100",
        "backdrop:bg-slate-950/55 backdrop:backdrop-blur-sm",
        className,
      )}
    >
      <div className="p-6">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-xl font-extrabold tracking-tight">{title}</h2>
          {dismissible && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="grid size-9 place-items-center rounded-lg text-ink-500 transition-colors duration-150 hover:bg-ink-100/70"
            >
              <X className="size-5" />
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}
