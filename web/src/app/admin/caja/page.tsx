import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/ui/empty-state";
import { CajaManager } from "@/components/caja/caja-manager";
import type { MovimientoCajaItem, SesionCajaDetalle } from "@/lib/types";

export const metadata: Metadata = { title: "Caja y Cortes" };

export default async function CajaPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: staff } = await supabase.from("usuarios_staff").select("nombre, rol").eq("id", user.id).single();
  if (!staff || !["admin", "cajero"].includes(staff.rol)) {
    return (
      <EmptyState
        icon={<ShieldAlert className="size-8" />}
        title="Sin acceso a Caja y Cortes"
        description="Solo los roles de Administrador y Cajero pueden operar sesiones de caja y consultar arqueos."
      />
    );
  }

  const [{ data: sesData }, { data: movData }] = await Promise.all([
    supabase
      .from("sesiones_caja")
      .select("*, cajero:usuarios_staff(nombre)")
      .order("abierta_en", { ascending: false })
      .limit(60),
    supabase.from("movimientos_caja").select("*").order("creado_en", { ascending: false }).limit(150),
  ]);

  const sesiones: SesionCajaDetalle[] = (sesData ?? []).map((s) => {
    const rawCajero = (s as unknown as { cajero: unknown }).cajero;
    const cajero = Array.isArray(rawCajero) ? rawCajero[0] : rawCajero;
    return {
      id: s.id,
      cajero_id: s.cajero_id,
      fondo_inicial: Number(s.fondo_inicial),
      monto_esperado: s.monto_esperado !== null ? Number(s.monto_esperado) : null,
      monto_declarado: s.monto_declarado !== null ? Number(s.monto_declarado) : null,
      diferencia: s.diferencia !== null ? Number(s.diferencia) : null,
      estado: s.estado,
      abierta_en: s.abierta_en,
      cerrada_en: s.cerrada_en,
      cajero: (cajero as { nombre: string } | null) ?? null,
    };
  });

  const movimientos: MovimientoCajaItem[] = (movData ?? []).map((m) => ({
    id: Number(m.id),
    sesion_id: m.sesion_id,
    tipo: m.tipo,
    monto: Number(m.monto),
    concepto: m.concepto,
    creado_en: m.creado_en,
  }));

  // Calcular ventas POS en efectivo y ventas en línea (efectivo y transferencia) del turno activo
  const activa = sesiones.find((s) => s.cajero_id === user.id && s.estado === "abierta");
  let ventasPosEfectivo = 0;
  let ventasOnlineEfectivo = 0;
  let ventasOnlineTransferencia = 0;
  const pagosOnlineTurno: {
    id: string;
    folio: number;
    metodo: "efectivo" | "transferencia";
    monto: number;
    fecha: string;
    canal: string;
  }[] = [];

  if (activa) {
    const [{ data: pedPos }, { data: pedOnline }] = await Promise.all([
      supabase
        .from("pedidos")
        .select("total, pagos(metodo, estado)")
        .eq("sesion_caja_id", activa.id)
        .neq("estado", "cancelado"),
      supabase
        .from("pedidos")
        .select("id, folio, canal, total, creado_en, pagos(metodo, estado, confirmado_en)")
        .neq("canal", "pos")
        .neq("estado", "cancelado")
        .order("creado_en", { ascending: false })
        .limit(200),
    ]);

    for (const p of pedPos ?? []) {
      const pagos = Array.isArray(p.pagos) ? p.pagos : p.pagos ? [p.pagos] : [];
      if (pagos.some((pg) => pg.metodo === "efectivo" && pg.estado === "confirmado")) {
        ventasPosEfectivo += Number(p.total);
      }
    }

    const aperturaMs = new Date(activa.abierta_en).getTime();
    for (const p of pedOnline ?? []) {
      const pagos = Array.isArray(p.pagos) ? p.pagos : p.pagos ? [p.pagos] : [];
      for (const pg of pagos) {
        if (pg.estado !== "confirmado") continue;
        const fechaPago = (pg as { confirmado_en?: string | null }).confirmado_en ?? p.creado_en;
        if (new Date(fechaPago).getTime() < aperturaMs) continue;

        const monto = Number(p.total);
        if (pg.metodo === "efectivo") {
          ventasOnlineEfectivo += monto;
          pagosOnlineTurno.push({
            id: p.id,
            folio: Number(p.folio),
            metodo: "efectivo",
            monto,
            fecha: fechaPago,
            canal: p.canal,
          });
        } else if (pg.metodo === "transferencia") {
          ventasOnlineTransferencia += monto;
          pagosOnlineTurno.push({
            id: p.id,
            folio: Number(p.folio),
            metodo: "transferencia",
            monto,
            fecha: fechaPago,
            canal: p.canal,
          });
        }
      }
    }
  }

  return (
    <CajaManager
      userId={user.id}
      userName={staff.nombre}
      initialSesiones={sesiones}
      initialMovimientos={movimientos}
      initialVentasEfectivoTurno={ventasPosEfectivo}
      initialVentasOnlineEfectivo={ventasOnlineEfectivo}
      initialVentasOnlineTransferencia={ventasOnlineTransferencia}
      initialPagosOnlineTurno={pagosOnlineTurno}
    />
  );
}
