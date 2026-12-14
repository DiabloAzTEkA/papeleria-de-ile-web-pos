import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CheckoutForm } from "@/components/tienda/checkout-form";
import { EmptyState } from "@/components/ui/empty-state";
import { UserX } from "lucide-react";
import { CP_ARANDAS_DEFAULT } from "@/lib/validation/schemas";
import type { ZonaEnvio } from "@/lib/types";

export const metadata: Metadata = { title: "Finalizar compra" };

export default async function CheckoutPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/acceso?next=/tienda/checkout");

  const [{ data: cliente }, { data: zonasDb }] = await Promise.all([
    supabase.from("clientes").select("nombre, telefono").eq("id", user.id).maybeSingle(),
    supabase.from("zonas_envio_cp").select("codigo_postal, costo_envio, pedido_minimo").eq("activo", true),
  ]);

  if (!cliente) {
    return (
      <EmptyState
        icon={<UserX className="size-8" />}
        title="Necesitas una cuenta de cliente"
        description="Esta sesión pertenece a personal de la tienda. Para comprar, crea una cuenta de cliente con otro correo."
        action={<Link href="/tienda" className="text-sm font-bold text-brand-700 underline">Volver al catálogo</Link>}
      />
    );
  }

  const zonas: ZonaEnvio[] = (zonasDb ?? []).map((z) => ({
    codigo_postal: String(z.codigo_postal).trim(),
    costo_envio: Number(z.costo_envio),
    pedido_minimo: Number(z.pedido_minimo),
  }));
  // Si la consulta falla, se degrada al CP verificado de Arandas (la BD sigue siendo la autoridad).
  const efectivas = zonas.length ? zonas : CP_ARANDAS_DEFAULT.map((cp) => ({ codigo_postal: cp, costo_envio: 30, pedido_minimo: 0 }));

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold tracking-tight">Finalizar compra</h1>
      <CheckoutForm userId={user.id} perfil={{ nombre: cliente.nombre, telefono: cliente.telefono }} zonas={efectivas} />
    </div>
  );
}
