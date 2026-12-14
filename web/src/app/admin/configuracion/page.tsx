import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfiguracionManager } from "@/components/configuracion/configuracion-manager";
import type { StaffAdmin, ZonaEnvioAdmin } from "@/lib/types";

export const metadata: Metadata = { title: "Zonas y Ajustes" };

export default async function ConfiguracionPage() {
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
        description="Solo un Administrador puede modificar las zonas postales de Arandas y los roles del personal."
      />
    );
  }

  const [{ data: zonasData }, { data: staffData }] = await Promise.all([
    supabase.from("zonas_envio_cp").select("*").order("codigo_postal", { ascending: true }),
    supabase.from("usuarios_staff").select("*").order("creado_en", { ascending: true }),
  ]);

  const zonas: ZonaEnvioAdmin[] = (zonasData ?? []).map((z) => ({
    codigo_postal: z.codigo_postal,
    municipio: z.municipio,
    estado: z.estado,
    costo_envio: Number(z.costo_envio),
    pedido_minimo: Number(z.pedido_minimo),
    activo: z.activo,
  }));

  return <ConfiguracionManager initialZonas={zonas} initialStaff={(staffData ?? []) as StaffAdmin[]} />;
}
