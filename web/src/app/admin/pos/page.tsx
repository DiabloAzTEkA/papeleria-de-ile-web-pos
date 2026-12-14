import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { PosTerminal } from "@/components/pos/pos-terminal";
import { EmptyState } from "@/components/ui/empty-state";
import { ShieldAlert } from "lucide-react";
import type { ProductoPos } from "@/lib/types";

export const metadata: Metadata = { title: "Punto de venta" };

const PAGE = 1000; // límite por defecto de PostgREST en Supabase

export default async function PosPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null; // el layout ya redirige

  const { data: staff } = await supabase.from("usuarios_staff").select("nombre, rol").eq("id", user.id).single();
  if (!staff || !["admin", "cajero"].includes(staff.rol)) {
    return <EmptyState icon={<ShieldAlert className="size-8" />} title="Sin acceso al punto de venta" description="Tu rol no permite vender en mostrador. Pide a un administrador que lo ajuste." />;
  }

  const { data: sesion } = await supabase
    .from("sesiones_caja")
    .select("id, fondo_inicial, abierta_en")
    .eq("cajero_id", user.id)
    .eq("estado", "abierta")
    .maybeSingle();

  // Todo el catálogo activo se carga en memoria: el escaneo responde al instante, sin red.
  const productos: ProductoPos[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("productos")
      .select("id, codigo_barras, nombre, precio_venta, stock_actual")
      .eq("activo", true)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error("No se pudo cargar el catálogo del POS");
    productos.push(...data.map((p) => ({ ...p, precio_venta: Number(p.precio_venta) })));
    if (data.length < PAGE) break;
  }

  return (
    <PosTerminal
      userId={user.id}
      userName={staff.nombre}
      initialSesion={sesion ? { id: sesion.id, fondo_inicial: Number(sesion.fondo_inicial), abierta_en: sesion.abierta_en } : null}
      initialProductos={productos}
    />
  );
}
