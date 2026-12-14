"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useCart, selectSubtotal } from "@/stores/cart";
import { formatMXN } from "@/lib/utils";

// Carrito lateral basado en <dialog> nativo (focus trap, Esc, inert del fondo)
export function CartSheet({ loggedIn }: { loggedIn: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = useCart((s) => s.open);
  const setOpen = useCart((s) => s.setOpen);
  const items = useCart((s) => s.items);
  const subtotal = useCart(selectSubtotal);
  const setQty = useCart((s) => s.setQty);
  const remove = useCart((s) => s.remove);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="cart-title"
      onClose={() => setOpen(false)}
      onClick={(e) => {
        if (e.target === ref.current) setOpen(false); // clic en el backdrop
      }}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4">
          <h2 id="cart-title" className="text-lg font-extrabold">
            Tu carrito
          </h2>
          <button onClick={() => setOpen(false)} aria-label="Cerrar carrito" className="grid size-9 place-items-center rounded-lg hover:bg-ink-100">
            <X className="size-5" />
          </button>
        </div>

        <div className="scroll-thin flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <EmptyState
              icon={<ShoppingBag className="size-8" />}
              title="Tu carrito está vacío"
              description="Agrega útiles, cuadernos y más. Aquí verás tu resumen."
              action={<Button variant="secondary" onClick={() => setOpen(false)}>Seguir comprando</Button>}
            />
          ) : (
            <ul className="space-y-4">
              {items.map((i) => (
                <li key={i.producto_id} className="flex gap-3">
                  <div className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-brand-50">
                    {i.imagen_url ? (
                      <Image src={i.imagen_url} alt="" fill sizes="64px" className="object-cover" />
                    ) : (
                      <ShoppingBag className="m-auto mt-4 size-7 text-brand-300" aria-hidden />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-semibold leading-snug">{i.nombre}</p>
                    <p className="text-sm text-ink-500">{formatMXN(i.precio)}</p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="flex items-center rounded-lg ring-1 ring-ink-100">
                        <button aria-label={`Quitar una pieza de ${i.nombre}`} className="grid size-8 place-items-center hover:bg-ink-100" onClick={() => setQty(i.producto_id, i.cantidad - 1)}>
                          <Minus className="size-3.5" />
                        </button>
                        <span className="w-8 text-center text-sm font-bold tabular-nums" aria-live="polite">
                          {i.cantidad}
                        </span>
                        <button
                          aria-label={`Agregar una pieza de ${i.nombre}`}
                          disabled={i.cantidad >= i.stock}
                          className="grid size-8 place-items-center hover:bg-ink-100 disabled:opacity-30"
                          onClick={() => setQty(i.producto_id, i.cantidad + 1)}
                        >
                          <Plus className="size-3.5" />
                        </button>
                      </div>
                      <button aria-label={`Eliminar ${i.nombre}`} className="grid size-8 place-items-center rounded-lg text-ink-300 hover:bg-red-50 hover:text-red-600" onClick={() => remove(i.producto_id)}>
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>
                  <p className="text-sm font-bold tabular-nums">{formatMXN(i.precio * i.cantidad)}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="space-y-3 border-t border-ink-100 bg-paper px-5 py-4">
            <div className="flex items-center justify-between text-base">
              <span className="font-semibold text-ink-700">Subtotal</span>
              <span className="text-xl font-extrabold tabular-nums">{formatMXN(subtotal)}</span>
            </div>
            <p className="text-xs text-ink-500">El costo de envío se calcula en el siguiente paso según tu código postal.</p>
            <Link
              href={loggedIn ? "/tienda/checkout" : "/acceso?next=/tienda/checkout"}
              onClick={() => setOpen(false)}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-brand-600 text-base font-semibold text-white shadow-pop hover:bg-brand-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
            >
              Continuar al pago
            </Link>
          </div>
        )}
      </div>
    </dialog>
  );
}
