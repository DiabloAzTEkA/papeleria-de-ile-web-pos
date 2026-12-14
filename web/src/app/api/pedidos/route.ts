import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { crearPedidoSchema } from "@/lib/validation/schemas";
import { errorKey, friendlyError, httpStatusFor } from "@/lib/errors";

// Límite en memoria: máximo 5 pedidos por usuario cada 10 minutos
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQ = 5;
const MAX_PENDING_ORDERS = 5;
const rateBuckets = new Map<string, number[]>();

function isRateLimited(userId: string): boolean {
  const now = Date.now();
  const recent = (rateBuckets.get(userId) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQ) {
    rateBuckets.set(userId, recent);
    return true;
  }
  recent.push(now);
  rateBuckets.set(userId, recent);
  return false;
}

// POST /api/pedidos — valida con Zod, aplica rate limiting y ejecuta crear_pedido
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ error: "Formato de solicitud inválido." }, { status: 415 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Inicia sesión para continuar." }, { status: 401 });

  if (isRateLimited(user.id)) {
    return NextResponse.json(
      { error: "Has realizado demasiados pedidos seguidos. Espera unos minutos antes de intentar de nuevo." },
      { status: 429 },
    );
  }

  // Protección persistente en BD: máximo de pedidos simultáneos pendientes por cliente
  const { count: pendingCount } = await supabase
    .from("pedidos")
    .select("id", { count: "exact", head: true })
    .eq("cliente_id", user.id)
    .eq("estado", "nuevo");

  if ((pendingCount ?? 0) >= MAX_PENDING_ORDERS) {
    return NextResponse.json(
      { error: "Tienes varios pedidos pendientes por atender. Espera a que sean procesados antes de crear uno nuevo." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = crearPedidoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos.", issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) },
      { status: 422 },
    );
  }
  const p = parsed.data;

  // El comprobante debe estar en la carpeta del propio usuario
  if (p.comprobante_path && !p.comprobante_path.startsWith(`${user.id}/`)) {
    return NextResponse.json({ error: "Comprobante inválido." }, { status: 422 });
  }

  const { data, error } = await supabase.rpc("crear_pedido", {
    p_canal: "web",
    p_tipo_entrega: p.tipo_entrega,
    p_items: p.items,
    p_metodo_pago: p.metodo_pago,
    p_envio: p.tipo_entrega === "envio_local" ? p.envio : null,
    p_comprobante_url: p.metodo_pago === "transferencia" ? p.comprobante_path : null,
    p_notas: p.notas ?? null,
  });

  if (error) {
    const status = httpStatusFor(error);
    if (status === 500) console.error("[crear_pedido]", error.code, error.message);
    return NextResponse.json({ error: friendlyError(error, "No pudimos registrar tu pedido."), code: errorKey(error) }, { status });
  }

  const result = data as { id: string; folio: number; total: number };
  return NextResponse.json({ id: result.id, folio: result.folio, total: result.total }, { status: 201 });
}
