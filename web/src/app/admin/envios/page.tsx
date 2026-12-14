import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/ui/empty-state";
import { EnviosManager } from "@/components/envios/envios-manager";
import type { EnvioLocalItem, EstadoPedido } from "@/lib/types";

export const metadata: Metadata = { title: "Envíos Locales · Arandas" };

export default async function EnviosPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: staff } = await supabase.from("usuarios_staff").select("rol").eq("id", user.id).single();
  if (!staff) {
    return (
      <EmptyState
        icon={<ShieldAlert className="size-8" />}
        title="Sin acceso a Envíos Locales"
        description="Tu usuario no pertenece al personal activo."
      />
    );
  }

  const [{ data: envData }, { data: staffData }] = await Promise.all([
    supabase
      .from("envios_locales")
      .select(
        "*, repartidor:usuarios_staff(id, nombre), pedido:pedidos(id, folio, estado, total, creado_en, notas, pagos(metodo, estado))",
      )
      .order("entregado_en", { ascending: true, nullsFirst: true })
      .limit(200),
    supabase.from("usuarios_staff").select("id, nombre, rol").eq("activo", true),
  ]);

  const envios: EnvioLocalItem[] = (envData ?? []).map((row) => {
    const rawPed = (row as unknown as { pedido: unknown }).pedido;
    const pedObj = (Array.isArray(rawPed) ? rawPed[0] : rawPed) as {
      id: string;
      folio: number;
      estado: EstadoPedido;
      total: number;
      creado_en: string;
      notas: string | null;
      pagos: unknown;
    } | null;

    const rawRep = (row as unknown as { repartidor: unknown }).repartidor;
    const repObj = (Array.isArray(rawRep) ? rawRep[0] : rawRep) as { id: string; nombre: string } | null;

    return {
      id: row.id,
      pedido_id: row.pedido_id,
      destinatario: row.destinatario,
      telefono: row.telefono,
      calle: row.calle,
      num_exterior: row.num_exterior,
      num_interior: row.num_interior,
      colonia: row.colonia,
      codigo_postal: row.codigo_postal,
      municipio: row.municipio,
      referencias: row.referencias,
      repartidor_id: row.repartidor_id,
      entregado_en: row.entregado_en,
      repartidor: repObj ?? null,
      pedido: pedObj
        ? {
            id: pedObj.id,
            folio: Number(pedObj.folio),
            estado: pedObj.estado,
            total: Number(pedObj.total),
            creado_en: pedObj.creado_en,
            notas: pedObj.notas,
            pagos: (Array.isArray(pedObj.pagos) ? pedObj.pagos : []) as {
              metodo: "efectivo" | "tarjeta" | "transferencia";
              estado: "pendiente" | "confirmado" | "rechazado";
            }[],
          }
        : null,
    };
  });

  const repartidores = (staffData ?? []).map((s) => ({ id: s.id, nombre: s.nombre }));

  return <EnviosManager initialEnvios={envios} repartidores={repartidores} />;
}
