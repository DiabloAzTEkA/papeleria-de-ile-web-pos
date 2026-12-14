import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AdminSidebar } from "@/components/admin/sidebar";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/acceso?next=/admin/pos");

  // RLS solo expone tu propia fila de usuarios_staff (o todas si eres admin).
  const { data: staff } = await supabase.from("usuarios_staff").select("nombre, rol, activo").eq("id", user.id).maybeSingle();
  if (!staff || !staff.activo) redirect("/tienda");

  return (
    <div className="min-h-dvh lg:flex">
      <AdminSidebar nombre={staff.nombre} rol={staff.rol} />
      <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
    </div>
  );
}
