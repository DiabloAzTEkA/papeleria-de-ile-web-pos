import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { KanbanBoard } from "@/components/kanban/kanban-board";
import { EmptyState } from "@/components/ui/empty-state";
import { ShieldAlert, WifiOff } from "lucide-react";
import { PEDIDO_KANBAN_SELECT, normalizePedido } from "@/lib/types";

export const metadata: Metadata = { title: "Pedidos" };

export default async function PedidosPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: staff } = await supabase.from("usuarios_staff").select("rol").eq("id", user.id).single();
  if (!staff) {
    return <EmptyState icon={<ShieldAlert className="size-8" />} title="Sin acceso" description="Tu usuario no pertenece al personal activo." />;
  }

  const desde = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("pedidos")
    .select(PEDIDO_KANBAN_SELECT)
    .neq("canal", "pos") // las ventas de mostrador no pasan por el flujo de preparación
    .neq("estado", "cancelado")
    .gte("creado_en", desde)
    .order("creado_en", { ascending: false })
    .limit(300);

  if (error) {
    return <EmptyState icon={<WifiOff className="size-8" />} title="No pudimos cargar los pedidos" description="Recarga la página en unos segundos." />;
  }

  return <KanbanBoard userId={user.id} initialPedidos={(data ?? []).map(normalizePedido)} />;
}
