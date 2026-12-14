"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MapPin, Pencil, Plus, ShieldCheck, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { createClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/errors";
import {
  staffRolSchema,
  zonaEnvioFormSchema,
  type StaffRolValues,
  type ZonaEnvioFormValues,
} from "@/lib/validation/schemas";
import { cn, formatMXN } from "@/lib/utils";
import type { StaffAdmin, ZonaEnvioAdmin } from "@/lib/types";

export function ConfiguracionManager({
  initialZonas,
  initialStaff,
}: {
  initialZonas: ZonaEnvioAdmin[];
  initialStaff: StaffAdmin[];
}) {
  const [zonas, setZonas] = useState<ZonaEnvioAdmin[]>(initialZonas);
  const [staff, setStaff] = useState<StaffAdmin[]>(initialStaff);
  const [editingZona, setEditingZona] = useState<ZonaEnvioAdmin | null>(null);
  const [zonaModalOpen, setZonaModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffAdmin | null>(null);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Zonas de Cobertura y Ajustes del Sistema</h1>
        <p className="text-sm text-ink-500">
          Administración de códigos postales autorizados en Arandas, Jalisco, tarifas de entrega y roles del personal.
        </p>
      </div>

      {/* Sección 1: Zonas de Envío (Arandas, Jalisco) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-600">
              <MapPin className="size-5" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold">Cobertura Geográfica (Arandas, Jalisco)</h2>
              <p className="text-xs text-ink-500">
                El trigger PL/pgSQL <code className="font-mono">fn_validar_cp_arandas</code> bloquea cualquier CP que no esté activo aquí.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            onClick={() => {
              setEditingZona(null);
              setZonaModalOpen(true);
            }}
          >
            <Plus className="size-4" /> Agregar CP de Arandas
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {zonas.map((z) => (
            <div
              key={z.codigo_postal}
              className="flex flex-col justify-between rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xl font-extrabold text-brand-600">CP {z.codigo_postal}</span>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-bold",
                      z.activo ? "bg-emerald-100 text-emerald-700" : "bg-ink-100 text-ink-500",
                    )}
                  >
                    {z.activo ? "Cobertura Activa" : "Pausado"}
                  </span>
                </div>
                <p className="mt-1 text-xs font-semibold text-ink-500">
                  {z.municipio}, {z.estado}
                </p>

                <dl className="mt-4 space-y-1.5 rounded-2xl bg-paper p-3 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-ink-500">Tarifa de envío local:</dt>
                    <dd className="font-extrabold tabular-nums text-ink-900">{formatMXN(z.costo_envio)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-ink-500">Compra mínima p/ envío:</dt>
                    <dd className="font-bold tabular-nums text-ink-800">{formatMXN(z.pedido_minimo)}</dd>
                  </div>
                </dl>
              </div>

              <Button
                variant="secondary"
                size="sm"
                className="mt-4 w-full"
                onClick={() => {
                  setEditingZona(z);
                  setZonaModalOpen(true);
                }}
              >
                <Pencil className="size-3.5" /> Editar tarifa / estado
              </Button>
            </div>
          ))}
        </div>
      </section>

      {/* Sección 2: Personal y Permisos RBAC */}
      <section className="space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-sun-500/20 text-amber-800">
            <Users className="size-5" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold">Personal y Roles Operativos (RBAC + RLS)</h2>
            <p className="text-xs text-ink-500">
              Control de permisos para Administradores, Cajeros (POS), Almacén (Inventario) y Repartidores (Envíos).
            </p>
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-ink-100">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-ink-100 bg-paper text-xs font-bold uppercase text-ink-500">
                <tr>
                  <th className="px-5 py-3">Colaborador</th>
                  <th className="px-5 py-3">Rol Asignado</th>
                  <th className="px-5 py-3">Permisos RLS</th>
                  <th className="px-5 py-3 text-center">Estado</th>
                  <th className="px-5 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {staff.map((u) => (
                  <tr key={u.id} className="hover:bg-paper/60">
                    <td className="px-5 py-3">
                      <div className="font-bold text-ink-900">{u.nombre}</div>
                      <div className="font-mono text-xs text-ink-400">UID: {u.id.slice(0, 8)}…</div>
                    </td>
                    <td className="px-5 py-3">
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-1 text-xs font-extrabold uppercase text-brand-700">
                        <ShieldCheck className="size-3.5" /> {u.rol}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs text-ink-600">
                      {u.rol === "admin" && "Acceso total (POS, Kanban, Inventario, Cortes, Reportes y Ajustes)"}
                      {u.rol === "cajero" && "Punto de Venta (POS), apertura/cierre de caja, Kanban y Clientes"}
                      {u.rol === "almacen" && "Catálogo de productos, Kardex (ajustar_stock), categorías y Kanban"}
                      {u.rol === "repartidor" && "Bandeja de envíos locales en Arandas y confirmación de entrega"}
                    </td>
                    <td className="px-5 py-3 text-center">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-xs font-bold",
                          u.activo ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700",
                        )}
                      >
                        {u.activo ? "Activo" : "Suspendido"}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Button variant="ghost" size="sm" onClick={() => setEditingStaff(u)}>
                        <Pencil className="size-3.5" /> Editar rol
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Modal Crear / Editar Zona CP */}
      <ZonaModal
        open={zonaModalOpen}
        zona={editingZona}
        onClose={() => setZonaModalOpen(false)}
        onSaved={(saved, isNew) => {
          setZonas((prev) =>
            isNew
              ? [...prev, saved]
              : prev.map((z) => (z.codigo_postal === saved.codigo_postal ? saved : z)),
          );
          setZonaModalOpen(false);
        }}
      />

      {/* Modal Editar Rol de Staff */}
      <StaffModal
        staffMember={editingStaff}
        onClose={() => setEditingStaff(null)}
        onSaved={(updated) => {
          setStaff((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
          setEditingStaff(null);
        }}
      />
    </div>
  );
}

function ZonaModal({
  open,
  zona,
  onClose,
  onSaved,
}: {
  open: boolean;
  zona: ZonaEnvioAdmin | null;
  onClose: () => void;
  onSaved: (z: ZonaEnvioAdmin, isNew: boolean) => void;
}) {
  const isNew = !zona;
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ZonaEnvioFormValues>({
    resolver: zodResolver(zonaEnvioFormSchema),
    values: zona
      ? {
          codigo_postal: zona.codigo_postal,
          costo_envio: String(zona.costo_envio),
          pedido_minimo: String(zona.pedido_minimo),
          activo: zona.activo,
        }
      : { codigo_postal: "47180", costo_envio: "30", pedido_minimo: "80", activo: true },
  });

  async function onSubmit(v: ZonaEnvioFormValues) {
    const supabase = createClient();
    const payload = {
      codigo_postal: v.codigo_postal.trim(),
      municipio: "Arandas",
      estado: "Jalisco",
      costo_envio: Number(v.costo_envio),
      pedido_minimo: Number(v.pedido_minimo),
      activo: v.activo,
    };

    const { data, error } = isNew
      ? await supabase.from("zonas_envio_cp").insert(payload).select("*").single()
      : await supabase
          .from("zonas_envio_cp")
          .update({
            costo_envio: payload.costo_envio,
            pedido_minimo: payload.pedido_minimo,
            activo: payload.activo,
          })
          .eq("codigo_postal", zona.codigo_postal)
          .select("*")
          .single();

    if (error || !data) {
      return toast.error(friendlyError(error, "No se pudo guardar la zona postal."));
    }

    toast.success("Zona de cobertura actualizada.");
    onSaved(
      {
        codigo_postal: data.codigo_postal,
        municipio: data.municipio,
        estado: data.estado,
        costo_envio: Number(data.costo_envio),
        pedido_minimo: Number(data.pedido_minimo),
        activo: data.activo,
      },
      isNew,
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isNew ? "Agregar CP de Arandas" : `Configurar CP ${zona.codigo_postal}`}
      dismissible={!isSubmitting}
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Field
          label="Código Postal (Arandas, Jalisco)"
          inputMode="numeric"
          maxLength={5}
          disabled={!isNew}
          error={errors.codigo_postal?.message}
          {...register("codigo_postal")}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Costo de envío local (MXN)"
            inputMode="decimal"
            error={errors.costo_envio?.message}
            {...register("costo_envio")}
          />
          <Field
            label="Pedido mínimo (MXN)"
            inputMode="decimal"
            error={errors.pedido_minimo?.message}
            {...register("pedido_minimo")}
          />
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold text-ink-700">
          <input type="checkbox" className="size-4 accent-brand-600" {...register("activo")} />
          Habilitar entregas en este código postal
        </label>
        <div className="flex gap-3 pt-2">
          <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" className="flex-1" loading={isSubmitting}>
            Guardar zona
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function StaffModal({
  staffMember,
  onClose,
  onSaved,
}: {
  staffMember: StaffAdmin | null;
  onClose: () => void;
  onSaved: (s: StaffAdmin) => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<StaffRolValues>({
    resolver: zodResolver(staffRolSchema),
    values: staffMember
      ? { nombre: staffMember.nombre, rol: staffMember.rol, activo: staffMember.activo }
      : { nombre: "", rol: "cajero", activo: true },
  });

  async function onSubmit(v: StaffRolValues) {
    if (!staffMember) return;
    const { data, error } = await createClient()
      .from("usuarios_staff")
      .update({ nombre: v.nombre.trim(), rol: v.rol, activo: v.activo })
      .eq("id", staffMember.id)
      .select("*")
      .single();

    if (error || !data) {
      return toast.error(friendlyError(error, "No se pudo actualizar el colaborador."));
    }
    toast.success("Permisos actualizados.");
    onSaved(data as StaffAdmin);
  }

  return (
    <Modal
      open={Boolean(staffMember)}
      onClose={onClose}
      title={staffMember ? `Permisos · ${staffMember.nombre}` : "Colaborador"}
      dismissible={!isSubmitting}
    >
      {staffMember && (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <Field label="Nombre del colaborador" error={errors.nombre?.message} {...register("nombre")} />
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-ink-700">Rol operativo</label>
            <select
              {...register("rol")}
              className="h-11 w-full rounded-xl bg-white px-3 text-sm ring-1 ring-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="admin">Administrador (Control total)</option>
              <option value="cajero">Cajero (POS + Kanban + Clientes)</option>
              <option value="almacen">Almacén (Inventario + Kardex + Kanban)</option>
              <option value="repartidor">Repartidor (Envíos locales Arandas)</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold text-ink-700">
            <input type="checkbox" className="size-4 accent-brand-600" {...register("activo")} />
            Acceso activo al backoffice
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
