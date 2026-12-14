"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDownLeft, ArrowUpRight, Banknote, CheckCircle2, Clock, Landmark, Lock, Plus, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { OpenRegister } from "@/components/pos/open-register";
import { CloseRegisterModal } from "@/components/pos/close-register-modal";
import { createClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/errors";
import { movimientoCajaSchema, type MovimientoCajaValues } from "@/lib/validation/schemas";
import { cn, formatMXN, timeAgo } from "@/lib/utils";
import type { MovimientoCajaItem, SesionCaja, SesionCajaDetalle } from "@/lib/types";

export interface PagoOnlineTurno {
  id: string;
  folio: number;
  metodo: "efectivo" | "transferencia";
  monto: number;
  fecha: string;
  canal: string;
}

export function CajaManager({
  userId,
  userName,
  initialSesiones,
  initialMovimientos,
  initialVentasEfectivoTurno,
  initialVentasOnlineEfectivo = 0,
  initialVentasOnlineTransferencia = 0,
  initialPagosOnlineTurno = [],
}: {
  userId: string;
  userName: string;
  initialSesiones: SesionCajaDetalle[];
  initialMovimientos: MovimientoCajaItem[];
  initialVentasEfectivoTurno: number;
  initialVentasOnlineEfectivo?: number;
  initialVentasOnlineTransferencia?: number;
  initialPagosOnlineTurno?: PagoOnlineTurno[];
}) {
  const [sesiones, setSesiones] = useState<SesionCajaDetalle[]>(initialSesiones);
  const [movimientos, setMovimientos] = useState<MovimientoCajaItem[]>(initialMovimientos);
  const [movModalOpen, setMovModalOpen] = useState(false);
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [openModal, setOpenModal] = useState(false);

  const sesionActiva = useMemo(
    () => sesiones.find((s) => s.cajero_id === userId && s.estado === "abierta") ?? null,
    [sesiones, userId],
  );

  const movsActiva = useMemo(
    () => (sesionActiva ? movimientos.filter((m) => m.sesion_id === sesionActiva.id) : []),
    [movimientos, sesionActiva],
  );

  const resumenTurno = useMemo(() => {
    if (!sesionActiva) return null;
    const ingresos = movsActiva.filter((m) => m.tipo === "ingreso").reduce((s, m) => s + m.monto, 0);
    const retiros = movsActiva.filter((m) => m.tipo === "retiro").reduce((s, m) => s + m.monto, 0);
    // El efectivo esperado incluye ventas POS + ventas en línea pagadas en efectivo en este turno
    const esperadoEfectivo =
      sesionActiva.fondo_inicial + initialVentasEfectivoTurno + initialVentasOnlineEfectivo + ingresos - retiros;
    const totalConTransferencias = esperadoEfectivo + initialVentasOnlineTransferencia;
    return { ingresos, retiros, esperado: esperadoEfectivo, totalConTransferencias };
  }, [sesionActiva, movsActiva, initialVentasEfectivoTurno, initialVentasOnlineEfectivo, initialVentasOnlineTransferencia]);

  function handleOpened(nueva: SesionCaja) {
    const detalle: SesionCajaDetalle = {
      id: nueva.id,
      cajero_id: userId,
      fondo_inicial: nueva.fondo_inicial,
      monto_esperado: null,
      monto_declarado: null,
      diferencia: null,
      estado: "abierta",
      abierta_en: nueva.abierta_en,
      cerrada_en: null,
      cajero: { nombre: userName },
    };
    setSesiones((prev) => [detalle, ...prev]);
    setOpenModal(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Caja y Cortes de Turno</h1>
          <p className="text-sm text-ink-500">
            Control de efectivo en cajón, ingresos/retiros manuales y auditoría de arqueos cerrados.
          </p>
        </div>
        {sesionActiva ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setMovModalOpen(true)}>
              <Plus className="size-4" /> Registrar ingreso / retiro
            </Button>
            <Button variant="danger" size="sm" onClick={() => setCloseModalOpen(true)}>
              <Lock className="size-4" /> Realizar corte de caja
            </Button>
          </div>
        ) : (
          <Button size="sm" onClick={() => setOpenModal(true)}>
            <Wallet className="size-4" /> Abrir turno de caja
          </Button>
        )}
      </div>

      {/* Panel de Sesión Activa */}
      {sesionActiva && resumenTurno ? (
        <div className="rounded-3xl bg-white p-6 shadow-card ring-1 ring-ink-100">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 pb-4">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-2xl bg-emerald-100 text-emerald-700">
                <Wallet className="size-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold">Turno activo · {userName}</h2>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                    Abierta {timeAgo(sesionActiva.abierta_en)}
                  </span>
                </div>
                <p className="text-xs text-ink-500">ID de sesión: {sesionActiva.id.slice(0, 8)}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-6 text-right">
              <div>
                <p className="text-xs font-bold uppercase text-ink-500">Efectivo esperado en cajón</p>
                <p className="text-2xl font-extrabold tabular-nums text-brand-600">
                  {formatMXN(resumenTurno.esperado)}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-ink-500">Total turno (+ Transferencias)</p>
                <p className="text-2xl font-extrabold tabular-nums text-emerald-600">
                  {formatMXN(resumenTurno.totalConTransferencias)}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-2xl bg-paper p-3.5">
              <p className="text-xs text-ink-500">Fondo inicial</p>
              <p className="mt-0.5 text-lg font-extrabold tabular-nums">
                {formatMXN(sesionActiva.fondo_inicial)}
              </p>
            </div>
            <div className="rounded-2xl bg-paper p-3.5">
              <p className="text-xs text-ink-500">Ventas POS (Efectivo)</p>
              <p className="mt-0.5 text-lg font-extrabold tabular-nums text-brand-600">
                +{formatMXN(initialVentasEfectivoTurno)}
              </p>
            </div>
            <div className="rounded-2xl bg-paper p-3.5">
              <p className="text-xs text-ink-500">En línea (Efectivo)</p>
              <p className="mt-0.5 text-lg font-extrabold tabular-nums text-brand-600">
                +{formatMXN(initialVentasOnlineEfectivo)}
              </p>
            </div>
            <div className="rounded-2xl bg-paper p-3.5">
              <p className="text-xs text-ink-500">En línea (Transferencia)</p>
              <p className="mt-0.5 text-lg font-extrabold tabular-nums text-sky-600">
                +{formatMXN(initialVentasOnlineTransferencia)}
              </p>
            </div>
            <div className="rounded-2xl bg-paper p-3.5">
              <p className="text-xs text-ink-500">Ingresos manuales</p>
              <p className="mt-0.5 text-lg font-extrabold tabular-nums text-emerald-600">
                +{formatMXN(resumenTurno.ingresos)}
              </p>
            </div>
            <div className="rounded-2xl bg-paper p-3.5">
              <p className="text-xs text-ink-500">Retiros / Gastos</p>
              <p className="mt-0.5 text-lg font-extrabold tabular-nums text-red-600">
                −{formatMXN(resumenTurno.retiros)}
              </p>
            </div>
          </div>

          {/* Desglose de pedidos en línea cobrados durante el turno */}
          {initialPagosOnlineTurno.length > 0 && (
            <div className="mt-5">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-500">
                Ventas en línea cobradas en este turno ({initialPagosOnlineTurno.length})
              </h3>
              <div className="divide-y divide-ink-100 rounded-2xl ring-1 ring-ink-100">
                {initialPagosOnlineTurno.map((p) => (
                  <div key={`${p.id}-${p.metodo}`} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <div className="flex items-center gap-2.5">
                      {p.metodo === "efectivo" ? (
                        <Banknote className="size-4 text-emerald-600" />
                      ) : (
                        <Landmark className="size-4 text-sky-600" />
                      )}
                      <div>
                        <p className="font-semibold text-ink-900">
                          Pedido #{p.folio} · {p.metodo === "efectivo" ? "Efectivo (a cajón)" : "Transferencia SPEI"}
                        </p>
                        <p className="text-xs text-ink-400">
                          Canal {p.canal.toUpperCase()} · {timeAgo(p.fecha)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "font-extrabold tabular-nums",
                        p.metodo === "efectivo" ? "text-emerald-600" : "text-sky-600",
                      )}
                    >
                      +{formatMXN(p.monto)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Lista de movimientos manuales del turno */}
          <div className="mt-5">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-500">
              Movimientos de efectivo del turno ({movsActiva.length})
            </h3>
            {movsActiva.length === 0 ? (
              <p className="rounded-2xl bg-paper/60 p-4 text-xs text-ink-500">
                No se han registrado entradas de morralla ni retiros parciales en este turno.
              </p>
            ) : (
              <div className="divide-y divide-ink-100 rounded-2xl ring-1 ring-ink-100">
                {movsActiva.map((m) => (
                  <div key={m.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <div className="flex items-center gap-2.5">
                      {m.tipo === "ingreso" ? (
                        <ArrowDownLeft className="size-4 text-emerald-600" />
                      ) : (
                        <ArrowUpRight className="size-4 text-red-600" />
                      )}
                      <div>
                        <p className="font-semibold text-ink-900">{m.concepto}</p>
                        <p className="text-xs text-ink-400">{timeAgo(m.creado_en)}</p>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "font-extrabold tabular-nums",
                        m.tipo === "ingreso" ? "text-emerald-600" : "text-red-600",
                      )}
                    >
                      {m.tipo === "ingreso" ? `+${formatMXN(m.monto)}` : `−${formatMXN(m.monto)}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-3xl bg-white p-6 shadow-card ring-1 ring-ink-100">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-2xl bg-amber-100 text-amber-700">
                <Clock className="size-5" />
              </span>
              <div>
                <h2 className="font-extrabold text-ink-900">No tienes una caja abierta en este momento</h2>
                <p className="text-xs text-ink-500">
                  Abre una sesión de caja para poder cobrar en el Punto de Venta y registrar movimientos de efectivo.
                </p>
              </div>
            </div>
            <Button onClick={() => setOpenModal(true)}>Abrir caja ahora</Button>
          </div>
        </div>
      )}

      {/* Historial de Sesiones y Cortes de Caja */}
      <div className="overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-ink-100">
        <div className="border-b border-ink-100 px-6 py-4">
          <h2 className="text-base font-extrabold">Historial de Sesiones y Arqueos de Caja</h2>
        </div>
        {sesiones.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<Wallet className="size-8" />}
              title="Sin sesiones registradas"
              description="Aquí aparecerán todos los turnos abiertos y los cortes de caja con su diferencia contable."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-ink-100 bg-paper text-xs font-bold uppercase text-ink-500">
                <tr>
                  <th className="px-4 py-3">Cajero</th>
                  <th className="px-4 py-3">Apertura / Cierre</th>
                  <th className="px-4 py-3 text-right">Fondo Inicial</th>
                  <th className="px-4 py-3 text-right">Esperado</th>
                  <th className="px-4 py-3 text-right">Declarado</th>
                  <th className="px-4 py-3 text-right">Diferencia</th>
                  <th className="px-4 py-3 text-center">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {sesiones.map((s) => {
                  const dif = s.diferencia ?? 0;
                  return (
                    <tr key={s.id} className="hover:bg-paper/60">
                      <td className="px-4 py-3">
                        <div className="font-bold text-ink-900">{s.cajero?.nombre ?? "Cajero"}</div>
                        <div className="font-mono text-xs text-ink-400">#{s.id.slice(0, 8)}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-600">
                        <div>Abierta: {new Date(s.abierta_en).toLocaleString("es-MX")}</div>
                        {s.cerrada_en && (
                          <div className="text-ink-400">
                            Cerrada: {new Date(s.cerrada_en).toLocaleString("es-MX")}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatMXN(s.fondo_inicial)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink-600">
                        {s.monto_esperado !== null ? formatMXN(s.monto_esperado) : "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-ink-900">
                        {s.monto_declarado !== null ? formatMXN(s.monto_declarado) : "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold tabular-nums">
                        {s.diferencia !== null ? (
                          <span className={cn(dif === 0 ? "text-emerald-600" : dif > 0 ? "text-brand-600" : "text-red-600")}>
                            {dif > 0 ? `+${formatMXN(dif)}` : formatMXN(dif)}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold",
                            s.estado === "abierta"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-ink-100 text-ink-600",
                          )}
                        >
                          {s.estado === "abierta" ? (
                            <>
                              <Clock className="size-3" /> En turno
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="size-3" /> Cerrada
                            </>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Abrir Caja */}
      <Modal open={openModal} onClose={() => setOpenModal(false)} title="Abrir turno de caja">
        <div className="-m-4">
          <OpenRegister userId={userId} onOpened={handleOpened} />
        </div>
      </Modal>

      {/* Modal Registrar Movimiento de Efectivo */}
      {sesionActiva && (
        <CashMovementModal
          open={movModalOpen}
          sesionId={sesionActiva.id}
          onClose={() => setMovModalOpen(false)}
          onCreated={(mov) => {
            setMovimientos((prev) => [mov, ...prev]);
            setMovModalOpen(false);
          }}
        />
      )}

      {/* Modal Cerrar Caja (reutiliza el RPC cerrar_caja) */}
      {sesionActiva && (
        <CloseRegisterModal
          open={closeModalOpen}
          sesionId={sesionActiva.id}
          onClose={() => setCloseModalOpen(false)}
          onClosed={() => {
            setCloseModalOpen(false);
            window.location.reload();
          }}
        />
      )}
    </div>
  );
}

function CashMovementModal({
  open,
  sesionId,
  onClose,
  onCreated,
}: {
  open: boolean;
  sesionId: string;
  onClose: () => void;
  onCreated: (m: MovimientoCajaItem) => void;
}) {
  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<MovimientoCajaValues>({
    resolver: zodResolver(movimientoCajaSchema),
    defaultValues: { tipo: "ingreso", monto: "", concepto: "" },
  });

  const tipo = watch("tipo");

  async function onSubmit(v: MovimientoCajaValues) {
    const { data, error } = await createClient()
      .from("movimientos_caja")
      .insert({
        sesion_id: sesionId,
        tipo: v.tipo,
        monto: Number(v.monto),
        concepto: v.concepto.trim(),
      })
      .select("*")
      .single();

    if (error || !data) {
      return toast.error(friendlyError(error, "No se pudo registrar el movimiento."));
    }
    toast.success(v.tipo === "ingreso" ? "Ingreso registrado en caja." : "Retiro registrado en caja.");
    reset();
    onCreated({
      id: Number(data.id),
      sesion_id: data.sesion_id,
      tipo: data.tipo,
      monto: Number(data.monto),
      concepto: data.concepto,
      creado_en: data.creado_en,
    });
  }

  return (
    <Modal open={open} onClose={onClose} title="Movimiento de efectivo en caja" dismissible={!isSubmitting}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <label
            className={cn(
              "flex cursor-pointer items-center justify-center rounded-xl p-3 text-sm font-bold ring-1 transition",
              tipo === "ingreso"
                ? "bg-emerald-50 text-emerald-700 ring-2 ring-emerald-600"
                : "bg-white text-ink-700 ring-ink-100",
            )}
          >
            <input type="radio" value="ingreso" className="sr-only" {...register("tipo")} />
            + Ingreso (Morralla)
          </label>
          <label
            className={cn(
              "flex cursor-pointer items-center justify-center rounded-xl p-3 text-sm font-bold ring-1 transition",
              tipo === "retiro"
                ? "bg-red-50 text-red-700 ring-2 ring-red-600"
                : "bg-white text-ink-700 ring-ink-100",
            )}
          >
            <input type="radio" value="retiro" className="sr-only" {...register("tipo")} />
            − Retiro / Gasto
          </label>
        </div>

        <Field
          label="Monto en efectivo (MXN)"
          inputMode="decimal"
          placeholder="200.00"
          error={errors.monto?.message}
          {...register("monto")}
        />
        <Field
          label="Concepto o justificación"
          placeholder="Cambio en monedas / Pago de garrafón de agua…"
          error={errors.concepto?.message}
          {...register("concepto")}
        />

        <div className="flex gap-3 pt-2">
          <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" className="flex-1" loading={isSubmitting}>
            Guardar movimiento
          </Button>
        </div>
      </form>
    </Modal>
  );
}
