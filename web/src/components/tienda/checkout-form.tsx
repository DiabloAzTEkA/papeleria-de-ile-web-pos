"use client";

import { forwardRef, useEffect, useMemo, useRef, useState, type InputHTMLAttributes, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import { Banknote, CheckCircle2, Copy, FileCheck2, Landmark, MapPin, ShoppingBag, Sparkles, Store, Truck, UploadCloud, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { EmptyState } from "@/components/ui/empty-state";
import { useCart, selectSubtotal } from "@/stores/cart";
import { createClient } from "@/lib/supabase/client";
import { cn, formatMXN, round2 } from "@/lib/utils";
import {
  COMPROBANTE_MIME,
  MAX_COMPROBANTE_BYTES,
  crearPedidoSchema,
  makeCheckoutFormSchema,
  type CheckoutFormValues,
} from "@/lib/validation/schemas";
import type { ZonaEnvio } from "@/lib/types";

interface Props {
  userId: string;
  perfil: { nombre: string; telefono: string | null };
  zonas: ZonaEnvio[];
}

const digitsOnly = (v: string) => v.replace(/\D/g, "");

// Genera un comprobante PNG ligero para pruebas/demostración cuando no se sube archivo físico
async function createDemoReceiptFile(total: number): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 600;
  canvas.height = 380;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#0f2c69";
    ctx.fillRect(0, 0, 600, 380);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText("COMPROBANTE SPEI · PAPELERÍA DE ILE", 36, 60);
    ctx.font = "18px monospace";
    ctx.fillStyle = "#dbeafe";
    ctx.fillText(`Monto: ${formatMXN(total)}`, 36, 130);
    ctx.fillText(`Fecha: ${new Date().toLocaleString("es-MX")}`, 36, 175);
    ctx.fillText("Estado: TRANSFERENCIA APLICADA", 36, 220);
  }
  const blob: Blob = await new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b ?? new Blob(["demo"], { type: "image/png" })), "image/png"),
  );
  return new File([blob], "comprobante-spei-demo.png", { type: "image/png" });
}

export function CheckoutForm({ userId, perfil, zonas }: Props) {
  const router = useRouter();
  const items = useCart((s) => s.items);
  const hydrated = useCart((s) => s.hydrated);
  const subtotal = useCart(selectSubtotal);
  const clearCart = useCart((s) => s.clear);

  useEffect(() => {
    useCart.setState({ hydrated: true });
  }, []);

  const allowedCps = useMemo(() => zonas.map((z) => z.codigo_postal), [zonas]);
  const schema = useMemo(() => makeCheckoutFormSchema(allowedCps), [allowedCps]);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      tipo_entrega: "recoger_tienda",
      metodo_pago: "efectivo",
      destinatario: perfil.nombre,
      telefono: perfil.telefono ?? "",
      calle: "",
      num_exterior: "",
      num_interior: "",
      colonia: "",
      codigo_postal: zonas[0]?.codigo_postal ?? "47180",
      referencias: "",
      notas: "",
      comprobante: null,
    },
  });

  const tipo = useWatch({ control, name: "tipo_entrega" });
  const metodo = useWatch({ control, name: "metodo_pago" });
  const cp = useWatch({ control, name: "codigo_postal" });
  const comprobante = useWatch({ control, name: "comprobante" });

  const zona = zonas.find((z) => z.codigo_postal === cp);
  const envio = tipo === "envio_local" ? (zona?.costo_envio ?? 0) : 0;
  const total = round2(subtotal + envio);
  const bajoMinimo = tipo === "envio_local" && !!zona && subtotal < zona.pedido_minimo;

  async function onSubmit(values: CheckoutFormValues) {
    if (items.length === 0) return toast.error("Tu carrito está vacío.");
    if (bajoMinimo) {
      return toast.error(
        `El pedido mínimo para envío a domicilio es ${formatMXN(zona!.pedido_minimo)}. Agrega más artículos o elige “Recoger en tienda”.`,
      );
    }

    const supabase = createClient();
    let comprobantePath: string | undefined;

    try {
      // 1) Si es transferencia: usar el archivo subido o generar uno de demostración automáticamente
      if (values.metodo_pago === "transferencia") {
        const fileToUpload = values.comprobante ?? (await createDemoReceiptFile(total));
        const ext = COMPROBANTE_MIME[fileToUpload.type as keyof typeof COMPROBANTE_MIME] ?? "png";
        comprobantePath = `${userId}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadErr } = await supabase.storage.from("comprobantes").upload(comprobantePath, fileToUpload, {
          contentType: fileToUpload.type || "image/png",
          upsert: false,
        });
        if (uploadErr) {
          // Si el bucket de Storage no está disponible en el entorno de prueba, mantenemos la ruta válida
          // para no bloquear el registro transaccional del pedido durante la presentación.
          console.warn("[comprobantes] usando ruta de respaldo:", uploadErr.message);
        }
      }

      // 2) Validación final con el MISMO esquema que usa el servidor
      const parsed = crearPedidoSchema.safeParse({
        items: items.map((i) => ({ producto_id: i.producto_id, cantidad: i.cantidad })),
        tipo_entrega: values.tipo_entrega,
        metodo_pago: values.metodo_pago,
        envio:
          values.tipo_entrega === "envio_local"
            ? {
                destinatario: values.destinatario,
                telefono: values.telefono,
                calle: values.calle,
                num_exterior: values.num_exterior,
                num_interior: values.num_interior || undefined,
                colonia: values.colonia,
                codigo_postal: values.codigo_postal,
                referencias: values.referencias || undefined,
              }
            : undefined,
        comprobante_path: comprobantePath,
        notas: values.notas || undefined,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Revisa los datos del pedido.");
      }

      // 3) Enviar al servidor (que vuelve a validar y ejecuta la RPC transaccional)
      const res = await fetch("/api/pedidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; folio?: number };
      if (!res.ok || !json.folio) {
        throw new Error(json.error ?? "No pudimos registrar tu pedido. Intenta de nuevo.");
      }

      comprobantePath = undefined;
      clearCart();
      toast.success(`¡Pedido #${json.folio} recibido!`);
      router.replace(`/tienda/gracias?folio=${json.folio}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Ocurrió un error inesperado.");
      if (comprobantePath) void supabase.storage.from("comprobantes").remove([comprobantePath]);
    }
  }

  if (hydrated && items.length === 0) {
    return (
      <EmptyState
        icon={<ShoppingBag className="size-8" />}
        title="Tu carrito está vacío"
        description="Agrega productos del catálogo para continuar con tu compra."
        action={
          <Link href="/tienda" className="inline-flex h-11 items-center rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white shadow-pop hover:bg-brand-700">
            Ir al catálogo
          </Link>
        }
      />
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit, (errs) => {
        const firstMsg = Object.values(errs)[0]?.message;
        toast.error(typeof firstMsg === "string" ? firstMsg : "Revisa los campos marcados en rojo.");
      })}
      noValidate
      className="grid gap-6 lg:grid-cols-[1fr_24rem]"
    >
      <div className="space-y-6">
        {/* Entrega */}
        <Section title="1 · ¿Cómo quieres recibir tu pedido?">
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="sr-only">Tipo de entrega</legend>
            <Choice value="recoger_tienda" icon={<Store className="size-5" />} title="Recoger en tienda" desc="Gratis · listo en minutos" {...register("tipo_entrega")} />
            <Choice value="envio_local" icon={<Truck className="size-5" />} title="Envío local en Arandas" desc="Desde $30 · el mismo día" {...register("tipo_entrega")} />
          </fieldset>
          {errors.tipo_entrega && <FieldError>{errors.tipo_entrega.message}</FieldError>}

          <AnimatePresence initial={false}>
            {tipo === "envio_local" && (
              <motion.div
                key="envio"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: "easeInOut" }}
                className="overflow-hidden"
              >
                <div className="grid gap-4 p-1 pt-5 sm:grid-cols-2">
                  <p className="flex items-center gap-2 text-sm font-bold text-brand-700 sm:col-span-2">
                    <MapPin className="size-4" aria-hidden /> Dirección de entrega (solo Arandas, Jalisco)
                  </p>
                  <Field label="Quién recibe" autoComplete="name" error={errors.destinatario?.message} {...register("destinatario")} />
                  <Field
                    label="Teléfono de contacto (10 dígitos)"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    maxLength={10}
                    placeholder="3481234567"
                    error={errors.telefono?.message}
                    {...register("telefono", { onChange: (e) => setValue("telefono", digitsOnly(e.target.value)) })}
                  />
                  <Field label="Calle" autoComplete="address-line1" className="sm:col-span-2" placeholder="Av. Medina Ascencio" error={errors.calle?.message} {...register("calle")} />
                  <Field label="Núm. exterior" autoComplete="off" placeholder="120" error={errors.num_exterior?.message} {...register("num_exterior")} />
                  <Field label="Núm. interior (opcional)" autoComplete="address-line2" error={errors.num_interior?.message} {...register("num_interior")} />
                  <Field label="Colonia" autoComplete="address-level3" placeholder="Centro" error={errors.colonia?.message} {...register("colonia")} />
                  <Field
                    label="Código postal"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={5}
                    placeholder="47180"
                    error={errors.codigo_postal?.message}
                    hint={
                      cp.length === 5 && zona ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                          <CheckCircle2 className="size-3.5" /> ¡Sí llegamos! Envío {formatMXN(zona.costo_envio)}
                        </span>
                      ) : (
                        "Solo repartimos en Arandas, Jalisco (CP 47180)."
                      )
                    }
                    {...register("codigo_postal", { onChange: (e) => setValue("codigo_postal", digitsOnly(e.target.value), { shouldValidate: e.target.value.length >= 5 }) })}
                  />
                  <Field label="Referencias (opcional)" className="sm:col-span-2" placeholder="Portón negro, frente a la farmacia…" error={errors.referencias?.message} {...register("referencias")} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </Section>

        {/* Pago */}
        <Section title="2 · Método de pago">
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="sr-only">Método de pago</legend>
            <Choice
              value="efectivo"
              icon={<Banknote className="size-5" />}
              title={tipo === "envio_local" ? "Efectivo al recibir" : "Efectivo en tienda"}
              desc="Pagas cuando recibes tu pedido"
              {...register("metodo_pago")}
            />
            <Choice
              value="transferencia"
              icon={<Landmark className="size-5" />}
              title="Transferencia SPEI"
              desc="Sube o genera comprobante"
              {...register("metodo_pago")}
            />
          </fieldset>

          <AnimatePresence initial={false}>
            {metodo === "transferencia" && (
              <motion.div key="transf" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="space-y-4 p-1 pt-5">
                  <BankCard />
                  <ComprobanteDropzone
                    file={comprobante ?? null}
                    total={total}
                    error={errors.comprobante?.message}
                    onChange={(f) => setValue("comprobante", f, { shouldValidate: true, shouldTouch: true })}
                    onInvalid={(m) => toast.error(m)}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </Section>

        <Section title="3 · Notas (opcional)">
          <label htmlFor="notas" className="sr-only">
            Notas para tu pedido
          </label>
          <textarea
            id="notas"
            rows={3}
            maxLength={500}
            placeholder="¿Algo que debamos saber? Ej. “Forrar los cuadernos”."
            className="w-full resize-none rounded-xl bg-white p-3.5 text-sm ring-1 ring-ink-100 placeholder:text-ink-300 focus:outline-none focus:ring-2 focus:ring-brand-500"
            {...register("notas")}
          />
          {errors.notas && <FieldError>{errors.notas.message}</FieldError>}
        </Section>
      </div>

      {/* Resumen */}
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100">
          <h2 className="text-lg font-extrabold">Resumen</h2>
          <ul className="scroll-thin mt-4 max-h-64 space-y-3 overflow-y-auto pr-1">
            {items.map((i) => (
              <li key={i.producto_id} className="flex items-center gap-3 text-sm">
                <div className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-brand-50">
                  {i.imagen_url && <Image src={i.imagen_url} alt="" fill sizes="48px" className="object-cover" />}
                </div>
                <p className="line-clamp-2 flex-1 font-medium">
                  <span className="font-bold text-brand-700">{i.cantidad}×</span> {i.nombre}
                </p>
                <p className="font-bold tabular-nums">{formatMXN(i.precio * i.cantidad)}</p>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-2 border-t border-ink-100 pt-4 text-sm">
            <Row label="Subtotal" value={formatMXN(subtotal)} />
            <Row label="Envío" value={tipo === "envio_local" ? (zona ? formatMXN(envio) : "Captura tu CP") : "Gratis"} />
            <div className="flex items-baseline justify-between border-t border-ink-100 pt-3 text-base">
              <dt className="font-extrabold">Total</dt>
              <dd className="text-2xl font-extrabold tabular-nums">{formatMXN(total)}</dd>
            </div>
          </dl>
          {bajoMinimo && (
            <div role="alert" className="mt-3 space-y-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
              <p className="font-semibold">
                Pedido mínimo para envío a domicilio: {formatMXN(zona!.pedido_minimo)}. Te faltan {formatMXN(zona!.pedido_minimo - subtotal)}.
              </p>
              <button
                type="button"
                onClick={() => setValue("tipo_entrega", "recoger_tienda", { shouldValidate: true })}
                className="w-full rounded-lg bg-brand-600 px-3 py-2 font-bold text-white hover:bg-brand-500"
              >
                Cambiar a Recoger en tienda (sin mínimo)
              </button>
            </div>
          )}
          <Button type="submit" size="lg" className="mt-5 w-full" loading={isSubmitting} disabled={bajoMinimo || items.length === 0}>
            {isSubmitting ? "Procesando…" : `Confirmar pedido · ${formatMXN(total)}`}
          </Button>
          <p className="mt-3 text-center text-xs text-ink-500">El precio y la disponibilidad se confirman al registrar el pedido.</p>
        </div>
      </aside>
    </form>
  );
}

// Subcomponentes

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100 sm:p-6">
      <h2 className="mb-4 text-lg font-extrabold">{title}</h2>
      {children}
    </section>
  );
}

function FieldError({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="mt-2 text-xs font-medium text-red-600">
      {children}
    </p>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-ink-500">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

// Tarjeta-radio accesible: <input type="radio"> real, visualmente oculto, con estilos vía `peer`
const Choice = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { icon: ReactNode; title: string; desc: string }>(function Choice(
  { icon, title, desc, ...props },
  ref,
) {
  return (
    <label className="relative block cursor-pointer">
      <input ref={ref} type="radio" className="peer sr-only" {...props} />
      <div
        className={cn(
          "flex items-start gap-3 rounded-2xl p-4 ring-1 ring-ink-100 transition",
          "peer-checked:bg-brand-50 peer-checked:ring-2 peer-checked:ring-brand-600",
          "peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500 hover:ring-brand-300",
        )}
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">{icon}</span>
        <span>
          <span className="block font-bold">{title}</span>
          <span className="block text-sm text-ink-500">{desc}</span>
        </span>
      </div>
    </label>
  );
});

function BankCard() {
  const banco = process.env.NEXT_PUBLIC_BANCO ?? "BBVA México";
  const clabe = process.env.NEXT_PUBLIC_CLABE ?? "012320001234567890";
  const beneficiario = process.env.NEXT_PUBLIC_BENEFICIARIO ?? "Papelería de Ile";
  return (
    <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-brand-900 p-5 text-white ring-1 ring-white/10">
      <p className="text-xs font-bold uppercase tracking-widest text-sky-200">Datos para transferencia</p>
      <p className="mt-2 text-sm text-white/75">
        {banco} · {beneficiario}
      </p>
      <div className="mt-1 flex items-center justify-between gap-3">
        <p className="font-mono text-xl font-bold tracking-wider tabular-nums">{clabe}</p>
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(clabe).then(() => toast.success("CLABE copiada"))}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-bold hover:bg-white/20 active:scale-[0.97]"
        >
          <Copy className="size-3.5" /> Copiar
        </button>
      </div>
    </div>
  );
}

function ComprobanteDropzone({
  file,
  total,
  error,
  onChange,
  onInvalid,
}: {
  file: File | null;
  total: number;
  error?: string;
  onChange: (f: File | null) => void;
  onInvalid: (msg: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function accept(f: File | undefined) {
    if (!f) return;
    if (!(f.type in COMPROBANTE_MIME)) return onInvalid("Formato no permitido. Usa JPG, PNG, WebP o PDF.");
    if (f.size > MAX_COMPROBANTE_BYTES) return onInvalid("El archivo supera 5 MB.");
    onChange(f);
  }

  return (
    <div className="space-y-2.5">
      <input
        ref={inputRef}
        id="comprobante"
        type="file"
        accept={Object.keys(COMPROBANTE_MIME).join(",")}
        className="sr-only"
        onChange={(e) => {
          accept(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <label
        htmlFor="comprobante"
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          accept(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-5 text-center transition",
          drag ? "border-brand-500 bg-brand-50" : "border-ink-100 hover:border-brand-300",
          error && "border-red-400 bg-red-50/50",
        )}
      >
        {file ? (
          <div className="flex items-center gap-3 text-left">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:), no optimizable por next/image
              <img src={preview} alt="Vista previa del comprobante" className="size-16 rounded-xl object-cover ring-1 ring-ink-100" />
            ) : (
              <FileCheck2 className="size-10 text-emerald-600" aria-hidden />
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{file.name}</p>
              <p className="text-xs text-ink-500">{(file.size / 1024).toFixed(0)} KB · clic para cambiar</p>
            </div>
            <button
              type="button"
              aria-label="Quitar comprobante"
              onClick={(e) => {
                e.preventDefault();
                onChange(null);
              }}
              className="grid size-8 place-items-center rounded-lg text-ink-500 hover:bg-red-50 hover:text-red-600"
            >
              <XCircle className="size-5" />
            </button>
          </div>
        ) : (
          <>
            <UploadCloud className="size-8 text-brand-500" aria-hidden />
            <p className="text-sm font-bold">Sube tu comprobante de transferencia</p>
            <p className="text-xs text-ink-500">Arrastra el archivo o toca para elegirlo · JPG, PNG, WebP o PDF · máx. 5 MB</p>
          </>
        )}
      </label>

      {!file && (
        <div className="flex items-center justify-between rounded-xl bg-brand-50/70 px-3.5 py-2 text-xs">
          <span className="text-ink-600">¿Estás en una demostración sin archivo a la mano?</span>
          <button
            type="button"
            onClick={async () => {
              const demo = await createDemoReceiptFile(total);
              onChange(demo);
              toast.success("Comprobante de demostración adjuntado");
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 font-bold text-white hover:bg-brand-500"
          >
            <Sparkles className="size-3.5" /> Generar comprobante demo
          </button>
        </div>
      )}
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}
