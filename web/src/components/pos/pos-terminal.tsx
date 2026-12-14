"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import { Banknote, CheckCircle2, CreditCard, Lock, Minus, PackageX, Plus, ScanBarcode, Search, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { OpenRegister } from "@/components/pos/open-register";
import { CloseRegisterModal } from "@/components/pos/close-register-modal";
import { useBarcodeScanner } from "@/hooks/use-barcode-scanner";
import { usePos, selectPosTotal, selectPosUnits } from "@/stores/pos";
import { createClient } from "@/lib/supabase/client";
import { beep } from "@/lib/beep";
import { errorKey, friendlyError } from "@/lib/errors";
import { cn, formatMXN, normalizeText, round2 } from "@/lib/utils";
import { barcodeSchema, itemCarritoSchema, makeCobroSchema, type CobroValues } from "@/lib/validation/schemas";
import type { ProductoPos, SesionCaja } from "@/lib/types";

interface Props {
  userId: string;
  userName: string;
  initialSesion: SesionCaja | null;
  initialProductos: ProductoPos[];
}

type Flash = { ok: boolean; title: string; detail: string; ts: number };
type Venta = { folio: number; total: number; cambio: number; metodo: "efectivo" | "tarjeta" };

const QUICK_CASH = [50, 100, 200, 500, 1000];

export function PosTerminal({ userId, userName, initialSesion, initialProductos }: Props) {
  const supabase = createClient();
  const [sesion, setSesion] = useState(initialSesion);
  const [catalog, setCatalog] = useState(initialProductos);
  const [cierreOpen, setCierreOpen] = useState(false);
  const [venta, setVenta] = useState<Venta | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const lines = usePos((s) => s.lines);
  const lastAddedId = usePos((s) => s.lastAddedId);
  const total = usePos(selectPosTotal);
  const units = usePos(selectPosUnits);
  const { add, inc, remove, clear, syncStock } = usePos.getState();

  const byBarcode = useMemo(() => new Map(catalog.map((p) => [p.codigo_barras.toLowerCase(), p])), [catalog]);

  // Sincroniza stock en tiempo real con ventas de la tienda en línea
  useEffect(() => {
    const channel = supabase
      .channel("pos-stock")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "productos" }, (payload: RealtimePostgresChangesPayload<{ id: string }>) => {
        const u = payload.new as Partial<ProductoPos> & { id: string };
        if (typeof u.stock_actual === "number") {
          syncStock(u.id, u.stock_actual);
          setCatalog((prev) =>
            prev.map((p) =>
              p.id === u.id
                ? {
                    ...p,
                    stock_actual: u.stock_actual!,
                    precio_venta: u.precio_venta !== undefined ? Number(u.precio_venta) : p.precio_venta,
                  }
                : p,
            ),
          );
        }
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, syncStock]);

  // Agregar producto al ticket
  const addProduct = useCallback(
    (p: ProductoPos) => {
      const r = add(p);
      if (r === "ok") {
        beep("ok");
        setFlash({ ok: true, title: p.nombre, detail: formatMXN(Number(p.precio_venta)), ts: Date.now() });
      } else {
        beep("error");
        const msg = r === "sin_stock" ? `“${p.nombre}” está agotado.` : `Ya agregaste todo el stock disponible de “${p.nombre}” (${p.stock_actual}).`;
        setFlash({ ok: false, title: r === "sin_stock" ? "Agotado" : "Sin más existencias", detail: p.nombre, ts: Date.now() });
        toast.warning(msg);
      }
    },
    [add],
  );

  const handleScan = useCallback(
    async (raw: string) => {
      setVenta(null); // un escaneo cierra el aviso de la venta anterior y arranca la siguiente
      const parsed = barcodeSchema.safeParse(raw);
      if (!parsed.success) {
        beep("error");
        setFlash({ ok: false, title: "Lectura inválida", detail: "Intenta escanear de nuevo", ts: Date.now() });
        return;
      }
      const code = parsed.data;
      let prod = byBarcode.get(code.toLowerCase());

      if (!prod) {
        // Producto dado de alta después de cargar la pantalla: consulta directa.
        const { data } = await supabase
          .from("productos")
          .select("id, codigo_barras, nombre, precio_venta, stock_actual")
          .eq("codigo_barras", code)
          .eq("activo", true)
          .maybeSingle();
        if (data) {
          prod = { ...data, precio_venta: Number(data.precio_venta) };
          setCatalog((c) => [...c, prod!]);
        }
      }
      if (!prod) {
        beep("error");
        setFlash({ ok: false, title: "Producto no registrado", detail: code, ts: Date.now() });
        toast.error(`El código ${code} no está en el catálogo.`);
        return;
      }
      addProduct(prod);
    },
    [byBarcode, supabase, addProduct],
  );

  // Escucha global del lector USB
  useBarcodeScanner({ onScan: handleScan, enabled: !!sesion && !cierreOpen, minLength: 4 });

  // Formulario de cobro
  const schema = useMemo(() => makeCobroSchema(total), [total]);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CobroValues>({
    resolver: zodResolver(schema),
    mode: "onSubmit",
    defaultValues: { metodo_pago: "efectivo", monto_recibido: "" },
  });
  const metodo = useWatch({ control, name: "metodo_pago" });
  const recibido = useWatch({ control, name: "monto_recibido" });
  const recibidoNum = /^\d{1,7}(\.\d{1,2})?$/.test(recibido.trim()) ? Number(recibido) : null;
  const cambio = metodo === "efectivo" && recibidoNum !== null ? Math.max(0, round2(recibidoNum - total)) : 0;
  const faltante = metodo === "efectivo" && recibidoNum !== null && recibidoNum < total ? round2(total - recibidoNum) : 0;

  const refreshStocks = useCallback(async () => {
    const ids = usePos.getState().lines.map((l) => l.producto_id);
    if (!ids.length) return;
    const { data } = await supabase.from("productos").select("id, stock_actual").in("id", ids);
    (data as { id: string; stock_actual: number }[] | null)?.forEach((r) => {
      syncStock(r.id, r.stock_actual);
      setCatalog((c) => c.map((p) => (p.id === r.id ? { ...p, stock_actual: r.stock_actual } : p)));
    });
  }, [supabase, syncStock]);

  async function cobrar(v: CobroValues) {
    if (!sesion) return;
    if (lines.length === 0) {
      beep("error");
      return toast.error("Escanea al menos un producto.");
    }
    const items = lines.map((l) => ({ producto_id: l.producto_id, cantidad: l.cantidad }));
    const check = itemCarritoSchema.array().min(1).safeParse(items);
    if (!check.success) return toast.error(check.error.issues[0]?.message ?? "Ticket inválido.");

    const { data, error } = await supabase.rpc("crear_pedido", {
      p_canal: "pos",
      p_tipo_entrega: "mostrador",
      p_items: check.data,
      p_metodo_pago: v.metodo_pago,
      p_sesion_caja_id: sesion.id,
    });

    if (error) {
      beep("error");
      const key = errorKey(error);
      toast.error(friendlyError(error, "No se pudo registrar la venta. Intenta de nuevo."), { duration: 6000 });
      if (key === "STOCK_INSUFICIENTE" || key === "PRODUCTO_INACTIVO") await refreshStocks(); // otro cajero/la web vendió primero
      if (key === "CAJA_CERRADA") setSesion(null);
      return;
    }

    const r = data as { folio: number; total: number };
    // Reflejar el descuento de stock en la memoria local sin volver a pedir el catálogo
    setCatalog((c) =>
      c.map((p) => {
        const l = lines.find((x) => x.producto_id === p.id);
        return l ? { ...p, stock_actual: p.stock_actual - l.cantidad } : p;
      }),
    );
    beep("done");
    setVenta({
      folio: r.folio,
      total: Number(r.total),
      metodo: v.metodo_pago,
      cambio: v.metodo_pago === "efectivo" ? round2(Number(v.monto_recibido) - Number(r.total)) : 0,
    });
    clear();
    setFlash(null);
    reset({ metodo_pago: "efectivo", monto_recibido: "" });
  }

  // Atajos F12 (cobrar) y F2 (buscar)
  const submitRef = useRef<() => void>(() => {});
  useEffect(() => {
    submitRef.current = () => void handleSubmit(cobrar)();
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12") {
        e.preventDefault();
        submitRef.current();
      } else if (e.key === "F2") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Búsqueda manual
  const results = useMemo(() => {
    const terms = normalizeText(search).split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return catalog.filter((p) => terms.every((t) => normalizeText(`${p.nombre} ${p.codigo_barras}`).includes(t))).slice(0, 8);
  }, [catalog, search]);

  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const exact = byBarcode.get(search.trim().toLowerCase());
    const pick = exact ?? (results.length === 1 ? results[0] : undefined);
    if (pick) {
      addProduct(pick);
      setSearch("");
    } else if (search.trim()) {
      void handleScan(search.trim()).then(() => setSearch(""));
    }
  }

  if (!sesion) return <OpenRegister userId={userId} onOpened={setSesion} />;

  return (
    <div className="grid gap-5 lg:h-[calc(100dvh-3rem)] lg:grid-cols-[1fr_24rem]">
      {/* Columna izquierda: escaneo + ticket */}
      <section className="flex min-h-0 flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Punto de venta</h1>
            <p className="text-sm text-ink-500">
              {userName} · caja abierta a las{" "}
              <span suppressHydrationWarning>{new Date(sesion.abierta_en).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}</span> · fondo {formatMXN(sesion.fondo_inicial)}
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setCierreOpen(true)}>
            <Lock className="size-4" /> Cerrar caja
          </Button>
        </header>

        <ScanPanel flash={flash} />

        <div className="relative">
          <label htmlFor="pos-search" className="sr-only">
            Buscar producto por nombre o código
          </label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-300" aria-hidden />
          <input
            ref={searchRef}
            id="pos-search"
            type="search"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
            maxLength={60}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={onSearchKey}
            placeholder="Búsqueda manual (F2) · nombre o código"
            className="h-11 w-full rounded-xl bg-white pl-10 pr-3 text-sm ring-1 ring-ink-100 placeholder:text-ink-300 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
          {results.length > 0 && (
            <ul className="absolute inset-x-0 top-12 z-20 overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-ink-100">
              {results.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => {
                      addProduct(p);
                      setSearch("");
                      searchRef.current?.blur(); // devolver la captura global al escáner
                    }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-brand-50"
                  >
                    <span className="min-w-0 truncate font-semibold">{p.nombre}</span>
                    <span className="shrink-0 text-ink-500">
                      {formatMXN(Number(p.precio_venta))} · {p.stock_actual} pzas
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Ticket */}
        <div className="scroll-thin min-h-72 flex-1 overflow-y-auto rounded-3xl bg-white p-2 shadow-card ring-1 ring-ink-100">
          {lines.length === 0 ? (
            <div className="grid h-full min-h-64 place-items-center p-6 text-center text-ink-500">
              <div>
                <ScanBarcode className="mx-auto mb-3 size-12 text-brand-200" aria-hidden />
                <p className="font-bold text-ink-700">El ticket está vacío</p>
                <p className="text-sm">Escanea un producto para comenzar la venta.</p>
              </div>
            </div>
          ) : (
            <ul>
              <AnimatePresence initial={false}>
                {lines.map((l) => (
                  <motion.li
                    key={l.producto_id}
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors duration-300",
                      l.producto_id === lastAddedId ? "bg-brand-50" : "bg-transparent",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{l.nombre}</p>
                      <p className="text-xs text-ink-500">
                        {l.codigo_barras} · {formatMXN(l.precio)} c/u
                      </p>
                    </div>
                    <div className="flex items-center rounded-xl ring-1 ring-ink-100">
                      <button aria-label={`Quitar una pieza de ${l.nombre}`} onClick={() => inc(l.producto_id, -1)} className="grid size-9 place-items-center rounded-l-xl hover:bg-ink-100">
                        <Minus className="size-4" />
                      </button>
                      <span className="w-10 text-center text-base font-extrabold tabular-nums" aria-live="polite">
                        {l.cantidad}
                      </span>
                      <button
                        aria-label={`Agregar una pieza de ${l.nombre}`}
                        disabled={l.cantidad >= l.stock}
                        onClick={() => inc(l.producto_id, 1)}
                        className="grid size-9 place-items-center rounded-r-xl hover:bg-ink-100 disabled:opacity-30"
                      >
                        <Plus className="size-4" />
                      </button>
                    </div>
                    <p className="w-24 text-right text-base font-extrabold tabular-nums">{formatMXN(l.precio * l.cantidad)}</p>
                    <button aria-label={`Eliminar ${l.nombre}`} onClick={() => remove(l.producto_id)} className="grid size-9 place-items-center rounded-lg text-ink-300 hover:bg-red-50 hover:text-red-600">
                      <Trash2 className="size-4" />
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </div>
      </section>

      {/* Columna derecha: cobro */}
      <aside className="flex flex-col rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100">
        <p className="text-sm font-bold uppercase tracking-wider text-ink-500">Total a cobrar</p>
        <motion.p key={total} initial={{ scale: 1.08 }} animate={{ scale: 1 }} className="mt-1 text-5xl font-extrabold tabular-nums tracking-tight text-ink-900">
          {formatMXN(total)}
        </motion.p>
        <p className="text-sm text-ink-500">
          {units} {units === 1 ? "artículo" : "artículos"}
        </p>

        <form onSubmit={handleSubmit(cobrar)} noValidate className="mt-5 flex flex-1 flex-col gap-4">
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="sr-only">Método de pago</legend>
            {(
              [
                ["efectivo", "Efectivo", <Banknote key="e" className="size-5" />],
                ["tarjeta", "Tarjeta", <CreditCard key="t" className="size-5" />],
              ] as const
            ).map(([value, label, icon]) => (
              <label key={value} className="cursor-pointer">
                <input type="radio" value={value} className="peer sr-only" {...register("metodo_pago")} />
                <span className="flex h-14 items-center justify-center gap-2 rounded-xl font-bold ring-1 ring-ink-100 transition peer-checked:bg-brand-600 peer-checked:text-white peer-checked:shadow-pop peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500">
                  {icon} {label}
                </span>
              </label>
            ))}
          </fieldset>

          {metodo === "efectivo" && (
            <div className="space-y-2.5">
              <label htmlFor="monto" className="block text-sm font-semibold text-ink-700">
                Efectivo recibido
              </label>
              <input
                id="monto"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                aria-invalid={errors.monto_recibido ? true : undefined}
                className={cn(
                  "h-14 w-full rounded-xl bg-paper px-4 text-2xl font-extrabold tabular-nums ring-1 ring-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500",
                  errors.monto_recibido && "ring-2 ring-red-500",
                )}
                {...register("monto_recibido")}
              />
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => setValue("monto_recibido", total.toFixed(2))} className="h-9 rounded-lg bg-sun-500 px-3 text-xs font-extrabold hover:bg-sun-400">
                  Exacto
                </button>
                {QUICK_CASH.filter((n) => n >= total || total === 0).map((n) => (
                  <button key={n} type="button" onClick={() => setValue("monto_recibido", String(n))} className="h-9 rounded-lg bg-ink-100 px-3 text-xs font-bold hover:bg-ink-100/60">
                    ${n}
                  </button>
                ))}
              </div>
              {errors.monto_recibido && (
                <p role="alert" className="text-xs font-semibold text-red-600">
                  {errors.monto_recibido.message}
                </p>
              )}
              <div className={cn("flex items-baseline justify-between rounded-xl p-3", faltante ? "bg-red-50" : "bg-emerald-50")}>
                <span className="text-sm font-bold text-ink-700">{faltante ? "Falta" : "Cambio"}</span>
                <span className={cn("text-2xl font-extrabold tabular-nums", faltante ? "text-red-600" : "text-emerald-600")}>{formatMXN(faltante || cambio)}</span>
              </div>
            </div>
          )}

          <div className="mt-auto space-y-2 pt-2">
            <Button type="submit" size="lg" className="h-16 w-full text-lg" loading={isSubmitting} disabled={lines.length === 0}>
              Cobrar <kbd className="ml-1 rounded bg-white/20 px-1.5 py-0.5 text-xs">F12</kbd>
            </Button>
            <Button type="button" variant="ghost" className="w-full text-red-600 hover:bg-red-50" disabled={lines.length === 0 || isSubmitting} onClick={clear}>
              <Trash2 className="size-4" /> Vaciar ticket
            </Button>
          </div>
        </form>
      </aside>

      {/* Venta completada */}
      <Modal open={!!venta} onClose={() => setVenta(null)} title="Venta registrada">
        {venta && (
          <div className="text-center">
            <CheckCircle2 className="mx-auto size-16 text-emerald-500" />
            <p className="mt-2 text-sm font-bold text-ink-500">Folio #{venta.folio}</p>
            <p className="text-4xl font-extrabold tabular-nums">{formatMXN(venta.total)}</p>
            {venta.metodo === "efectivo" && (
              <div className="mt-4 rounded-2xl bg-emerald-50 p-4">
                <p className="text-sm font-bold text-emerald-700">Entregar cambio</p>
                <p className="text-5xl font-extrabold tabular-nums text-emerald-600">{formatMXN(venta.cambio)}</p>
              </div>
            )}
            <Button size="lg" className="mt-5 w-full" autoFocus onClick={() => setVenta(null)}>
              Nueva venta
            </Button>
            <p className="mt-2 text-xs text-ink-500">También puedes escanear el siguiente producto directamente.</p>
          </div>
        )}
      </Modal>

      <CloseRegisterModal
        open={cierreOpen}
        sesionId={sesion.id}
        onClose={() => setCierreOpen(false)}
        onClosed={() => {
          setCierreOpen(false);
          setSesion(null);
          clear();
        }}
      />
    </div>
  );
}

// Panel de estado del escáner
function ScanPanel({ flash }: { flash: Flash | null }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "relative flex h-28 items-center gap-5 overflow-hidden rounded-3xl px-6 transition-colors duration-200 ring-1 ring-white/10",
        !flash ? "bg-slate-900 text-white dark:bg-brand-900" : flash.ok ? "bg-emerald-600 text-white" : "bg-red-600 text-white",
      )}
    >
      <div className="relative grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15">
        {!flash && <span className="absolute inset-0 animate-ping2 rounded-2xl bg-white/30 motion-reduce:hidden" />}
        {flash && !flash.ok ? <TriangleAlert className="size-7" /> : flash?.ok ? <CheckCircle2 className="size-7" /> : <ScanBarcode className="size-7" />}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={flash?.ts ?? "idle"}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.15 }}
          className="min-w-0"
        >
          {flash ? (
            <>
              <p className="truncate text-xl font-extrabold">{flash.title}</p>
              <p className="truncate text-base text-white/85">{flash.detail}</p>
            </>
          ) : (
            <>
              <p className="text-xl font-extrabold">Escáner listo</p>
              <p className="text-sm text-white/70">Apunta el lector al código de barras — no necesitas hacer clic.</p>
            </>
          )}
        </motion.div>
      </AnimatePresence>
      {flash && !flash.ok && flash.title === "Agotado" && <PackageX className="ml-auto size-8 shrink-0 opacity-60" aria-hidden />}
    </div>
  );
}
