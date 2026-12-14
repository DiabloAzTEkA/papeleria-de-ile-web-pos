import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/ui/empty-state";
import { InventoryManager } from "@/components/inventario/inventory-manager";
import type { CategoriaAdmin, MovimientoKardex, ProductoAdmin, ProveedorAdmin } from "@/lib/types";

export const metadata: Metadata = { title: "Inventario y Almacén" };

export default async function InventarioPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: staff } = await supabase.from("usuarios_staff").select("rol").eq("id", user.id).single();
  if (!staff || !["admin", "almacen"].includes(staff.rol)) {
    return (
      <EmptyState
        icon={<ShieldAlert className="size-8" />}
        title="Sin acceso a Inventario"
        description="Solo los roles de Administrador y Almacén pueden gestionar el catálogo maestro y ajustar el Kardex."
      />
    );
  }

  const [{ data: prodData }, { data: catData }, { data: provData }, { data: kardexData }] = await Promise.all([
    supabase.from("productos").select("*").order("nombre", { ascending: true }).limit(1000),
    supabase.from("categorias").select("*").order("nombre", { ascending: true }),
    supabase.from("proveedores").select("*").order("nombre", { ascending: true }),
    supabase
      .from("movimientos_inventario")
      .select("id, producto_id, tipo, cantidad, stock_resultante, motivo, creado_en, producto:productos(nombre, sku)")
      .order("creado_en", { ascending: false })
      .limit(120),
  ]);

  const productos: ProductoAdmin[] = (prodData ?? []).map((p) => ({
    ...(p as ProductoAdmin),
    precio_costo: Number(p.precio_costo),
    precio_venta: Number(p.precio_venta),
  }));

  const kardex: MovimientoKardex[] = (kardexData ?? []).map((m) => {
    const rawProd = (m as unknown as { producto: unknown }).producto;
    const prod = Array.isArray(rawProd) ? rawProd[0] : rawProd;
    return {
      id: Number(m.id),
      producto_id: m.producto_id,
      tipo: m.tipo,
      cantidad: Number(m.cantidad),
      stock_resultante: Number(m.stock_resultante),
      motivo: m.motivo,
      creado_en: m.creado_en,
      producto: (prod as { nombre: string; sku: string } | null) ?? null,
    };
  });

  return (
    <InventoryManager
      initialProductos={productos}
      initialCategorias={(catData ?? []) as CategoriaAdmin[]}
      initialProveedores={(provData ?? []) as ProveedorAdmin[]}
      initialKardex={kardex}
    />
  );
}
