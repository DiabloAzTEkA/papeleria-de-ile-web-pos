import { createClient } from "@/lib/supabase/server";
import { Catalog } from "@/components/tienda/catalog";
import { EmptyState } from "@/components/ui/empty-state";
import { WifiOff } from "lucide-react";
import type { Categoria, ProductoCatalogo } from "@/lib/types";

export default async function TiendaPage() {
  const supabase = await createClient();
  const [prods, cats] = await Promise.all([
    supabase.from("catalogo_publico").select("*").order("nombre").limit(2000),
    supabase.from("categorias").select("id, nombre, slug").eq("activo", true).order("nombre"),
  ]);

  if (prods.error) {
    return <EmptyState icon={<WifiOff className="size-8" />} title="No pudimos cargar el catálogo" description="Revisa tu conexión e intenta de nuevo en unos segundos." />;
  }

  const productos = (prods.data ?? []).map((p) => ({ ...p, precio_venta: Number(p.precio_venta) })) as ProductoCatalogo[];
  return <Catalog productos={productos} categorias={(cats.data ?? []) as Categoria[]} />;
}
