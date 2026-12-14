// Traduce errores de PostgREST/PL-pgSQL a mensajes seguros para el usuario
const PREFIXED = /^([A-Z][A-Z_]{3,}):\s*(.+)$/s;

export function friendlyError(err: unknown, fallback = "Ocurrió un error inesperado. Intenta de nuevo."): string {
  if (!err || typeof err !== "object") return fallback;
  const e = err as { message?: string; code?: string };
  const m = e.message?.match(PREFIXED);
  if (m?.[2]) return m[2].trim();
  if (e.code === "42501") return "No tienes permiso para realizar esta acción.";
  if (e.code === "23505") return "Ese registro ya existe.";
  if (e.code === "23514") return "Algún dato no cumple las reglas del sistema. Revísalo e intenta de nuevo.";
  if (e.code === "PGRST301" || e.code === "28000") return "Tu sesión expiró. Inicia sesión de nuevo.";
  return fallback;
}

// Código de error de negocio (STOCK_INSUFICIENTE, CP_FUERA_DE_COBERTURA…), si lo hay
export function errorKey(err: unknown): string | null {
  const msg = (err as { message?: string } | null)?.message;
  return msg?.match(PREFIXED)?.[1] ?? null;
}

// Mapea el código de negocio a un HTTP status para la API
export function httpStatusFor(err: unknown): number {
  switch (errorKey(err)) {
    case "STOCK_INSUFICIENTE":
    case "PRODUCTO_INACTIVO":
      return 409;
    case "NO_AUTENTICADO":
      return 401;
    case "SIN_PERMISO":
    case "SIN_PERFIL_CLIENTE":
      return 403;
    case "CP_FUERA_DE_COBERTURA":
    case "PEDIDO_MINIMO":
    case "ENVIO_INCOMPLETO":
    case "COMPROBANTE_REQUERIDO":
    case "ITEMS_INVALIDOS":
    case "ENTREGA_INVALIDA":
    case "PAGO_INVALIDO":
      return 422;
    default:
      return 500;
  }
}
