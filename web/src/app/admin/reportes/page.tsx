import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/ui/empty-state";
import { ReportesDashboard, type PedidoReporte } from "@/components/reportes/reportes-dashboard";

export const metadata: Metadata = { title: "Reportes e Inteligencia" };

export default async function ReportesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: staff } = await supabase.from("usuarios_staff").select("rol").eq("id", user.id).single();
  if (!staff || staff.rol !== "admin") {
    return (
      <EmptyState
        icon={<ShieldAlert className="size-8" />}
        title="Acceso exclusivo para Administración"
        description="Los reportes financieros y de rentabilidad están restringidos al rol de Administrador."
      />
    );
  }

  const { data } = await supabase
    .from("pedidos")
    .select(
      "id, folio, canal, tipo_entrega, estado, subtotal, costo_envio, total, creado_en, pagos(metodo), detalles:detalles_pedido(producto_id, nombre_snapshot, cantidad, subtotal)",
    )
    .order("creado_en", { ascending: false })
    .limit(500);

  const pedidos: PedidoReporte[] = (data ?? []).map((row) => {
    const rawPagos = (row as unknown as { pagos: unknown }).pagos;
    const pagosArr = Array.isArray(rawPagos) ? rawPagos : rawPagos ? [rawPagos] : [];
    const metodo = (pagosArr[0] as { metodo?: "efectivo" | "tarjeta" | "transferencia" } | undefined)?.metodo ?? "efectivo";

    const rawDetalles = (row as unknown as { detalles: unknown }).detalles;
    const detallesArr = (Array.isArray(rawDetalles) ? rawDetalles : []) as {
      producto_id: string;
      nombre_snapshot: string;
      cantidad: number;
      subtotal: number;
    }[];

    return {
      id: row.id,
      folio: Number(row.folio),
      canal: row.canal,
      tipo_entrega: row.tipo_entrega,
      estado: row.estado,
      subtotal: Number(row.subtotal),
      costo_envio: Number(row.costo_envio),
      total: Number(row.total),
      creado_en: row.creado_en,
      metodo_pago: metodo,
      detalles: detallesArr.map((d) => ({
        producto_id: d.producto_id,
        nombre_snapshot: d.nombre_snapshot,
        cantidad: Number(d.cantidad),
        subtotal: Number(d.subtotal),
      })),
    };
  });

  return <ReportesDashboard pedidos={pedidos} />;
}
