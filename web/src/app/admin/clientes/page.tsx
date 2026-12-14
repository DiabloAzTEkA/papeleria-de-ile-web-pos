import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/ui/empty-state";
import { ClientesManager } from "@/components/clientes/clientes-manager";
import type { ClienteAdmin } from "@/lib/types";

export const metadata: Metadata = { title: "Clientes" };

export default async function ClientesPage() {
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
        title="Sin acceso a Clientes"
        description="Tu usuario no pertenece al personal activo."
      />
    );
  }

  const [{ data: cliData }, { data: dirData }, { data: pedData }] = await Promise.all([
    supabase.from("clientes").select("*").order("creado_en", { ascending: false }).limit(500),
    supabase.from("direcciones_cliente").select("*"),
    supabase.from("pedidos").select("cliente_id, total, estado").not("cliente_id", "is", null),
  ]);

  const dirByCliente = new Map<string, ClienteAdmin["direcciones"]>();
  for (const d of dirData ?? []) {
    const list = dirByCliente.get(d.cliente_id) ?? [];
    list.push({
      id: d.id,
      alias: d.alias,
      calle: d.calle,
      num_exterior: d.num_exterior,
      num_interior: d.num_interior,
      colonia: d.colonia,
      codigo_postal: d.codigo_postal,
      referencias: d.referencias,
      es_principal: d.es_principal,
    });
    dirByCliente.set(d.cliente_id, list);
  }

  const statsByCliente = new Map<string, { count: number; total: number }>();
  for (const p of pedData ?? []) {
    if (!p.cliente_id || p.estado === "cancelado") continue;
    const prev = statsByCliente.get(p.cliente_id) ?? { count: 0, total: 0 };
    statsByCliente.set(p.cliente_id, {
      count: prev.count + 1,
      total: prev.total + Number(p.total),
    });
  }

  const clientes: ClienteAdmin[] = (cliData ?? []).map((c) => {
    const st = statsByCliente.get(c.id) ?? { count: 0, total: 0 };
    return {
      id: c.id,
      nombre: c.nombre,
      email: String(c.email),
      telefono: c.telefono,
      acepta_promos: Boolean(c.acepta_promos),
      creado_en: c.creado_en,
      direcciones: dirByCliente.get(c.id) ?? [],
      pedidos_count: st.count,
      total_gastado: st.total,
    };
  });

  return <ClientesManager initialClientes={clientes} canEdit={["admin", "cajero"].includes(staff.rol)} />;
}
