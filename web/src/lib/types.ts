// Tipos de las filas/vistas que consume la app (espejo del esquema SQL)

export type EstadoPedido = "nuevo" | "empacado" | "en_camino" | "entregado" | "cancelado";
export type TipoEntrega = "mostrador" | "recoger_tienda" | "envio_local";

export interface ProductoCatalogo {
  id: string;
  codigo_barras: string;
  nombre: string;
  descripcion: string | null;
  precio_venta: number;
  stock_actual: number;
  imagen_url: string | null;
  categoria_id: string | null;
  categoria: string | null;
  categoria_slug: string | null;
}

export interface ProductoPos {
  id: string;
  codigo_barras: string;
  nombre: string;
  precio_venta: number;
  stock_actual: number;
}

export interface Categoria {
  id: string;
  nombre: string;
  slug: string;
}

export interface ZonaEnvio {
  codigo_postal: string;
  costo_envio: number;
  pedido_minimo: number;
}

export interface SesionCaja {
  id: string;
  fondo_inicial: number;
  abierta_en: string;
}

export interface PedidoKanban {
  id: string;
  folio: number;
  canal: "web" | "movil";
  tipo_entrega: TipoEntrega;
  estado: EstadoPedido;
  total: number;
  notas: string | null;
  creado_en: string;
  cliente: { nombre: string; telefono: string | null } | null;
  detalles: { nombre_snapshot: string; cantidad: number }[];
  pagos: { id: string; metodo: "efectivo" | "tarjeta" | "transferencia"; estado: "pendiente" | "confirmado" | "rechazado"; comprobante_url: string | null }[];
  envio: {
    destinatario?: string;
    telefono?: string;
    colonia: string;
    calle: string;
    num_exterior: string;
    num_interior?: string | null;
    codigo_postal: string;
    referencias?: string | null;
  } | null;
}

// Select de PostgREST reutilizado por la carga inicial y por Realtime
export const PEDIDO_KANBAN_SELECT =
  "id, folio, canal, tipo_entrega, estado, total, notas, creado_en," +
  "cliente:clientes(nombre, telefono)," +
  "detalles:detalles_pedido(nombre_snapshot, cantidad)," +
  "pagos(id, metodo, estado, comprobante_url)," +
  "envio:envios_locales(destinatario, telefono, colonia, calle, num_exterior, num_interior, codigo_postal, referencias)";

// PostgREST puede devolver relaciones 1-1 como objeto o arreglo; normalizamos
export function normalizePedido(row: unknown): PedidoKanban {
  const r = row as Record<string, unknown>;
  const one = <T,>(v: unknown): T | null => (Array.isArray(v) ? ((v[0] as T) ?? null) : ((v as T) ?? null));
  return {
    ...(r as unknown as PedidoKanban),
    total: Number(r.total),
    cliente: one(r.cliente),
    envio: one(r.envio),
    detalles: (r.detalles as PedidoKanban["detalles"]) ?? [],
    pagos: (r.pagos as PedidoKanban["pagos"]) ?? [],
  };
}

export type RolStaff = "admin" | "cajero" | "almacen" | "repartidor";

export interface ProductoAdmin {
  id: string;
  sku: string;
  codigo_barras: string;
  nombre: string;
  descripcion: string | null;
  categoria_id: string | null;
  proveedor_id: string | null;
  precio_costo: number;
  precio_venta: number;
  stock_actual: number;
  stock_minimo: number;
  imagen_url: string | null;
  activo: boolean;
  visible_en_tienda: boolean;
  actualizado_en: string;
}

export interface ProveedorAdmin {
  id: string;
  nombre: string;
  telefono: string | null;
  email: string | null;
  activo: boolean;
}

export interface CategoriaAdmin {
  id: string;
  nombre: string;
  slug: string;
  activo: boolean;
}

export interface MovimientoKardex {
  id: number;
  producto_id: string;
  tipo: "venta" | "cancelacion" | "compra" | "ajuste";
  cantidad: number;
  stock_resultante: number;
  motivo: string | null;
  creado_en: string;
  producto?: { nombre: string; sku: string } | null;
}

export interface SesionCajaDetalle {
  id: string;
  cajero_id: string;
  fondo_inicial: number;
  monto_esperado: number | null;
  monto_declarado: number | null;
  diferencia: number | null;
  estado: "abierta" | "cerrada";
  abierta_en: string;
  cerrada_en: string | null;
  cajero?: { nombre: string } | null;
}

export interface MovimientoCajaItem {
  id: number;
  sesion_id: string;
  tipo: "ingreso" | "retiro";
  monto: number;
  concepto: string;
  creado_en: string;
}

export interface EnvioLocalItem {
  id: string;
  pedido_id: string;
  destinatario: string;
  telefono: string;
  calle: string;
  num_exterior: string;
  num_interior: string | null;
  colonia: string;
  codigo_postal: string;
  municipio: string;
  referencias: string | null;
  repartidor_id: string | null;
  entregado_en: string | null;
  pedido: {
    id: string;
    folio: number;
    estado: EstadoPedido;
    total: number;
    creado_en: string;
    notas: string | null;
    pagos: { metodo: "efectivo" | "tarjeta" | "transferencia"; estado: "pendiente" | "confirmado" | "rechazado" }[];
  } | null;
  repartidor?: { id: string; nombre: string } | null;
}

export interface ClienteAdmin {
  id: string;
  nombre: string;
  email: string;
  telefono: string | null;
  acepta_promos: boolean;
  creado_en: string;
  direcciones: {
    id: string;
    alias: string;
    calle: string;
    num_exterior: string;
    num_interior: string | null;
    colonia: string;
    codigo_postal: string;
    referencias: string | null;
    es_principal: boolean;
  }[];
  pedidos_count: number;
  total_gastado: number;
}

export interface StaffAdmin {
  id: string;
  nombre: string;
  rol: RolStaff;
  activo: boolean;
  creado_en: string;
}

export interface ZonaEnvioAdmin {
  codigo_postal: string;
  municipio: string;
  estado: string;
  costo_envio: number;
  pedido_minimo: number;
  activo: boolean;
}

