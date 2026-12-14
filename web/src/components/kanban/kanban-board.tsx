"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, pointerWithin, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { AnimatePresence, motion } from "framer-motion";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { ArrowRight, Banknote, BadgeCheck, Camera, Clock, FileImage, GripVertical, Landmark, MapPin, Navigation, Package, ShieldCheck, Store, Truck, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  CorroborarEntregaModal,
  DeliveryMapModal,
  DeliveryPhotoModal,
  extractDeliveryPhotoPath,
  formatDeliveryNotes,
  type CorroboracionData,
  type DeliveryAddressInfo,
} from "@/components/envios/delivery-map-modal";
import { createClient } from "@/lib/supabase/client";
import { beep } from "@/lib/beep";
import { friendlyError } from "@/lib/errors";
import { cn, formatMXN, timeAgo } from "@/lib/utils";
import { PEDIDO_KANBAN_SELECT, normalizePedido, type EstadoPedido, type PedidoKanban } from "@/lib/types";

type ColumnId = Exclude<EstadoPedido, "cancelado">;

const COLUMNS: { id: ColumnId; title: string; hint: string; accent: string; dot: string }[] = [
  { id: "nuevo", title: "Nuevos", hint: "Por preparar", accent: "bg-brand-50", dot: "bg-brand-500" },
  { id: "empacado", title: "Empacados", hint: "Listos", accent: "bg-sun-400/15", dot: "bg-sun-500" },
  { id: "en_camino", title: "En camino", hint: "Envíos locales", accent: "bg-sky-50", dot: "bg-sky-500" },
  { id: "entregado", title: "Entregados", hint: "Últimos 7 días", accent: "bg-emerald-50", dot: "bg-emerald-500" },
];
const LABEL: Record<EstadoPedido, string> = { nuevo: "Nuevo", empacado: "Empacado", en_camino: "En camino", entregado: "Entregado", cancelado: "Cancelado" };

// Siguiente paso natural del flujo (para el botón “Avanzar”, accesible sin arrastrar)
function nextState(p: PedidoKanban): ColumnId | null {
  if (p.estado === "nuevo") return "empacado";
  if (p.estado === "empacado") return p.tipo_entrega === "envio_local" ? "en_camino" : "entregado";
  if (p.estado === "en_camino") return "entregado";
  return null;
}

// Espejo en cliente de la máquina de estados de la BD (la BD sigue siendo la autoridad)
function validateMove(p: PedidoKanban, to: EstadoPedido): string | null {
  const allowed: Record<EstadoPedido, EstadoPedido[]> = {
    nuevo: ["empacado", "cancelado"],
    empacado: ["nuevo", "en_camino", "entregado", "cancelado"],
    en_camino: ["entregado", "cancelado"],
    entregado: [],
    cancelado: [],
  };
  if (!allowed[p.estado].includes(to)) return `No se puede pasar de “${LABEL[p.estado]}” a “${LABEL[to]}”.`;
  if (to === "en_camino" && p.tipo_entrega !== "envio_local") return "Solo los envíos locales pueden ir “En camino”.";
  if (to === "empacado" && p.pagos.some((x) => x.metodo === "transferencia" && x.estado !== "confirmado")) return "Confirma la transferencia antes de empacar el pedido.";
  return null;
}

interface Props {
  userId: string;
  initialPedidos: PedidoKanban[];
}

export function KanbanBoard({ userId, initialPedidos }: Props) {
  const supabase = createClient();
  const [pedidos, setPedidos] = useState(initialPedidos);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mapTarget, setMapTarget] = useState<DeliveryAddressInfo | null>(null);
  const [verifyPedido, setVerifyPedido] = useState<PedidoKanban | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [photoViewer, setPhotoViewer] = useState<{ url: string; folio: number } | null>(null);
  const [fallbackReceipt, setFallbackReceipt] = useState<{ path: string; pedido: PedidoKanban } | null>(null);
  const [, tick] = useState(0);

  // Distancia mínima de 6 px: evita arrastres accidentales al hacer clic en los botones de la tarjeta.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  useEffect(() => {
    const i = setInterval(() => tick((n) => n + 1), 60_000); // refresca “hace x min”
    return () => clearInterval(i);
  }, []);

  // Realtime: nuevos pedidos y cambios de otros usuarios
  useEffect(() => {
    const channel = supabase
      .channel("kanban-pedidos")
      .on("postgres_changes", { event: "*", schema: "public", table: "pedidos" }, async (payload: RealtimePostgresChangesPayload<{ id: string }>) => {
        const id = ((payload.new as { id?: string })?.id ?? (payload.old as { id?: string })?.id) as string | undefined;
        if (!id) return;
        if (payload.eventType === "DELETE") return setPedidos((p) => p.filter((x) => x.id !== id));

        const { data } = await supabase.from("pedidos").select(PEDIDO_KANBAN_SELECT).eq("id", id).maybeSingle();
        if (!data) return;
        const row = normalizePedido(data);
        if (row.canal === ("pos" as string) || row.estado === "cancelado") return setPedidos((p) => p.filter((x) => x.id !== id));

        setPedidos((prev) => (prev.some((x) => x.id === id) ? prev.map((x) => (x.id === id ? row : x)) : [row, ...prev]));
        if (payload.eventType === "INSERT") {
          beep("done");
          toast.info(`🛒 Nuevo pedido #${row.folio} · ${formatMXN(row.total)}`, { duration: 8000 });
        }
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase]);

  // Acciones
  const refetchOne = useCallback(
    async (id: string) => {
      const { data } = await supabase.from("pedidos").select(PEDIDO_KANBAN_SELECT).eq("id", id).maybeSingle();
      if (data) setPedidos((prev) => prev.map((x) => (x.id === id ? normalizePedido(data) : x)));
    },
    [supabase],
  );

  const move = useCallback(
    async (id: string, to: EstadoPedido, corroboracion?: CorroboracionData) => {
      const p = pedidos.find((x) => x.id === id);
      if (!p || p.estado === to) return;

      // Si es envío local y pasa a entregado sin corroboración previa, abrimos el modal del repartidor
      if (to === "entregado" && p.tipo_entrega === "envio_local" && p.envio && !corroboracion) {
        setVerifyPedido(p);
        return;
      }

      const pagoPendiente = p.pagos.find((x) => x.metodo === "transferencia" && x.estado !== "confirmado");
      if (to === "empacado" && pagoPendiente) {
        const { error: errPago } = await supabase
          .from("pagos")
          .update({ estado: "confirmado", confirmado_por: userId, confirmado_en: new Date().toISOString() })
          .eq("id", pagoPendiente.id);
        if (!errPago) {
          p.pagos = p.pagos.map((g) => (g.id === pagoPendiente.id ? { ...g, estado: "confirmado" as const } : g));
        }
      }

      const problem = validateMove(p, to);
      if (problem) {
        beep("error");
        return toast.error(problem);
      }

      let uploadedPhotoPath: string | null = null;
      if (corroboracion?.fotoFile) {
        const ext = corroboracion.fotoFile.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        const path = `${userId}/entrega-${p.folio}-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage.from("comprobantes").upload(path, corroboracion.fotoFile, {
          contentType: corroboracion.fotoFile.type || "image/jpeg",
          upsert: false,
        });
        if (!upErr) uploadedPhotoPath = path;
      }

      const sello = corroboracion
        ? `[Entrega corroborada: recibió ${corroboracion.recibidoPor} (${corroboracion.parentesco})${
            corroboracion.observaciones ? ` · ${corroboracion.observaciones}` : ""
          }${uploadedPhotoPath ? ` · Evidencia: ${uploadedPhotoPath}` : ""}]`
        : null;

      const nuevasNotas = sello ? [p.notas, sello].filter(Boolean).join(" | ").slice(0, 500) : p.notas;

      const prevEstado = p.estado;
      setPedidos((prev) =>
        to === "cancelado"
          ? prev.filter((x) => x.id !== id)
          : prev.map((x) =>
              x.id === id
                ? { ...x, estado: to, notas: nuevasNotas, pagos: p.pagos }
                : x,
            ),
      );

      const { data, error } = await supabase
        .from("pedidos")
        .update({ estado: to, ...(sello ? { notas: nuevasNotas } : {}) })
        .eq("id", id)
        .eq("estado", prevEstado)
        .select("id")
        .maybeSingle();

      if (error || !data) {
        beep("error");
        toast.error(error ? friendlyError(error, "No se pudo mover el pedido.") : "Otra persona ya modificó este pedido. Actualizamos el tablero.");
        setPedidos((prev) => (prev.some((x) => x.id === id) ? prev.map((x) => (x.id === id ? { ...x, estado: prevEstado } : x)) : [{ ...p }, ...prev]));
        void refetchOne(id);
        return;
      }
      toast.success(
        to === "cancelado"
          ? `Pedido #${p.folio} cancelado. El stock fue devuelto.`
          : corroboracion
            ? `Entrega del pedido #${p.folio} corroborada.`
            : `Pedido #${p.folio} → ${LABEL[to]}`,
      );
    },
    [pedidos, supabase, refetchOne, userId],
  );

  const confirmPago = useCallback(
    async (p: PedidoKanban, pagoId: string) => {
      const { error } = await supabase
        .from("pagos")
        .update({ estado: "confirmado", confirmado_por: userId, confirmado_en: new Date().toISOString() })
        .eq("id", pagoId);
      if (error) return toast.error(friendlyError(error, "No se pudo confirmar el pago."));
      setPedidos((prev) => prev.map((x) => (x.id === p.id ? { ...x, pagos: x.pagos.map((g) => (g.id === pagoId ? { ...g, estado: "confirmado" as const } : g)) } : x)));
      toast.success(`Pago del pedido #${p.folio} confirmado.`);
    },
    [supabase, userId],
  );

  const verComprobante = useCallback(
    async (path: string, p?: PedidoKanban) => {
      const { data, error } = await supabase.storage.from("comprobantes").createSignedUrl(path, 120);
      if (!error && data?.signedUrl) {
        window.open(data.signedUrl, "_blank", "noopener,noreferrer");
        return;
      }
      if (p) {
        setFallbackReceipt({ path, pedido: p });
      } else {
        toast.error("No se pudo abrir el comprobante.");
      }
    },
    [supabase],
  );

  // Drag & drop
  const byColumn = useMemo(() => {
    const map: Record<ColumnId, PedidoKanban[]> = { nuevo: [], empacado: [], en_camino: [], entregado: [] };
    for (const p of pedidos) if (p.estado !== "cancelado") map[p.estado].push(p);
    return map;
  }, [pedidos]);

  const active = activeId ? pedidos.find((p) => p.id === activeId) : undefined;

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
  }
  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    if (e.over) void move(String(e.active.id), e.over.id as ColumnId);
  }

  const openMapForPedido = useCallback((p: PedidoKanban) => {
    if (!p.envio) return;
    setMapTarget({
      folio: p.folio,
      destinatario: p.envio.destinatario || p.cliente?.nombre || "Cliente",
      telefono: p.envio.telefono || p.cliente?.telefono || "",
      calle: p.envio.calle,
      num_exterior: p.envio.num_exterior,
      num_interior: p.envio.num_interior,
      colonia: p.envio.colonia,
      codigo_postal: p.envio.codigo_postal,
      referencias: p.envio.referencias,
      total: p.total,
    });
  }, []);

  const openPhotoForPedido = useCallback(
    async (folio: number, photoPath: string) => {
      const { data, error } = await supabase.storage.from("comprobantes").createSignedUrl(photoPath, 300);
      if (error || !data?.signedUrl) return toast.error("No se pudo cargar la foto de entrega.");
      setPhotoViewer({ url: data.signedUrl, folio });
    },
    [supabase],
  );

  return (
    <div className="space-y-5 pb-20 lg:pb-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Pedidos y Despacho</h1>
          <p className="text-sm text-ink-500">Arrastra las tarjetas, consulta el mapa de entrega en Arandas o corrobora entregas en vivo.</p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:hidden" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
          </span>
          En vivo
        </span>
      </header>

      <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col) => (
            <Column key={col.id} col={col} pedidos={byColumn[col.id]} onMove={move} onConfirmPago={confirmPago} onVerComprobante={verComprobante} onVerMapa={openMapForPedido} onVerFotoEntrega={openPhotoForPedido} />
          ))}
        </div>
        <DragOverlay dropAnimation={{ duration: 180 }}>{active ? <OrderCard pedido={active} overlay /> : null}</DragOverlay>
      </DndContext>

      <DeliveryMapModal info={mapTarget} onClose={() => setMapTarget(null)} />

      <DeliveryPhotoModal
        url={photoViewer?.url ?? null}
        folio={photoViewer?.folio ?? null}
        onClose={() => setPhotoViewer(null)}
      />

      {fallbackReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Comprobante SPEI pedido #${fallbackReceipt.pedido.folio}`}
          className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFallbackReceipt(null);
          }}
        >
          <div className="w-full max-w-md rounded-3xl bg-[#0f2c69] p-6 text-white shadow-2xl ring-1 ring-white/15">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-300">
              Comprobante SPEI · Papelería de Ile
            </p>
            <h3 className="mt-1 text-xl font-extrabold">Pedido #{fallbackReceipt.pedido.folio}</h3>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between border-b border-white/15 pb-2">
                <dt className="text-blue-200">Cliente</dt>
                <dd className="font-bold">{fallbackReceipt.pedido.cliente?.nombre ?? "Cliente"}</dd>
              </div>
              <div className="flex justify-between border-b border-white/15 pb-2">
                <dt className="text-blue-200">Monto transferido</dt>
                <dd className="font-bold">{formatMXN(fallbackReceipt.pedido.total)}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-white/15 pb-2">
                <dt className="text-blue-200">Referencia</dt>
                <dd className="truncate font-mono text-xs">{fallbackReceipt.path}</dd>
              </div>
              <div className="flex justify-between pb-1">
                <dt className="text-blue-200">Estado</dt>
                <dd className="font-bold text-emerald-300">Comprobante recibido</dd>
              </div>
            </dl>
            <Button
              type="button"
              variant="secondary"
              className="mt-5 w-full"
              onClick={() => setFallbackReceipt(null)}
            >
              Cerrar
            </Button>
          </div>
        </div>
      )}

      <CorroborarEntregaModal
        info={
          verifyPedido && verifyPedido.envio
            ? {
                folio: verifyPedido.folio,
                destinatario: verifyPedido.envio.destinatario || verifyPedido.cliente?.nombre || "Cliente",
                telefono: verifyPedido.envio.telefono || verifyPedido.cliente?.telefono || "",
                calle: verifyPedido.envio.calle,
                num_exterior: verifyPedido.envio.num_exterior,
                num_interior: verifyPedido.envio.num_interior,
                colonia: verifyPedido.envio.colonia,
                codigo_postal: verifyPedido.envio.codigo_postal,
                referencias: verifyPedido.envio.referencias,
                total: verifyPedido.total,
              }
            : null
        }
        cobraAlEntregar={
          !!verifyPedido?.pagos[0] &&
          verifyPedido.pagos[0].metodo === "efectivo" &&
          verifyPedido.pagos[0].estado === "pendiente"
        }
        loading={verifying}
        onClose={() => setVerifyPedido(null)}
        onConfirm={async (data) => {
          if (!verifyPedido) return;
          setVerifying(true);
          await move(verifyPedido.id, "entregado", data);
          setVerifying(false);
          setVerifyPedido(null);
        }}
      />
    </div>
  );
}

// Columna
interface CardActions {
  onMove: (id: string, to: EstadoPedido) => void;
  onConfirmPago: (p: PedidoKanban, pagoId: string) => void;
  onVerComprobante: (path: string, p?: PedidoKanban) => void;
  onVerMapa: (p: PedidoKanban) => void;
  onVerFotoEntrega: (folio: number, photoPath: string) => void;
}

function Column({ col, pedidos, ...actions }: { col: (typeof COLUMNS)[number]; pedidos: PedidoKanban[] } & CardActions) {
  const { setNodeRef, isOver } = useDroppable({ id: col.id });
  const sum = pedidos.reduce((t, p) => t + p.total, 0);
  return (
    <section aria-label={`Columna ${col.title}`} className={cn("flex max-h-[calc(100dvh-11rem)] flex-col rounded-3xl p-3 ring-2 transition", col.accent, isOver ? "ring-brand-500" : "ring-transparent")}>
      <header className="mb-3 flex items-center justify-between px-2 pt-1">
        <div className="flex items-center gap-2">
          <span className={cn("size-2.5 rounded-full", col.dot)} aria-hidden />
          <h2 className="font-extrabold">{col.title}</h2>
          <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold tabular-nums shadow-sm">{pedidos.length}</span>
        </div>
        <span className="text-xs font-semibold text-ink-500">{formatMXN(sum)}</span>
      </header>
      <div ref={setNodeRef} className="scroll-thin flex min-h-24 flex-1 flex-col gap-3 overflow-y-auto px-0.5 pb-1">
        <AnimatePresence initial={false}>
          {pedidos.map((p) => (
            <DraggableCard key={p.id} pedido={p} {...actions} />
          ))}
        </AnimatePresence>
        {pedidos.length === 0 && (
          <div className="grid flex-1 place-items-center rounded-2xl border-2 border-dashed border-ink-100/80 p-6 text-center text-xs font-semibold text-ink-300">
            <div>
              <Package className="mx-auto mb-1 size-6" aria-hidden />
              {col.hint}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function DraggableCard({ pedido, ...actions }: { pedido: PedidoKanban } & CardActions) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({ id: pedido.id, disabled: pedido.estado === "entregado" });
  return (
    <motion.div
      ref={setNodeRef}
      initial={{ opacity: 0, scale: 0.97, y: 6 }}
      animate={{ opacity: isDragging ? 0.35 : 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
    >
      <OrderCard pedido={pedido} handleProps={{ ref: setActivatorNodeRef, ...listeners, ...attributes }} {...actions} />
    </motion.div>
  );
}

// Tarjeta
function OrderCard({
  pedido: p,
  overlay,
  handleProps,
  onMove,
  onConfirmPago,
  onVerComprobante,
  onVerMapa,
  onVerFotoEntrega,
}: { pedido: PedidoKanban; overlay?: boolean; handleProps?: Record<string, unknown> } & Partial<CardActions>) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const next = nextState(p);
  const pago = p.pagos[0];
  const pendiente = pago && pago.estado !== "confirmado";
  const items = p.detalles.slice(0, 3);

  return (
    <article className={cn("rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-ink-100", overlay && "rotate-2 shadow-2xl ring-2 ring-brand-500")}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {p.estado !== "entregado" && (
            <button {...handleProps} aria-label={`Arrastrar pedido ${p.folio}`} className="-ml-1 grid size-7 cursor-grab touch-none place-items-center rounded-md text-ink-300 hover:bg-ink-100 active:cursor-grabbing">
              <GripVertical className="size-4" />
            </button>
          )}
          <h3 className="text-base font-extrabold">#{p.folio}</h3>
          <span className="rounded-md bg-ink-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-ink-500">{p.canal === "web" ? "Web" : "App"}</span>
        </div>
        <span className="inline-flex items-center gap-1 text-xs text-ink-500" suppressHydrationWarning>
          <Clock className="size-3" aria-hidden /> {timeAgo(p.creado_en)}
        </span>
      </div>

      <p className="mt-2 text-sm font-semibold">{p.cliente?.nombre ?? "Cliente"}</p>
      {p.cliente?.telefono && <p className="text-xs text-ink-500">{p.cliente.telefono}</p>}

      <ul className="mt-2 space-y-0.5 text-xs text-ink-700">
        {items.map((d, i) => (
          <li key={i} className="truncate">
            <span className="font-bold text-brand-700">{d.cantidad}×</span> {d.nombre_snapshot}
          </li>
        ))}
        {p.detalles.length > items.length && <li className="text-ink-500">+{p.detalles.length - items.length} más…</li>}
      </ul>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
        {p.tipo_entrega === "envio_local" ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-1 text-sky-700">
            <Truck className="size-3" /> Envío
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-1 text-violet-700">
            <Store className="size-3" /> Recoge
          </span>
        )}
        {pago && (
          <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-1", pendiente ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700")}>
            {pago.metodo === "transferencia" ? <Landmark className="size-3" /> : <Banknote className="size-3" />}
            {pendiente ? (pago.metodo === "transferencia" ? "Por validar" : "Paga al recibir") : "Pagado"}
          </span>
        )}
      </div>

      {p.envio && (
        <div className="mt-2 rounded-xl bg-paper p-2.5 text-xs text-ink-700 ring-1 ring-ink-100/80">
          <p className="flex items-start gap-1.5 font-medium">
            <MapPin className="mt-0.5 size-3.5 shrink-0 text-brand-600" aria-hidden />
            <span>
              {p.envio.calle} #{p.envio.num_exterior}, Col. {p.envio.colonia}, CP {p.envio.codigo_postal}
            </span>
          </p>
          {!overlay && onVerMapa && (
            <button
              type="button"
              onClick={() => onVerMapa(p)}
              className="mt-2 inline-flex h-7 w-full items-center justify-center gap-1.5 rounded-lg bg-brand-50 px-2.5 text-[11px] font-bold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-100"
            >
              <Navigation className="size-3" /> Ver mapa y ruta de entrega
            </button>
          )}
        </div>
      )}
      {p.notas && (() => {
        const photoPath = extractDeliveryPhotoPath(p.notas);
        const cleanNote = formatDeliveryNotes(p.notas);
        return (
          <div className="mt-2 space-y-1.5 rounded-xl bg-amber-50 px-2.5 py-2 text-xs font-medium text-amber-950 ring-1 ring-amber-200 dark:bg-emerald-950/60 dark:text-emerald-100 dark:ring-emerald-800/70">
            <p className="leading-relaxed">📝 {cleanNote}</p>
            {!overlay && photoPath && onVerFotoEntrega && (
              <button
                type="button"
                onClick={() => onVerFotoEntrega(p.folio, photoPath)}
                className="inline-flex h-7 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-bold text-white hover:bg-emerald-700"
              >
                <Camera className="size-3" /> Ver foto de entrega
              </button>
            )}
          </div>
        );
      })()}

      <p className="mt-3 text-right text-lg font-extrabold tabular-nums">{formatMXN(p.total)}</p>

      {!overlay && onMove && onConfirmPago && onVerComprobante && (
        <div className="mt-2 flex flex-wrap gap-1.5 border-t border-ink-100 pt-2.5">
          {pago?.metodo === "transferencia" && pago.comprobante_url && (
            <Button size="sm" variant="secondary" onClick={() => onVerComprobante(pago.comprobante_url!, p)}>
              <FileImage className="size-4" /> Comprobante
            </Button>
          )}
          {pago?.metodo === "transferencia" && pago.estado === "pendiente" && (
            <Button size="sm" variant="sun" onClick={() => onConfirmPago(p, pago.id)}>
              <BadgeCheck className="size-4" /> Confirmar pago
            </Button>
          )}
          {next && (
            <Button size="sm" className="ml-auto" onClick={() => onMove(p.id, next)}>
              {next === "entregado" && p.tipo_entrega === "envio_local" ? (
                <>
                  <ShieldCheck className="size-4" /> Corroborar entrega
                </>
              ) : (
                <>
                  {LABEL[next]} <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          )}
          {p.estado !== "entregado" &&
            (confirmCancel ? (
              <>
                <Button size="sm" variant="danger" onClick={() => onMove(p.id, "cancelado")}>
                  Sí, cancelar
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmCancel(false)}>
                  No
                </Button>
              </>
            ) : (
              <Button size="sm" variant="ghost" aria-label={`Cancelar pedido ${p.folio}`} className="text-red-600 hover:bg-red-50" onClick={() => setConfirmCancel(true)}>
                <XCircle className="size-4" />
              </Button>
            ))}
        </div>
      )}
    </article>
  );
}
