"use client";

import { useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Eye, Plus } from "lucide-react";
import { toast } from "sonner";
import { getProductImage } from "@/lib/product-images";
import { useCart } from "@/stores/cart";
import { cn, formatMXN } from "@/lib/utils";
import type { ProductoCatalogo } from "@/lib/types";

export function ProductCard({
  producto,
  priority = false,
  onSelect,
}: {
  producto: ProductoCatalogo;
  priority?: boolean;
  onSelect?: (producto: ProductoCatalogo) => void;
}) {
  const add = useCart((s) => s.add);
  const inCart = useCart((s) => s.items.find((i) => i.producto_id === producto.id)?.cantidad ?? 0);
  const [justAdded, setJustAdded] = useState(false);

  const imgUrl = getProductImage(producto);
  const agotado = producto.stock_actual <= 0;
  const pocas = !agotado && producto.stock_actual <= 5;

  function handleAdd(e: React.MouseEvent) {
    e.stopPropagation();
    const ok = add(
      {
        producto_id: producto.id,
        nombre: producto.nombre,
        precio: Number(producto.precio_venta),
        imagen_url: imgUrl,
        stock: producto.stock_actual,
      },
      1,
    );
    if (!ok) {
      toast.warning(`Solo hay ${producto.stock_actual} pieza(s) disponibles de “${producto.nombre}”.`);
      return;
    }
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 950);
  }

  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={`Ver detalles de ${producto.nombre}`}
      onClick={() => onSelect?.(producto)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect?.(producto);
        }
      }}
      className="card-interactive group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl bg-surface text-left ring-1 ring-ink-100 hover:ring-brand-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-gradient-to-br from-brand-50 to-brand-100/50">
        <Image
          src={imgUrl}
          alt={producto.nombre}
          fill
          priority={priority}
          sizes="(min-width:1280px) 20vw, (min-width:768px) 28vw, 46vw"
          className="object-cover transition-transform duration-300 ease-out-strong group-hover:scale-[1.03]"
        />
        <span className="pointer-events-none absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 backdrop-blur-[2px] transition-opacity duration-150 group-hover:opacity-100">
          <Eye className="size-3" aria-hidden /> Ver detalles
        </span>
        {agotado && (
          <span className="absolute inset-0 grid place-items-center bg-surface/80 text-xs font-extrabold uppercase tracking-wider text-ink-700 backdrop-blur-[1px]">
            Agotado
          </span>
        )}
        {pocas && (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-extrabold text-slate-950">
            ¡Últimas {producto.stock_actual}!
          </span>
        )}
        {inCart > 0 && (
          <span className="absolute right-2.5 top-2.5 rounded-full bg-brand-600 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-white shadow-sm">
            {inCart} en bolsa
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3.5">
        <div className="flex items-center justify-between gap-2">
          {producto.categoria ? (
            <span className="truncate text-[11px] font-bold uppercase tracking-wider text-brand-700">
              {producto.categoria}
            </span>
          ) : (
            <span />
          )}
          {!agotado && (
            <span className="shrink-0 text-[11px] font-medium tabular-nums text-ink-400">
              {producto.stock_actual} disp.
            </span>
          )}
        </div>

        <h3 className="line-clamp-2 min-h-10 text-sm font-semibold leading-snug text-ink-900 group-hover:text-brand-600">
          {producto.nombre}
        </h3>

        {producto.descripcion && (
          <p className="line-clamp-1 text-xs text-ink-500">{producto.descripcion}</p>
        )}

        <div className="mt-auto flex items-center justify-between pt-2">
          <p className="text-lg font-extrabold tabular-nums text-ink-900">
            {formatMXN(Number(producto.precio_venta))}
          </p>
          <button
            type="button"
            onClick={handleAdd}
            disabled={agotado}
            aria-label={`Agregar ${producto.nombre} al carrito`}
            className={cn(
              "relative grid size-10 place-items-center overflow-hidden rounded-xl text-white",
              "transition-[transform,background-color] duration-150 ease-out-strong active:scale-[0.95]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2",
              "disabled:cursor-not-allowed disabled:bg-ink-300 disabled:text-ink-500",
              justAdded ? "bg-emerald-600" : "bg-brand-600 hover:bg-brand-500",
            )}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={justAdded ? "ok" : "plus"}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
                className="grid place-items-center"
              >
                {justAdded ? <Check className="size-4" strokeWidth={2.75} /> : <Plus className="size-4" strokeWidth={2.75} />}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>
      </div>
      <span className="sr-only" role="status">
        {justAdded ? `${producto.nombre} agregado al carrito` : ""}
      </span>
    </article>
  );
}
