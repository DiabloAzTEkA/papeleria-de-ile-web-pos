"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  ArrowDownUp,
  Boxes,
  History,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  Tag,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { createClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/errors";
import {
  ajusteStockSchema,
  categoriaFormSchema,
  productoFormSchema,
  proveedorFormSchema,
  type AjusteStockValues,
  type CategoriaFormValues,
  type ProductoFormValues,
  type ProveedorFormValues,
} from "@/lib/validation/schemas";
import { cn, formatMXN, normalizeText, timeAgo } from "@/lib/utils";
import type { CategoriaAdmin, MovimientoKardex, ProductoAdmin, ProveedorAdmin } from "@/lib/types";

type Tab = "productos" | "kardex" | "categorias" | "proveedores";

export function InventoryManager({
  initialProductos,
  initialCategorias,
  initialProveedores,
  initialKardex,
}: {
  initialProductos: ProductoAdmin[];
  initialCategorias: CategoriaAdmin[];
  initialProveedores: ProveedorAdmin[];
  initialKardex: MovimientoKardex[];
}) {
  const [tab, setTab] = useState<Tab>("productos");
  const [productos, setProductos] = useState<ProductoAdmin[]>(initialProductos);
  const [categorias, setCategorias] = useState<CategoriaAdmin[]>(initialCategorias);
  const [proveedores, setProveedores] = useState<ProveedorAdmin[]>(initialProveedores);
  const [kardex, setKardex] = useState<MovimientoKardex[]>(initialKardex);

  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [editingProd, setEditingProd] = useState<ProductoAdmin | null>(null);
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [adjustProd, setAdjustProd] = useState<ProductoAdmin | null>(null);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [provModalOpen, setProvModalOpen] = useState(false);

  const catMap = useMemo(() => new Map(categorias.map((c) => [c.id, c.nombre])), [categorias]);
  const provMap = useMemo(() => new Map(proveedores.map((p) => [p.id, p.nombre])), [proveedores]);

  const stats = useMemo(() => {
    const activos = productos.filter((p) => p.activo);
    const criticos = activos.filter((p) => p.stock_actual <= p.stock_minimo).length;
    const agotados = activos.filter((p) => p.stock_actual === 0).length;
    const valorCosto = activos.reduce((s, p) => s + p.stock_actual * p.precio_costo, 0);
    const valorVenta = activos.reduce((s, p) => s + p.stock_actual * p.precio_venta, 0);
    return { total: productos.length, criticos, agotados, valorCosto, valorVenta };
  }, [productos]);

  const filteredProductos = useMemo(() => {
    const q = normalizeText(query);
    return productos.filter((p) => {
      if (catFilter !== "all" && p.categoria_id !== catFilter) return false;
      if (lowStockOnly && p.stock_actual > p.stock_minimo) return false;
      if (!q) return true;
      return (
        normalizeText(p.nombre).includes(q) ||
        normalizeText(p.sku).includes(q) ||
        p.codigo_barras.toLowerCase().includes(q)
      );
    });
  }, [productos, query, catFilter, lowStockOnly]);

  function openNewProduct() {
    setEditingProd(null);
    setProdModalOpen(true);
  }

  function openEditProduct(p: ProductoAdmin) {
    setEditingProd(p);
    setProdModalOpen(true);
  }

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Inventario y Almacén</h1>
          <p className="text-sm text-ink-500">
            Control de catálogo maestro, ajustes auditados por Kardex, categorías y proveedores.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setCatModalOpen(true)}>
            <Tag className="size-4" /> Nueva categoría
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setProvModalOpen(true)}>
            <Truck className="size-4" /> Nuevo proveedor
          </Button>
          <Button size="sm" onClick={openNewProduct}>
            <Plus className="size-4" /> Nuevo producto
          </Button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-500">SKUs registrados</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">{stats.total}</p>
          <p className="mt-0.5 text-xs text-ink-500">{categorias.length} categorías activas</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-600">Stock bajo / Crítico</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-amber-600">{stats.criticos}</p>
          <p className="mt-0.5 text-xs text-ink-500">{stats.agotados} agotado(s) en 0 pzas</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-500">Valor a costo</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">{formatMXN(stats.valorCosto)}</p>
          <p className="mt-0.5 text-xs text-ink-500">Capital en mercancía</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">
          <p className="text-xs font-bold uppercase tracking-wider text-brand-600">Valor a precio venta</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-brand-600">{formatMXN(stats.valorVenta)}</p>
          <p className="mt-0.5 text-xs text-ink-500">
            Margen potencial: {formatMXN(Math.max(0, stats.valorVenta - stats.valorCosto))}
          </p>
        </div>
      </div>

      {/* Navegación por pestañas */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 pb-3">
        <div className="flex gap-1.5 rounded-2xl bg-white p-1 ring-1 ring-ink-100">
          {(
            [
              { id: "productos", label: `Productos (${productos.length})`, icon: Boxes },
              { id: "kardex", label: `Kardex (${kardex.length})`, icon: History },
              { id: "categorias", label: `Categorías (${categorias.length})`, icon: Tag },
              { id: "proveedores", label: `Proveedores (${proveedores.length})`, icon: Truck },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                "flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition",
                tab === id ? "bg-brand-600 text-white shadow-sm" : "text-ink-600 hover:bg-ink-100/70",
              )}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </div>

        {tab === "productos" && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar SKU, código o nombre…"
                className="h-9 w-64 rounded-xl bg-white pl-9 pr-3 text-sm ring-1 ring-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              aria-label="Filtrar por categoría"
              className="h-9 rounded-xl bg-white px-3 text-xs font-semibold text-ink-700 ring-1 ring-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="all">Todas las categorías</option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setLowStockOnly((v) => !v)}
              className={cn(
                "flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold ring-1 transition",
                lowStockOnly
                  ? "bg-amber-500 text-white ring-amber-500"
                  : "bg-white text-ink-700 ring-ink-100 hover:bg-ink-100/60",
              )}
            >
              <AlertTriangle className="size-3.5" />
              Solo stock bajo
            </button>
          </div>
        )}
      </div>

      {/* Contenido de pestaña: PRODUCTOS */}
      {tab === "productos" && (
        <div className="overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-ink-100">
          {filteredProductos.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={<Boxes className="size-8" />}
                title="Sin productos que coincidan"
                description="Ajusta los filtros de búsqueda o registra un producto nuevo en el catálogo."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-ink-100 bg-paper text-xs font-bold uppercase text-ink-500">
                  <tr>
                    <th className="px-4 py-3">SKU / Código</th>
                    <th className="px-4 py-3">Producto</th>
                    <th className="px-4 py-3">Categoría / Proveedor</th>
                    <th className="px-4 py-3 text-right">Costo</th>
                    <th className="px-4 py-3 text-right">Precio Venta</th>
                    <th className="px-4 py-3 text-center">Existencia</th>
                    <th className="px-4 py-3 text-center">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {filteredProductos.map((p) => {
                    const low = p.stock_actual <= p.stock_minimo;
                    const zero = p.stock_actual === 0;
                    return (
                      <tr
                        key={p.id}
                        className="transition-colors duration-150 hover:bg-paper/60"
                      >
                        <td className="px-4 py-3 font-mono text-xs">
                          <div className="font-bold text-ink-900">{p.sku}</div>
                          <div className="text-ink-400">{p.codigo_barras}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-ink-900">{p.nombre}</div>
                          {p.descripcion && <div className="line-clamp-1 text-xs text-ink-500">{p.descripcion}</div>}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className="inline-block rounded-lg bg-brand-50 px-2 py-0.5 font-semibold text-brand-700">
                            {p.categoria_id ? catMap.get(p.categoria_id) ?? "Sin categoría" : "Sin categoría"}
                          </span>
                          <div className="mt-1 text-ink-400">
                            {p.proveedor_id ? provMap.get(p.proveedor_id) ?? "—" : "Sin proveedor"}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-ink-500">
                          {formatMXN(p.precio_costo)}
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold tabular-nums text-ink-900">
                          {formatMXN(p.precio_venta)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold tabular-nums",
                              zero
                                ? "bg-red-100 text-red-700"
                                : low
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-emerald-100 text-emerald-700",
                            )}
                          >
                            {p.stock_actual} pza(s)
                          </span>
                          <div className="mt-0.5 text-[10px] text-ink-400">mín. {p.stock_minimo}</div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                                p.activo ? "bg-emerald-50 text-emerald-700" : "bg-ink-100 text-ink-500",
                              )}
                            >
                              {p.activo ? "Activo" : "Inactivo"}
                            </span>
                            {p.visible_en_tienda && (
                              <span className="text-[10px] font-medium text-brand-600">Visible Web</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setAdjustProd(p)}
                              title="Entrada de mercancía o ajuste por merma"
                            >
                              <ArrowDownUp className="size-3.5" /> Stock
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditProduct(p)}
                              title="Editar datos del producto"
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Contenido de pestaña: KARDEX */}
      {tab === "kardex" && (
        <div className="overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-ink-100">
          {kardex.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={<History className="size-8" />}
                title="Sin movimientos registrados"
                description="Cada venta, cancelación, compra o ajuste se audita automáticamente aquí."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-ink-100 bg-paper text-xs font-bold uppercase text-ink-500">
                  <tr>
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Producto</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3 text-right">Cantidad</th>
                    <th className="px-4 py-3 text-right">Stock Resultante</th>
                    <th className="px-4 py-3">Motivo / Auditoría</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {kardex.map((m) => (
                    <tr key={m.id} className="hover:bg-paper/60">
                      <td className="px-4 py-3 text-xs text-ink-500">{timeAgo(m.creado_en)}</td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-ink-900">{m.producto?.nombre ?? "Producto"}</div>
                        <div className="font-mono text-xs text-ink-400">{m.producto?.sku ?? m.producto_id}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-xs font-bold uppercase",
                            m.tipo === "compra" && "bg-emerald-100 text-emerald-700",
                            m.tipo === "venta" && "bg-brand-50 text-brand-700",
                            m.tipo === "cancelacion" && "bg-amber-100 text-amber-800",
                            m.tipo === "ajuste" && "bg-ink-100 text-ink-700",
                          )}
                        >
                          {m.tipo}
                        </span>
                      </td>
                      <td
                        className={cn(
                          "px-4 py-3 text-right font-extrabold tabular-nums",
                          m.cantidad > 0 ? "text-emerald-600" : "text-red-600",
                        )}
                      >
                        {m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-ink-900">
                        {m.stock_resultante} pzas
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-600">{m.motivo ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Contenido de pestaña: CATEGORÍAS */}
      {tab === "categorias" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categorias.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100"
            >
              <div>
                <p className="font-extrabold text-ink-900">{c.nombre}</p>
                <p className="font-mono text-xs text-ink-400">/{c.slug}</p>
              </div>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-xs font-bold",
                  c.activo ? "bg-emerald-100 text-emerald-700" : "bg-ink-100 text-ink-500",
                )}
              >
                {c.activo ? "Activa" : "Oculta"}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Contenido de pestaña: PROVEEDORES */}
      {tab === "proveedores" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {proveedores.map((pr) => (
            <div
              key={pr.id}
              className="flex flex-col justify-between gap-2 rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-extrabold text-ink-900">{pr.nombre}</p>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-bold",
                    pr.activo ? "bg-emerald-100 text-emerald-700" : "bg-ink-100 text-ink-500",
                  )}
                >
                  {pr.activo ? "Activo" : "Inactivo"}
                </span>
              </div>
              <div className="space-y-0.5 text-xs text-ink-500">
                <p>Tel: {pr.telefono ?? "No registrado"}</p>
                <p>Email: {pr.email ?? "No registrado"}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Crear / Editar Producto */}
      <ProductFormModal
        open={prodModalOpen}
        producto={editingProd}
        categorias={categorias}
        proveedores={proveedores}
        onClose={() => setProdModalOpen(false)}
        onSaved={(saved, isNew) => {
          setProductos((prev) =>
            isNew ? [saved, ...prev] : prev.map((item) => (item.id === saved.id ? saved : item)),
          );
          setProdModalOpen(false);
        }}
      />

      {/* Modal Ajustar Stock vía RPC ajustar_stock */}
      <AdjustStockModal
        producto={adjustProd}
        onClose={() => setAdjustProd(null)}
        onAdjusted={(prodId, nuevoStock, mov) => {
          setProductos((prev) =>
            prev.map((item) => (item.id === prodId ? { ...item, stock_actual: nuevoStock } : item)),
          );
          setKardex((prev) => [mov, ...prev]);
          setAdjustProd(null);
        }}
      />

      {/* Modal Nueva Categoría */}
      <CategoryFormModal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        onCreated={(cat) => {
          setCategorias((prev) => [...prev, cat]);
          setCatModalOpen(false);
        }}
      />

      {/* Modal Nuevo Proveedor */}
      <ProviderFormModal
        open={provModalOpen}
        onClose={() => setProvModalOpen(false)}
        onCreated={(prov) => {
          setProveedores((prev) => [...prev, prov]);
          setProvModalOpen(false);
        }}
      />
    </div>
  );
}

// Modal de Producto
function ProductFormModal({
  open,
  producto,
  categorias,
  proveedores,
  onClose,
  onSaved,
}: {
  open: boolean;
  producto: ProductoAdmin | null;
  categorias: CategoriaAdmin[];
  proveedores: ProveedorAdmin[];
  onClose: () => void;
  onSaved: (p: ProductoAdmin, isNew: boolean) => void;
}) {
  const isNew = !producto;
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProductoFormValues>({
    resolver: zodResolver(productoFormSchema),
    values: producto
      ? {
          sku: producto.sku,
          codigo_barras: producto.codigo_barras,
          nombre: producto.nombre,
          descripcion: producto.descripcion ?? "",
          categoria_id: producto.categoria_id ?? "",
          proveedor_id: producto.proveedor_id ?? "",
          precio_costo: String(producto.precio_costo),
          precio_venta: String(producto.precio_venta),
          stock_inicial: String(producto.stock_actual),
          stock_minimo: String(producto.stock_minimo),
          activo: producto.activo,
          visible_en_tienda: producto.visible_en_tienda,
        }
      : {
          sku: "",
          codigo_barras: "",
          nombre: "",
          descripcion: "",
          categoria_id: categorias[0]?.id ?? "",
          proveedor_id: proveedores[0]?.id ?? "",
          precio_costo: "0",
          precio_venta: "",
          stock_inicial: "0",
          stock_minimo: "5",
          activo: true,
          visible_en_tienda: true,
        },
  });

  async function onSubmit(v: ProductoFormValues) {
    const supabase = createClient();
    const basePayload = {
      sku: v.sku.trim().toUpperCase(),
      codigo_barras: v.codigo_barras.trim(),
      nombre: v.nombre.trim(),
      descripcion: v.descripcion?.trim() || null,
      categoria_id: v.categoria_id || null,
      proveedor_id: v.proveedor_id || null,
      precio_costo: Number(v.precio_costo),
      precio_venta: Number(v.precio_venta),
      stock_minimo: Number(v.stock_minimo),
      activo: v.activo,
      visible_en_tienda: v.visible_en_tienda,
    };

    if (isNew) {
      const { data, error } = await supabase
        .from("productos")
        .insert({ ...basePayload, stock_actual: Number(v.stock_inicial ?? "0") })
        .select("*")
        .single();
      if (error || !data) {
        return toast.error(friendlyError(error, "No se pudo registrar el producto."));
      }
      toast.success("Producto creado correctamente.");
      reset();
      onSaved(
        {
          ...(data as ProductoAdmin),
          precio_costo: Number(data.precio_costo),
          precio_venta: Number(data.precio_venta),
        },
        true,
      );
    } else {
      // Nota: stock_actual está protegido por REVOKE UPDATE column-level; se actualiza solo vía ajustar_stock().
      const { data, error } = await supabase
        .from("productos")
        .update(basePayload)
        .eq("id", producto.id)
        .select("*")
        .single();
      if (error || !data) {
        return toast.error(friendlyError(error, "No se pudo actualizar el producto."));
      }
      toast.success("Producto actualizado.");
      onSaved(
        {
          ...(data as ProductoAdmin),
          precio_costo: Number(data.precio_costo),
          precio_venta: Number(data.precio_venta),
        },
        false,
      );
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isNew ? "Nuevo producto" : `Editar · ${producto.sku}`}
      className="w-[min(94vw,38rem)]"
      dismissible={!isSubmitting}
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="SKU interno" placeholder="ESC-BIC-AZUL" error={errors.sku?.message} {...register("sku")} />
          <Field
            label="Código de barras (EAN / UPC)"
            placeholder="7501000100011"
            error={errors.codigo_barras?.message}
            {...register("codigo_barras")}
          />
        </div>
        <Field
          label="Nombre del producto"
          placeholder="Cuaderno Profesional Scribe 100 hojas"
          error={errors.nombre?.message}
          {...register("nombre")}
        />
        <Field
          label="Descripción corta (opcional)"
          placeholder="Pasta dura, cuadro grande…"
          error={errors.descripcion?.message}
          {...register("descripcion")}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-ink-700">Categoría</label>
            <select
              {...register("categoria_id")}
              className="h-11 w-full rounded-xl bg-white px-3 text-sm ring-1 ring-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="">Sin categoría</option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-ink-700">Proveedor</label>
            <select
              {...register("proveedor_id")}
              className="h-11 w-full rounded-xl bg-white px-3 text-sm ring-1 ring-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="">Sin proveedor</option>
              {proveedores.map((pr) => (
                <option key={pr.id} value={pr.id}>
                  {pr.nombre}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field
            label="Precio costo (MXN)"
            inputMode="decimal"
            error={errors.precio_costo?.message}
            {...register("precio_costo")}
          />
          <Field
            label="Precio venta (MXN)"
            inputMode="decimal"
            error={errors.precio_venta?.message}
            {...register("precio_venta")}
          />
          <Field
            label="Alerta stock mínimo"
            inputMode="numeric"
            error={errors.stock_minimo?.message}
            {...register("stock_minimo")}
          />
        </div>
        {isNew && (
          <Field
            label="Stock inicial (piezas)"
            inputMode="numeric"
            error={errors.stock_inicial?.message}
            {...register("stock_inicial")}
          />
        )}
        <div className="flex flex-wrap gap-6 pt-1 text-sm">
          <label className="flex items-center gap-2 font-semibold text-ink-700">
            <input type="checkbox" className="size-4 accent-brand-600" {...register("activo")} />
            Producto activo (POS y sistema)
          </label>
          <label className="flex items-center gap-2 font-semibold text-ink-700">
            <input type="checkbox" className="size-4 accent-brand-600" {...register("visible_en_tienda")} />
            Visible en tienda en línea
          </label>
        </div>
        <div className="flex gap-3 pt-2">
          <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" className="flex-1" loading={isSubmitting}>
            <PackagePlus className="size-4" />
            {isNew ? "Crear producto" : "Guardar cambios"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// Modal de Ajuste de Stock (RPC ajustar_stock)
function AdjustStockModal({
  producto,
  onClose,
  onAdjusted,
}: {
  producto: ProductoAdmin | null;
  onClose: () => void;
  onAdjusted: (prodId: string, nuevoStock: number, mov: MovimientoKardex) => void;
}) {
  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AjusteStockValues>({
    resolver: zodResolver(ajusteStockSchema),
    defaultValues: { tipo: "compra", operacion: "entrada", cantidad: "", motivo: "" },
  });

  const operacion = watch("operacion");

  async function onSubmit(v: AjusteStockValues) {
    if (!producto) return;
    const cant = Number(v.cantidad);
    const delta = v.operacion === "entrada" ? cant : -cant;
    if (producto.stock_actual + delta < 0) {
      return toast.error(`No puedes descontar ${cant} pzas; solo hay ${producto.stock_actual} en existencia.`);
    }

    const { data, error } = await createClient().rpc("ajustar_stock", {
      p_producto_id: producto.id,
      p_delta: delta,
      p_motivo: v.motivo.trim(),
      p_tipo: v.tipo,
    });

    if (error || typeof data !== "number") {
      return toast.error(friendlyError(error, "No se pudo ajustar el inventario."));
    }

    toast.success(`Stock actualizado: ${data} pza(s) disponibles.`);
    const nuevoMov: MovimientoKardex = {
      id: Date.now(),
      producto_id: producto.id,
      tipo: v.tipo,
      cantidad: delta,
      stock_resultante: data,
      motivo: v.motivo.trim(),
      creado_en: new Date().toISOString(),
      producto: { nombre: producto.nombre, sku: producto.sku },
    };
    reset();
    onAdjusted(producto.id, data, nuevoMov);
  }

  return (
    <Modal
      open={Boolean(producto)}
      onClose={onClose}
      title={producto ? `Ajustar stock · ${producto.nombre}` : "Ajustar stock"}
      dismissible={!isSubmitting}
    >
      {producto && (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl bg-paper p-3.5 text-sm">
            <span className="text-ink-500">Existencia actual en bodega:</span>
            <span className="text-base font-extrabold tabular-nums text-ink-900">
              {producto.stock_actual} pza(s)
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label
              className={cn(
                "flex cursor-pointer items-center justify-center rounded-xl p-3 text-sm font-bold ring-1 transition",
                operacion === "entrada"
                  ? "bg-emerald-50 text-emerald-700 ring-2 ring-emerald-600"
                  : "bg-white text-ink-700 ring-ink-100",
              )}
            >
              <input type="radio" value="entrada" className="sr-only" {...register("operacion")} />
              + Entrada de mercancía
            </label>
            <label
              className={cn(
                "flex cursor-pointer items-center justify-center rounded-xl p-3 text-sm font-bold ring-1 transition",
                operacion === "salida"
                  ? "bg-red-50 text-red-700 ring-2 ring-red-600"
                  : "bg-white text-ink-700 ring-ink-100",
              )}
            >
              <input type="radio" value="salida" className="sr-only" {...register("operacion")} />
              − Salida / Merma
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-ink-700">Clasificación Kardex</label>
              <select
                {...register("tipo")}
                className="h-11 w-full rounded-xl bg-white px-3 text-sm ring-1 ring-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="compra">Compra a proveedor</option>
                <option value="ajuste">Ajuste de inventario / Merma</option>
              </select>
            </div>
            <Field
              label="Cantidad (piezas)"
              inputMode="numeric"
              placeholder="Ej. 24"
              error={errors.cantidad?.message}
              {...register("cantidad")}
            />
          </div>

          <Field
            label="Motivo de auditoría"
            placeholder="Factura #A-402 Distribuidora Escolar / Conteo físico…"
            error={errors.motivo?.message}
            {...register("motivo")}
          />

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" className="flex-1" loading={isSubmitting}>
              Aplicar movimiento
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

// Modal Nueva Categoría
function CategoryFormModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (c: CategoriaAdmin) => void;
}) {
  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CategoriaFormValues>({
    resolver: zodResolver(categoriaFormSchema),
    defaultValues: { nombre: "", slug: "", activo: true },
  });

  async function onSubmit(v: CategoriaFormValues) {
    const { data, error } = await createClient()
      .from("categorias")
      .insert({ nombre: v.nombre.trim(), slug: v.slug.trim(), activo: v.activo })
      .select("*")
      .single();
    if (error || !data) {
      return toast.error(friendlyError(error, "No se pudo crear la categoría."));
    }
    toast.success("Categoría registrada.");
    reset();
    onCreated(data as CategoriaAdmin);
  }

  return (
    <Modal open={open} onClose={onClose} title="Nueva categoría" dismissible={!isSubmitting}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Field
          label="Nombre de la categoría"
          placeholder="Cómputo y consumibles"
          error={errors.nombre?.message}
          {...register("nombre", {
            onChange: (e) => {
              const s = normalizeText(e.target.value)
                .replace(/[^a-z0-9\s-]/g, "")
                .replace(/\s+/g, "-");
              setValue("slug", s, { shouldValidate: true });
            },
          })}
        />
        <Field label="Slug URL" placeholder="computo-y-consumibles" error={errors.slug?.message} {...register("slug")} />
        <label className="flex items-center gap-2 text-sm font-semibold text-ink-700">
          <input type="checkbox" className="size-4 accent-brand-600" {...register("activo")} />
          Categoría activa en tienda
        </label>
        <div className="flex gap-3 pt-2">
          <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" className="flex-1" loading={isSubmitting}>
            Guardar categoría
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// Modal Nuevo Proveedor
function ProviderFormModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (p: ProveedorAdmin) => void;
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProveedorFormValues>({
    resolver: zodResolver(proveedorFormSchema),
    defaultValues: { nombre: "", telefono: "", email: "", activo: true },
  });

  async function onSubmit(v: ProveedorFormValues) {
    const { data, error } = await createClient()
      .from("proveedores")
      .insert({
        nombre: v.nombre.trim(),
        telefono: v.telefono.trim() || null,
        email: v.email.trim() || null,
        activo: v.activo,
      })
      .select("*")
      .single();
    if (error || !data) {
      return toast.error(friendlyError(error, "No se pudo registrar el proveedor."));
    }
    toast.success("Proveedor registrado.");
    reset();
    onCreated(data as ProveedorAdmin);
  }

  return (
    <Modal open={open} onClose={onClose} title="Nuevo proveedor" dismissible={!isSubmitting}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Field
          label="Razón social o nombre comercial"
          placeholder="Distribuidora Papelera de Occidente"
          error={errors.nombre?.message}
          {...register("nombre")}
        />
        <Field
          label="Teléfono (10 dígitos, opcional)"
          inputMode="tel"
          placeholder="3481023344"
          error={errors.telefono?.message}
          {...register("telefono")}
        />
        <Field
          label="Correo electrónico (opcional)"
          type="email"
          placeholder="ventas@proveedor.mx"
          error={errors.email?.message}
          {...register("email")}
        />
        <label className="flex items-center gap-2 text-sm font-semibold text-ink-700">
          <input type="checkbox" className="size-4 accent-brand-600" {...register("activo")} />
          Proveedor activo
        </label>
        <div className="flex gap-3 pt-2">
          <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" className="flex-1" loading={isSubmitting}>
            Guardar proveedor
          </Button>
        </div>
      </form>
    </Modal>
  );
}
