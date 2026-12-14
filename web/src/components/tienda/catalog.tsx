"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { Clock, MapPin, PackageSearch, Search, Truck, X } from "lucide-react";
import { ProductCard } from "@/components/tienda/product-card";
import { ProductDetailModal } from "@/components/tienda/product-detail-modal";
import { StoreLocationSection } from "@/components/tienda/store-location-section";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { cn, normalizeText } from "@/lib/utils";
import type { Categoria, ProductoCatalogo } from "@/lib/types";

// Catálogo principal con búsqueda y filtro por categoría
export function Catalog({ productos, categorias }: { productos: ProductoCatalogo[]; categorias: Categoria[] }) {
  const [lista, setLista] = useState<ProductoCatalogo[]>(productos);
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [selectedProd, setSelectedProd] = useState<ProductoCatalogo | null>(null);
  const deferredQuery = useDeferredValue(query);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLista(productos);
  }, [productos]);

  // Actualiza existencias en vivo cuando cambia un producto en la base de datos
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("catalogo-stock")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "productos" }, (payload: RealtimePostgresChangesPayload<{ id: string }>) => {
        const updated = payload.new as Partial<ProductoCatalogo> & { id: string };
        setLista((prev) =>
          prev.map((p) =>
            p.id === updated.id
              ? {
                  ...p,
                  stock_actual: typeof updated.stock_actual === "number" ? updated.stock_actual : p.stock_actual,
                  precio_venta: updated.precio_venta !== undefined ? Number(updated.precio_venta) : p.precio_venta,
                }
              : p,
          ),
        );
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  // Atajo "/" para enfocar el buscador
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const index = useMemo(
    () =>
      lista.map((p) => ({
        p,
        hay: normalizeText(`${p.nombre} ${p.categoria ?? ""} ${p.descripcion ?? ""} ${p.codigo_barras}`),
      })),
    [lista],
  );

  const filtered = useMemo(() => {
    const terms = normalizeText(deferredQuery).split(/\s+/).filter(Boolean);
    return index
      .filter(({ p, hay }) => (!cat || p.categoria_id === cat) && terms.every((t) => hay.includes(t)))
      .map((x) => x.p);
  }, [index, deferredQuery, cat]);

  const clear = () => {
    setQuery("");
    setCat(null);
  };

  return (
    <div className="space-y-7">
      {/* Banner principal */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-800 to-slate-900 px-6 py-9 text-white shadow-pop sm:px-10 sm:py-12">
        <div className="relative z-10 max-w-2xl">
          <h1 className="text-balance text-3xl font-extrabold leading-[1.12] tracking-[-0.03em] sm:text-5xl">
            Papelería y útiles en Arandas, listos hoy mismo.
          </h1>
          <p className="mt-3 max-w-xl text-base leading-relaxed text-blue-100/90 sm:text-lg">
            Pide desde casa o la escuela. Recoge en mostrador sin hacer fila o recíbelo a domicilio en Arandas, Jalisco.
          </p>

          <form role="search" onSubmit={(e) => e.preventDefault()} className="relative mt-6 max-w-xl">
            <label htmlFor="buscar" className="sr-only">
              Buscar productos
            </label>
            <Search
              className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <input
              ref={searchInputRef}
              id="buscar"
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
              maxLength={80}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Busca cuadernos, plumas, papel bond, acuarelas… (presiona /)"
              className="h-13 w-full rounded-2xl bg-white pl-12 pr-12 text-base font-medium text-slate-900 shadow-lg placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-300 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400 dark:ring-1 dark:ring-slate-700"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Borrar búsqueda"
                className="absolute right-3 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-slate-500 transition-colors duration-150 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="size-4" />
              </button>
            )}
          </form>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-blue-100/90">
            <a href="#ubicacion-tienda" className="inline-flex items-center gap-1.5 underline-offset-2 hover:text-white hover:underline">
              <MapPin className="size-3.5 text-blue-300" aria-hidden /> Av. Los Agaves #30, Col. La Peñita (Ver mapa)
            </a>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-3.5 text-blue-300" aria-hidden /> Lun–Sáb 9am–2pm y 4pm–8pm
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Truck className="size-3.5 text-blue-300" aria-hidden /> Tel. 348 100 0062
            </span>
          </div>
        </div>
      </section>

      {/* Barra de categorías y contador */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="scroll-thin -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"
          role="group"
          aria-label="Filtrar por categoría"
        >
          {[{ id: null, nombre: "Todos" }, ...categorias].map((c) => {
            const active = cat === c.id;
            return (
              <button
                key={c.id ?? "all"}
                type="button"
                aria-pressed={active}
                onClick={() => setCat(c.id)}
                className={cn(
                  "h-10 shrink-0 rounded-full px-4 text-sm font-bold transition-[transform,background-color,color,box-shadow] duration-150 ease-out-strong active:scale-[0.97]",
                  active
                    ? "bg-brand-600 text-white shadow-pop"
                    : "bg-surface text-ink-700 ring-1 ring-ink-100 hover:bg-brand-50 hover:text-brand-700",
                )}
              >
                {c.nombre}
              </button>
            );
          })}
        </div>

        <p className="text-xs font-semibold tabular-nums text-ink-500" role="status" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "artículo disponible" : "artículos disponibles"}
        </p>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<PackageSearch className="size-7" />}
          title="No encontramos ese artículo"
          description="Prueba con otro término o limpia los filtros activos."
          action={
            <Button variant="secondary" onClick={clear}>
              Ver todo el catálogo
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-3.5 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filtered.slice(0, 120).map((p, i) => (
            <ProductCard key={p.id} producto={p} priority={i < 5} onSelect={setSelectedProd} />
          ))}
        </div>
      )}
      {filtered.length > 120 && (
        <p className="text-center text-sm text-ink-500">
          Mostrando 120 de {filtered.length}. Usa el buscador para encontrar un artículo específico.
        </p>
      )}
      <StoreLocationSection />
      <ProductDetailModal producto={selectedProd} onClose={() => setSelectedProd(null)} />
    </div>
  );
}
