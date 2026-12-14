"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Mail, MapPin, Pencil, Phone, Search, ShoppingBag, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { createClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/errors";
import { clienteStaffSchema, type ClienteStaffValues } from "@/lib/validation/schemas";
import { cn, formatMXN, normalizeText, timeAgo } from "@/lib/utils";
import type { ClienteAdmin } from "@/lib/types";

export function ClientesManager({
  initialClientes,
  canEdit,
}: {
  initialClientes: ClienteAdmin[];
  canEdit: boolean;
}) {
  const [clientes, setClientes] = useState<ClienteAdmin[]>(initialClientes);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<ClienteAdmin | null>(null);
  const [editing, setEditing] = useState<ClienteAdmin | null>(null);

  const filtered = useMemo(() => {
    const q = normalizeText(query);
    if (!q) return clientes;
    return clientes.filter(
      (c) =>
        normalizeText(c.nombre).includes(q) ||
        normalizeText(c.email).includes(q) ||
        (c.telefono ?? "").includes(q),
    );
  }, [clientes, query]);

  const totals = useMemo(() => {
    const conCompras = clientes.filter((c) => c.pedidos_count > 0).length;
    const ingresosClientes = clientes.reduce((s, c) => s + c.total_gastado, 0);
    return { total: clientes.length, conCompras, ingresosClientes };
  }, [clientes]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Directorio de Clientes (CRM)</h1>
          <p className="text-sm text-ink-500">
            Clientes registrados en Web y App Móvil, libretas de direcciones en Arandas y valor histórico de compra.
          </p>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, correo o teléfono…"
            className="h-10 w-72 rounded-xl bg-white pl-9 pr-3 text-sm ring-1 ring-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
      </div>

      {/* KPIs CRM */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-500">Clientes registrados</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">{totals.total}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">
          <p className="text-xs font-bold uppercase tracking-wider text-brand-600">Clientes con pedidos</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-brand-600">{totals.conCompras}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">Facturación digital acumulada</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-600">
            {formatMXN(totals.ingresosClientes)}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-ink-100">
        {filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<Users className="size-8" />}
              title="Sin clientes que coincidan"
              description="Los clientes que se registren desde la tienda web o la app móvil aparecerán aquí."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-ink-100 bg-paper text-xs font-bold uppercase text-ink-500">
                <tr>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Contacto</th>
                  <th className="px-4 py-3">Direcciones (Arandas)</th>
                  <th className="px-4 py-3 text-center">Pedidos</th>
                  <th className="px-4 py-3 text-right">Total Comprado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {filtered.map((c) => {
                  const dirPrincipal = c.direcciones.find((d) => d.es_principal) ?? c.direcciones[0];
                  return (
                    <tr key={c.id} className="hover:bg-paper/60">
                      <td className="px-4 py-3">
                        <div className="font-bold text-ink-900">{c.nombre}</div>
                        <div className="text-xs text-ink-400">Alta {timeAgo(c.creado_en)}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="flex items-center gap-1.5 text-ink-700">
                          <Mail className="size-3.5 text-ink-400" /> {c.email}
                        </div>
                        {c.telefono && (
                          <div className="mt-0.5 flex items-center gap-1.5 text-ink-500">
                            <Phone className="size-3.5 text-ink-400" /> {c.telefono}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-600">
                        {dirPrincipal ? (
                          <div>
                            <span className="font-semibold text-ink-800">
                              {dirPrincipal.calle} #{dirPrincipal.num_exterior}
                            </span>{" "}
                            · Col. {dirPrincipal.colonia} (CP {dirPrincipal.codigo_postal})
                          </div>
                        ) : (
                          <span className="text-ink-400">Sin dirección guardada</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-extrabold text-brand-700">
                          <ShoppingBag className="size-3" /> {c.pedidos_count}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold tabular-nums text-ink-900">
                        {formatMXN(c.total_gastado)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button variant="secondary" size="sm" onClick={() => setSelected(c)}>
                            Ficha
                          </Button>
                          {canEdit && (
                            <Button variant="ghost" size="sm" onClick={() => setEditing(c)} title="Editar cliente">
                              <Pencil className="size-3.5" />
                            </Button>
                          )}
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

      {/* Modal Ficha de Direcciones del Cliente */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Ficha de cliente · ${selected.nombre}` : "Cliente"}
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="rounded-2xl bg-paper p-4">
              <p className="font-bold text-ink-900">{selected.email}</p>
              <p className="text-xs text-ink-500">
                Teléfono: {selected.telefono ?? "No registrado"} · Promociones:{" "}
                {selected.acepta_promos ? "Aceptadas" : "No"}
              </p>
            </div>
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-500">
                Direcciones guardadas en Arandas ({selected.direcciones.length})
              </h3>
              {selected.direcciones.length === 0 ? (
                <p className="text-xs text-ink-400">El cliente aún no ha guardado direcciones de entrega.</p>
              ) : (
                <div className="space-y-2">
                  {selected.direcciones.map((d) => (
                    <div key={d.id} className="rounded-2xl p-3 ring-1 ring-ink-100">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-bold text-ink-900">
                          <MapPin className="size-3.5 text-brand-600" /> {d.alias}
                        </span>
                        {d.es_principal && (
                          <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700">
                            Principal
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-ink-600">
                        {d.calle} #{d.num_exterior}
                        {d.num_interior ? `, Int. ${d.num_interior}` : ""}, Col. {d.colonia} · CP {d.codigo_postal}
                      </p>
                      {d.referencias && <p className="mt-0.5 text-xs italic text-ink-400">Ref: {d.referencias}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <Button className="w-full" onClick={() => setSelected(null)}>
              Cerrar
            </Button>
          </div>
        )}
      </Modal>

      {/* Modal Editar Cliente */}
      <EditClientModal
        cliente={editing}
        onClose={() => setEditing(null)}
        onSaved={(updated) => {
          setClientes((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
          setEditing(null);
        }}
      />
    </div>
  );
}

function EditClientModal({
  cliente,
  onClose,
  onSaved,
}: {
  cliente: ClienteAdmin | null;
  onClose: () => void;
  onSaved: (c: ClienteAdmin) => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ClienteStaffValues>({
    resolver: zodResolver(clienteStaffSchema),
    values: cliente
      ? {
          nombre: cliente.nombre,
          telefono: cliente.telefono ?? "",
          acepta_promos: cliente.acepta_promos,
        }
      : { nombre: "", telefono: "", acepta_promos: false },
  });

  async function onSubmit(v: ClienteStaffValues) {
    if (!cliente) return;
    const { error } = await createClient()
      .from("clientes")
      .update({
        nombre: v.nombre.trim(),
        telefono: v.telefono.trim() || null,
        acepta_promos: v.acepta_promos,
      })
      .eq("id", cliente.id);

    if (error) {
      return toast.error(friendlyError(error, "No se pudo actualizar el cliente."));
    }
    toast.success("Datos del cliente actualizados.");
    onSaved({
      ...cliente,
      nombre: v.nombre.trim(),
      telefono: v.telefono.trim() || null,
      acepta_promos: v.acepta_promos,
    });
  }

  return (
    <Modal
      open={Boolean(cliente)}
      onClose={onClose}
      title={cliente ? `Editar · ${cliente.nombre}` : "Editar cliente"}
      dismissible={!isSubmitting}
    >
      {cliente && (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <Field label="Nombre completo" error={errors.nombre?.message} {...register("nombre")} />
          <Field
            label="Teléfono de contacto (10 dígitos)"
            inputMode="tel"
            placeholder="3481023344"
            error={errors.telefono?.message}
            {...register("telefono")}
          />
          <label className="flex items-center gap-2 text-sm font-semibold text-ink-700">
            <input type="checkbox" className="size-4 accent-brand-600" {...register("acepta_promos")} />
            Autoriza recibir promociones escolares
          </label>
          <div className="flex gap-3 pt-2">
            <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" className="flex-1" loading={isSubmitting}>
              Guardar cambios
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
