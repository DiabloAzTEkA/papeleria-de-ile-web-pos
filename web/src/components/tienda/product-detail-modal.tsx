"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Barcode, CheckCircle2, Minus, Package, Plus, ShoppingBag, Store, Truck, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getProductImage } from "@/lib/product-images";
import { useCart } from "@/stores/cart";
import { cn, formatMXN } from "@/lib/utils";
import type { ProductoCatalogo } from "@/lib/types";

interface Props {
  producto: ProductoCatalogo | null;
  onClose: () => void;
}

export function ProductDetailModal({ producto, onClose }: Props) {
  const add = useCart((s) => s.add);
  const setOpenCart = useCart((s) => s.setOpen);
  const inCart = useCart((s) => (producto ? s.items.find((i) => i.producto_id === producto.id)?.cantidad ?? 0 : 0));
  const [qty, setQty] = useState(1);

  useEffect(() => {
    setQty(1);
  }, [producto?.id]);

  useEffect(() => {
    if (!producto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [producto, onClose]);

  if (!producto) return null;

  const imgUrl = getProductImage(producto);
  const precio = Number(producto.precio_venta);
  const maxAddable = Math.max(0, producto.stock_actual - inCart);
  const agotado = producto.stock_actual <= 0;
  const pocas = !agotado && producto.stock_actual <= 5;

  function handleAddToCart() {
    if (!producto) return;
    const ok = add(
      {
        producto_id: producto.id,
        nombre: producto.nombre,
        precio,
        imagen_url: imgUrl,
        stock: producto.stock_actual,
      },
      qty,
    );
    if (!ok) {
      toast.warning(`Solo hay ${producto.stock_actual} pieza(s) disponibles de “${producto.nombre}”.`);
      return;
    }
    toast.success(`${qty} × ${producto.nombre} agregado al carrito`, {
      action: {
        label: "Ver carrito",
        onClick: () => {
          onClose();
          setOpenCart(true);
        },
      },
    });
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="prod-detail-title"
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4 backdrop-blur-[2px] animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl bg-surface shadow-2xl ring-1 ring-ink-100">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar detalles del producto"
          className="absolute right-3.5 top-3.5 z-10 grid size-9 place-items-center rounded-full bg-surface/90 text-ink-700 shadow-sm ring-1 ring-ink-100 transition-colors duration-150 hover:bg-ink-100"
        >
          <X className="size-4" />
        </button>

        <div className="grid sm:grid-cols-2">
          {/* Imagen del producto */}
          <div className="relative aspect-[4/3] bg-gradient-to-br from-brand-50 to-brand-100/60 sm:aspect-auto sm:min-h-[22rem]">
            <Image
              src={imgUrl}
              alt={producto.nombre}
              fill
              sizes="(min-width: 640px) 320px, 100vw"
              className="object-cover"
            />
            {pocas && (
              <span className="absolute left-3 top-3 rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold text-slate-950 shadow-sm">
                ¡Últimas {producto.stock_actual} piezas!
              </span>
            )}
            {agotado && (
              <span className="absolute inset-0 grid place-items-center bg-surface/80 text-sm font-extrabold uppercase tracking-wider text-ink-700 backdrop-blur-[1px]">
                Agotado temporalmente
              </span>
            )}
          </div>

          {/* Información detallada */}
          <div className="flex flex-col justify-between p-5 sm:p-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {producto.categoria && (
                  <span className="rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-brand-700">
                    {producto.categoria}
                  </span>
                )}
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold",
                    agotado
                      ? "bg-red-100 text-red-700"
                      : pocas
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-100 text-emerald-700",
                  )}
                >
                  <Package className="size-3.5" aria-hidden />
                  {agotado ? "Sin existencias" : `${producto.stock_actual} disponibles`}
                </span>
              </div>

              <h2 id="prod-detail-title" className="text-xl font-extrabold leading-snug text-ink-900">
                {producto.nombre}
              </h2>

              <p className="text-2xl font-extrabold tabular-nums text-brand-600">
                {formatMXN(precio)}
                <span className="ml-1.5 text-xs font-medium text-ink-500">IVA incluido</span>
              </p>

              <p className="text-sm leading-relaxed text-ink-700">
                {producto.descripcion || "Artículo de papelería escolar y de oficina disponible para entrega inmediata."}
              </p>

              <div className="space-y-1.5 rounded-2xl bg-paper p-3 text-xs text-ink-500 ring-1 ring-ink-100">
                <div className="flex items-center gap-2">
                  <Barcode className="size-4 shrink-0 text-brand-600" aria-hidden />
                  <span>
                    Código EAN: <strong className="font-mono text-ink-900">{producto.codigo_barras}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Store className="size-4 shrink-0 text-brand-600" aria-hidden />
                  <span>Recolección gratis en mostrador (listo en minutos)</span>
                </div>
                <div className="flex items-center gap-2">
                  <Truck className="size-4 shrink-0 text-brand-600" aria-hidden />
                  <span>Envío a domicilio el mismo día en Arandas, Jal.</span>
                </div>
              </div>
            </div>

            {/* Selector de cantidad y botón de compra */}
            <div className="mt-5 space-y-3 border-t border-ink-100 pt-4">
              {inCart > 0 && (
                <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
                  <CheckCircle2 className="size-4" aria-hidden /> Ya tienes {inCart} pieza(s) en tu carrito
                </p>
              )}

              <div className="flex items-center gap-3">
                <div className="flex items-center rounded-xl bg-paper ring-1 ring-ink-100">
                  <button
                    type="button"
                    aria-label="Disminuir cantidad"
                    disabled={qty <= 1 || agotado}
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="grid size-11 place-items-center rounded-l-xl hover:bg-ink-100 disabled:opacity-30"
                  >
                    <Minus className="size-4" />
                  </button>
                  <span className="w-10 text-center text-base font-extrabold tabular-nums" aria-live="polite">
                    {qty}
                  </span>
                  <button
                    type="button"
                    aria-label="Aumentar cantidad"
                    disabled={agotado || qty >= Math.max(1, maxAddable)}
                    onClick={() => setQty((q) => Math.min(Math.max(1, maxAddable), q + 1))}
                    className="grid size-11 place-items-center rounded-r-xl hover:bg-ink-100 disabled:opacity-30"
                  >
                    <Plus className="size-4" />
                  </button>
                </div>

                <Button
                  type="button"
                  size="lg"
                  className="flex-1"
                  disabled={agotado || maxAddable <= 0}
                  onClick={handleAddToCart}
                >
                  <ShoppingBag className="size-4" />
                  {agotado
                    ? "Agotado"
                    : maxAddable <= 0
                      ? "Stock máximo en carrito"
                      : `Agregar · ${formatMXN(precio * qty)}`}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
