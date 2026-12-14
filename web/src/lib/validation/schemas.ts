import { z } from "zod";


// CP verificado de Arandas (respaldo local)
export const CP_ARANDAS_DEFAULT: readonly string[] = ["47180"];

export const MAX_COMPROBANTE_BYTES = 5 * 1024 * 1024;
// Mapa mime → extensión
export const COMPROBANTE_MIME = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
} as const;

// Primitivas
const SAFE_TEXT = /^[^<>{}\\\u0000-\u001f\u007f]*$/; // sin HTML ni caracteres de control

const text = (label: string, min: number, max: number) =>
  z
    .string({ error: `${label} es obligatorio` })
    .trim()
    .min(min, min <= 1 ? `${label} es obligatorio` : `${label} debe tener al menos ${min} caracteres`)
    .max(max, `${label} no puede exceder ${max} caracteres`)
    .regex(SAFE_TEXT, `${label} contiene caracteres no permitidos`);

export const nombreSchema = z
  .string({ error: "El nombre es obligatorio" })
  .trim()
  .min(2, "El nombre debe tener al menos 2 caracteres")
  .max(120, "El nombre es demasiado largo")
  // Unicode: acepta acentos, ñ y alfabetos no latinos (no solo [A-Za-z]).
  .regex(/^\p{L}[\p{L}\p{M}\s'’.-]*$/u, "Usa solo letras y espacios");

export const telefonoSchema = z
  .string({ error: "El teléfono es obligatorio" })
  .trim()
  .regex(/^\d{10}$/, "Escribe 10 dígitos, sin espacios ni guiones");

export const emailSchema = z
  .string({ error: "El correo es obligatorio" })
  .trim()
  .toLowerCase()
  .max(254, "Correo demasiado largo")
  .pipe(z.email("Correo electrónico inválido"));

export const passwordSchema = z
  .string({ error: "La contraseña es obligatoria" })
  .min(8, "Mínimo 8 caracteres")
  .max(72, "Máximo 72 caracteres")
  .regex(/[A-Za-z]/, "Incluye al menos una letra")
  .regex(/\d/, "Incluye al menos un número");

export const uuidSchema = z.uuid("Identificador inválido");

export const barcodeSchema = z
  .string()
  .trim()
  .regex(/^[0-9A-Za-z-]{4,32}$/, "Código de barras inválido");

// Monto escrito por una persona: "1250", "99.5", "99.50"
export const moneySchema = z
  .string({ error: "Ingresa un monto" })
  .trim()
  .regex(/^\d{1,7}(\.\d{1,2})?$/, "Monto inválido (máx. 2 decimales)");

// Autenticación
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Ingresa tu contraseña").max(72),
});
export type LoginInput = z.input<typeof loginSchema>;

export const registroSchema = z.object({
  nombre: nombreSchema,
  email: emailSchema,
  telefono: telefonoSchema,
  password: passwordSchema,
  acepta: z.literal(true, { error: "Debes aceptar el aviso de privacidad" }),
});
export type RegistroInput = z.input<typeof registroSchema>;

// Carrito / Pedido
export const itemCarritoSchema = z.strictObject({
  producto_id: uuidSchema,
  cantidad: z.number().int("Cantidad inválida").min(1, "Mínimo 1").max(999, "Máximo 999"),
});

export const TIPOS_ENTREGA = ["recoger_tienda", "envio_local"] as const;
export const METODOS_PAGO_WEB = ["transferencia", "efectivo"] as const;

// Código postal
export const makeCpSchema = (allowed?: readonly string[]) => {
  const base = z
    .string({ error: "El código postal es obligatorio" })
    .trim()
    .regex(/^\d{5}$/, "El código postal tiene 5 dígitos");
  if (!allowed) return base;
  return base.refine((cp) => allowed.includes(cp), {
    error: "Por ahora solo repartimos en Arandas, Jalisco. Elige “Recoger en tienda” o usa un CP de Arandas.",
  });
};

const envioShape = {
  destinatario: nombreSchema,
  telefono: telefonoSchema,
  calle: text("La calle", 2, 120),
  num_exterior: text("El número exterior", 1, 15),
  num_interior: text("El número interior", 0, 15).optional(),
  colonia: text("La colonia", 2, 80),
  codigo_postal: makeCpSchema(),
  referencias: text("Las referencias", 0, 250).optional(),
};
export const makeEnvioSchema = (allowedCps?: readonly string[]) =>
  z.strictObject({ ...envioShape, codigo_postal: makeCpSchema(allowedCps) });
export type EnvioInput = z.input<ReturnType<typeof makeEnvioSchema>>;

// Formulario de checkout (cliente)
export const makeCheckoutFormSchema = (allowedCps?: readonly string[]) => {
  const envio = makeEnvioSchema(allowedCps);
  return z
    .object({
      tipo_entrega: z.enum(TIPOS_ENTREGA, { error: "Elige cómo recibirás tu pedido" }),
      metodo_pago: z.enum(METODOS_PAGO_WEB, { error: "Elige un método de pago" }),
      destinatario: z.string(),
      telefono: z.string(),
      calle: z.string(),
      num_exterior: z.string(),
      num_interior: z.string(),
      colonia: z.string(),
      codigo_postal: z.string(),
      referencias: z.string(),
      notas: text("Las notas", 0, 500),
      comprobante: z.custom<File | null>().nullable(),
    })
    .superRefine((v, ctx) => {
      if (v.tipo_entrega === "envio_local") {
        const r = envio.safeParse({
          destinatario: v.destinatario,
          telefono: v.telefono,
          calle: v.calle,
          num_exterior: v.num_exterior,
          num_interior: v.num_interior || undefined,
          colonia: v.colonia,
          codigo_postal: v.codigo_postal,
          referencias: v.referencias || undefined,
        });
        if (!r.success) {
          for (const issue of r.error.issues) {
            ctx.addIssue({ code: "custom", message: issue.message, path: [String(issue.path[0] ?? "calle")] });
          }
        }
      }
      if (v.metodo_pago === "transferencia" && v.comprobante) {
        const f = v.comprobante;
        if (!(f.type in COMPROBANTE_MIME)) {
          ctx.addIssue({ code: "custom", path: ["comprobante"], message: "Formato no permitido (JPG, PNG, WebP o PDF)" });
        } else if (f.size > MAX_COMPROBANTE_BYTES) {
          ctx.addIssue({ code: "custom", path: ["comprobante"], message: "El archivo supera 5 MB" });
        } else if (f.size === 0) {
          ctx.addIssue({ code: "custom", path: ["comprobante"], message: "El archivo está vacío" });
        }
      }
    });
};
export type CheckoutFormValues = z.input<ReturnType<typeof makeCheckoutFormSchema>>;

// Payload del API /api/pedidos (servidor)
export const crearPedidoSchema = z
  .strictObject({
    items: z.array(itemCarritoSchema).min(1, "El carrito está vacío").max(100, "Máximo 100 renglones"),
    tipo_entrega: z.enum(TIPOS_ENTREGA),
    metodo_pago: z.enum(METODOS_PAGO_WEB),
    envio: makeEnvioSchema(undefined).nullish(),
    // <uid>/<uuid>.<ext> — se verifica además que el uid sea el del usuario autenticado
    comprobante_path: z
      .string()
      .regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/)
      .nullish(),
    notas: z.string().trim().max(500).regex(SAFE_TEXT).nullish(),
  })
  .superRefine((v, ctx) => {
    if (v.tipo_entrega === "envio_local" && !v.envio) {
      ctx.addIssue({ code: "custom", path: ["envio"], message: "Faltan los datos de envío" });
    }
    if (v.metodo_pago === "transferencia" && !v.comprobante_path) {
      ctx.addIssue({ code: "custom", path: ["comprobante_path"], message: "Falta el comprobante" });
    }
  });
export type CrearPedidoPayload = z.infer<typeof crearPedidoSchema>;

// POS
export const aperturaCajaSchema = z.object({
  fondo_inicial: moneySchema.refine((v) => Number(v) <= 50000, "El fondo máximo es $50,000"),
});
export const cierreCajaSchema = z.object({ monto_declarado: moneySchema });

export const makeCobroSchema = (total: number) =>
  z
    .object({
      metodo_pago: z.enum(["efectivo", "tarjeta"], { error: "Elige un método de pago" }),
      monto_recibido: z.string().trim(),
    })
    .superRefine((v, ctx) => {
      if (v.metodo_pago !== "efectivo") return;
      const parsed = moneySchema.safeParse(v.monto_recibido);
      if (!parsed.success) {
        ctx.addIssue({ code: "custom", path: ["monto_recibido"], message: "Ingresa el monto recibido" });
      } else if (Number(parsed.data) + 1e-9 < total) {
        ctx.addIssue({ code: "custom", path: ["monto_recibido"], message: "El monto recibido es menor al total" });
      }
    });
export type CobroValues = z.input<ReturnType<typeof makeCobroSchema>>;

// Inventario (Producto, Categoría, Proveedor, Ajuste de Stock)
export const skuSchema = z
  .string({ error: "El SKU es obligatorio" })
  .trim()
  .toUpperCase()
  .min(2, "Mínimo 2 caracteres")
  .max(40, "Máximo 40 caracteres")
  .regex(/^[A-Z0-9_-]+$/, "Usa solo letras, números, guion o guion bajo");

export const slugSchema = z
  .string({ error: "El slug es obligatorio" })
  .trim()
  .toLowerCase()
  .min(2, "Mínimo 2 caracteres")
  .max(60, "Máximo 60 caracteres")
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Usa formato kebab-case (ej. papel-y-cartulina)");

export const productoFormSchema = z.object({
  sku: skuSchema,
  codigo_barras: barcodeSchema,
  nombre: text("El nombre del producto", 2, 160),
  descripcion: text("La descripción", 0, 1000).optional(),
  categoria_id: z.string().trim().optional(),
  proveedor_id: z.string().trim().optional(),
  precio_costo: moneySchema,
  precio_venta: moneySchema.refine((v) => Number(v) > 0, "El precio de venta debe ser mayor a $0"),
  stock_inicial: z.string().trim().regex(/^\d{1,6}$/, "Ingresa un entero mayor o igual a 0").optional(),
  stock_minimo: z.string().trim().regex(/^\d{1,6}$/, "Ingresa un entero mayor o igual a 0"),
  activo: z.boolean(),
  visible_en_tienda: z.boolean(),
});
export type ProductoFormValues = z.input<typeof productoFormSchema>;

export const ajusteStockSchema = z.object({
  tipo: z.enum(["compra", "ajuste"], { error: "Selecciona el tipo de movimiento" }),
  operacion: z.enum(["entrada", "salida"], { error: "Selecciona entrada o salida" }),
  cantidad: z
    .string({ error: "Ingresa la cantidad" })
    .trim()
    .regex(/^[1-9]\d{0,4}$/, "Ingresa una cantidad entera mayor a 0"),
  motivo: text("El motivo del ajuste", 3, 250),
});
export type AjusteStockValues = z.input<typeof ajusteStockSchema>;

export const categoriaFormSchema = z.object({
  nombre: text("El nombre de la categoría", 2, 60),
  slug: slugSchema,
  activo: z.boolean(),
});
export type CategoriaFormValues = z.input<typeof categoriaFormSchema>;

export const proveedorFormSchema = z.object({
  nombre: text("El nombre del proveedor", 2, 120),
  telefono: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{10}$/.test(v), "Teléfono de 10 dígitos o déjalo vacío"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => v === "" || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Correo electrónico inválido"),
  activo: z.boolean(),
});
export type ProveedorFormValues = z.input<typeof proveedorFormSchema>;

// Movimientos de Caja (Ingresos / Retiros)
export const movimientoCajaSchema = z.object({
  tipo: z.enum(["ingreso", "retiro"], { error: "Elige ingreso o retiro" }),
  monto: moneySchema.refine((v) => Number(v) > 0, "El monto debe ser mayor a $0"),
  concepto: text("El concepto", 3, 200),
});
export type MovimientoCajaValues = z.input<typeof movimientoCajaSchema>;

// Clientes (Edición por Staff)
export const clienteStaffSchema = z.object({
  nombre: nombreSchema,
  telefono: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{10}$/.test(v), "Escribe 10 dígitos sin espacios"),
  acepta_promos: z.boolean(),
});
export type ClienteStaffValues = z.input<typeof clienteStaffSchema>;

// Zonas de Envío (Arandas CP) y Personal Staff
export const zonaEnvioFormSchema = z.object({
  codigo_postal: z
    .string({ error: "El código postal es obligatorio" })
    .trim()
    .regex(/^\d{5}$/, "El código postal debe tener 5 dígitos"),
  costo_envio: moneySchema,
  pedido_minimo: moneySchema,
  activo: z.boolean(),
});
export type ZonaEnvioFormValues = z.input<typeof zonaEnvioFormSchema>;

export const staffRolSchema = z.object({
  nombre: nombreSchema,
  rol: z.enum(["admin", "cajero", "almacen", "repartidor"], { error: "Selecciona un rol válido" }),
  activo: z.boolean(),
});
export type StaffRolValues = z.input<typeof staffRolSchema>;

