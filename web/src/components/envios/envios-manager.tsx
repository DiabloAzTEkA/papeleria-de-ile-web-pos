"use client";

import { useEffect, useMemo, useState } from "react";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { motion } from "framer-motion";
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  Map,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Search,
  ShieldCheck,
  Truck,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  CorroborarEntregaModal,
  DeliveryMapModal,
  DeliveryPhotoModal,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsRouteUrl,
  extractDeliveryPhotoPath,
  formatDeliveryNotes,
  type CorroboracionData,
  type DeliveryAddressInfo,
} from "@/components/envios/delivery-map-modal";
import { createClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/errors";
import { cn, formatMXN, normalizeText, timeAgo } from "@/lib/utils";
import type { EnvioLocalItem, EstadoPedido } from "@/lib/types";

type FilterState = "pendientes" | "en_camino" | "entregados" | "todos";

function toAddressInfo(e: EnvioLocalItem): DeliveryAddressInfo {
  return {
    folio: e.pedido?.folio ?? 0,
    destinatario: e.destinatario,
    telefono: e.telefono,
    calle: e.calle,
    num_exterior: e.num_exterior,
    num_interior: e.num_interior,
    colonia: e.colonia,
    codigo_postal: e.codigo_postal,
    municipio: e.municipio,
    referencias: e.referencias,
    total: e.pedido?.total,
  };
}

export function EnviosManager({
  initialEnvios,
  repartidores,
}: {
  initialEnvios: EnvioLocalItem[];
  repartidores: { id: string; nombre: string }[];
}) {
  const [envios, setEnvios] = useState<EnvioLocalItem[]>(initialEnvios);
  const [filter, setFilter] = useState<FilterState>("todos");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [mapTarget, setMapTarget] = useState<DeliveryAddressInfo | null>(null);
  const [verifyEnvio, setVerifyEnvio] = useState<EnvioLocalItem | null>(null);
  const [openInlineMapId, setOpenInlineMapId] = useState<string | null>(null);
  const [photoViewer, setPhotoViewer] = useState<{ url: string | null; folio: number; legacyFilename?: string | null } | null>(null);
  const [loadingPhotoId, setLoadingPhotoId] = useState<string | null>(null);

  // Suscripción en tiempo real para el repartidor
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("repartidor-envios")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "pedidos" }, (payload: RealtimePostgresChangesPayload<{ id: string }>) => {
        const row = payload.new as { id: string; estado: EstadoPedido; notas?: string | null };
        setEnvios((prev) =>
          prev.map((item) =>
            item.pedido?.id === row.id
              ? {
                  ...item,
                  entregado_en: row.estado === "entregado" ? item.entregado_en ?? new Date().toISOString() : item.entregado_en,
                  pedido: { ...item.pedido, estado: row.estado, notas: row.notas ?? item.pedido.notas },
                }
              : item,
          ),
        );
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const counts = useMemo(() => {
    const valid = envios.filter((e) => e.pedido && e.pedido.estado !== "cancelado");
    return {
      pendientes: valid.filter((e) => e.pedido?.estado === "nuevo" || e.pedido?.estado === "empacado").length,
      en_camino: valid.filter((e) => e.pedido?.estado === "en_camino").length,
      entregados: valid.filter((e) => e.pedido?.estado === "entregado").length,
      todos: valid.length,
    };
  }, [envios]);

  const filtered = useMemo(() => {
    const q = normalizeText(query);
    return envios.filter((e) => {
      if (!e.pedido || e.pedido.estado === "cancelado") return false;
      const st = e.pedido.estado;
      if (filter === "pendientes" && st !== "nuevo" && st !== "empacado") return false;
      if (filter === "en_camino" && st !== "en_camino") return false;
      if (filter === "entregados" && st !== "entregado") return false;

      if (!q) return true;
      return (
        normalizeText(e.destinatario).includes(q) ||
        normalizeText(e.colonia).includes(q) ||
        normalizeText(e.calle).includes(q) ||
        String(e.pedido.folio).includes(q) ||
        e.telefono.includes(q)
      );
    });
  }, [envios, filter, query]);

  async function assignDriver(envioId: string, repartidorId: string) {
    setBusyId(envioId);
    const rep = repartidores.find((r) => r.id === repartidorId) ?? null;
    const { error } = await createClient()
      .from("envios_locales")
      .update({ repartidor_id: repartidorId || null })
      .eq("id", envioId);
    setBusyId(null);

    if (error) {
      return toast.error(friendlyError(error, "No se pudo asignar el repartidor."));
    }
    toast.success(rep ? `Asignado a ${rep.nombre}` : "Repartidor desasignado.");
    setEnvios((prev) =>
      prev.map((item) =>
        item.id === envioId ? { ...item, repartidor_id: repartidorId || null, repartidor: rep } : item,
      ),
    );
  }

  async function openDeliveryPhoto(envioId: string, folio: number, photoPath: string) {
    if (!photoPath.includes("/")) {
      setPhotoViewer({ url: null, folio, legacyFilename: photoPath });
      return;
    }
    setLoadingPhotoId(envioId);
    const { data, error } = await createClient().storage.from("comprobantes").createSignedUrl(photoPath, 300);
    setLoadingPhotoId(null);
    if (error || !data?.signedUrl) {
      return toast.error("No se pudo cargar la foto de entrega.");
    }
    setPhotoViewer({ url: data.signedUrl, folio });
  }

  async function attachDeliveryPhoto(envio: EnvioLocalItem, file: File) {
    if (!envio.pedido) return;
    setLoadingPhotoId(envio.id);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setLoadingPhotoId(null);
      return toast.error("Sesión expirada.");
    }

    const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${user.id}/entrega-${envio.pedido.folio}-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("comprobantes").upload(path, file, {
      contentType: file.type || "image/jpeg",
      upsert: false,
    });
    if (upErr) {
      setLoadingPhotoId(null);
      return toast.error(`No se pudo subir la foto: ${upErr.message}`);
    }

    const baseNotes = formatDeliveryNotes(envio.pedido.notas ?? "").replace(/\]$/, "");
    const nuevasNotas = baseNotes
      ? `${baseNotes} · Evidencia: ${path}]`.slice(0, 500)
      : `[Entrega corroborada · Evidencia: ${path}]`;

    const { error: updErr } = await supabase.from("pedidos").update({ notas: nuevasNotas }).eq("id", envio.pedido.id);
    setLoadingPhotoId(null);
    if (updErr) return toast.error("Foto subida, pero no se pudo vincular al pedido.");

    setEnvios((prev) =>
      prev.map((item) =>
        item.id === envio.id && item.pedido ? { ...item, pedido: { ...item.pedido, notas: nuevasNotas } } : item,
      ),
    );
    toast.success("Foto de entrega guardada.");
  }

  async function updateOrderState(envio: EnvioLocalItem, nextEstado: EstadoPedido, corroboracion?: CorroboracionData) {
    if (!envio.pedido) return;
    setBusyId(envio.id);
    const supabase = createClient();

    let uploadedPhotoPath: string | null = null;
    if (corroboracion?.fotoFile) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const ext = corroboracion.fotoFile.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        const path = `${user.id}/entrega-${envio.pedido.folio}-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage.from("comprobantes").upload(path, corroboracion.fotoFile, {
          contentType: corroboracion.fotoFile.type || "image/jpeg",
          upsert: false,
        });
        if (!upErr) {
          uploadedPhotoPath = path;
        } else {
          toast.warning("No se pudo subir la foto de evidencia, pero la entrega se guardará.");
        }
      }
    }

    const sello = corroboracion
      ? `[Entrega corroborada: recibió ${corroboracion.recibidoPor} (${corroboracion.parentesco})${
          corroboracion.observaciones ? ` · ${corroboracion.observaciones}` : ""
        }${uploadedPhotoPath ? ` · Evidencia: ${uploadedPhotoPath}` : ""}]`
      : null;

    const nuevasNotas = sello
      ? [envio.pedido.notas, sello].filter(Boolean).join(" | ").slice(0, 500)
      : envio.pedido.notas;

    const { error } = await supabase
      .from("pedidos")
      .update({ estado: nextEstado, ...(sello ? { notas: nuevasNotas } : {}) })
      .eq("id", envio.pedido.id);

    setBusyId(null);

    if (error) {
      return toast.error(friendlyError(error, "No se pudo actualizar el estado del envío."));
    }

    toast.success(
      nextEstado === "en_camino"
        ? `Pedido #${envio.pedido.folio} en ruta de entrega.`
        : `Entrega del pedido #${envio.pedido.folio} corroborada con éxito.`,
    );

    const nowIso = new Date().toISOString();
    setEnvios((prev) =>
      prev.map((item) =>
        item.id === envio.id && item.pedido
          ? {
              ...item,
              entregado_en: nextEstado === "entregado" ? nowIso : item.entregado_en,
              pedido: {
                ...item.pedido,
                estado: nextEstado,
                notas: nuevasNotas,
                pagos:
                  nextEstado === "entregado"
                    ? item.pedido.pagos.map((pg) => ({ ...pg, estado: "confirmado" }))
                    : item.pedido.pagos,
              },
            }
          : item,
      ),
    );
    setVerifyEnvio(null);
  }

  return (
    <div className="space-y-6 pb-20 lg:pb-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Panel de Repartidor y Envíos · Arandas</h1>
          <p className="text-sm text-ink-500">
            Mapa de ruta hasta el domicilio en Arandas (CP 47180), navegación GPS y corroboración de entregas.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar folio, colonia, calle o cliente…"
            className="h-10 w-full rounded-xl bg-white pl-9 pr-3 text-sm ring-1 ring-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
      </div>

      {/* Filtros de etapa logística */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "todos", label: `Todos (${counts.todos})` },
            { id: "en_camino", label: `En ruta (${counts.en_camino})` },
            { id: "pendientes", label: `Por despachar (${counts.pendientes})` },
            { id: "entregados", label: `Entregados (${counts.entregados})` },
          ] as const
        ).map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={cn(
              "rounded-xl px-4 py-2 text-xs font-bold transition",
              filter === id
                ? "bg-brand-600 text-white shadow-sm"
                : "bg-white text-ink-700 ring-1 ring-ink-100 hover:bg-ink-100/60",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Truck className="size-8" />}
          title="No hay envíos en esta bandeja"
          description="Los pedidos a domicilio dentro de Arandas aparecerán aquí automáticamente."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((e) => {
            const ped = e.pedido!;
            const pago = ped.pagos[0];
            const cobraAlEntregar = pago?.metodo === "efectivo" && pago.estado === "pendiente";
            const addrInfo = toAddressInfo(e);
            const routeUrl = buildGoogleMapsRouteUrl(addrInfo);
            const showInlineMap = openInlineMapId === e.id;
            const cleanPhone = e.telefono.replace(/\D/g, "");

            return (
              <motion.div
                key={e.id}
                layout
                className="flex flex-col justify-between rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100"
              >
                <div className="space-y-3">
                  {/* Cabecera tarjeta */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-extrabold text-ink-900">#{ped.folio}</span>
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-xs font-bold uppercase",
                          ped.estado === "nuevo" && "bg-brand-50 text-brand-700",
                          ped.estado === "empacado" && "bg-amber-100 text-amber-800",
                          ped.estado === "en_camino" && "bg-sky-100 text-sky-800",
                          ped.estado === "entregado" && "bg-emerald-100 text-emerald-700",
                        )}
                      >
                        {ped.estado.replace("_", " ")}
                      </span>
                    </div>
                    <span className="text-xs text-ink-400">{timeAgo(ped.creado_en)}</span>
                  </div>

                  {/* Destinatario y contacto rápido */}
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-extrabold text-ink-900">{e.destinatario}</p>
                      <p className="text-xs text-ink-500">{e.telefono}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <a
                        href={`tel:${cleanPhone}`}
                        title="Llamar al cliente"
                        className="grid size-9 place-items-center rounded-xl bg-paper text-brand-600 ring-1 ring-ink-100 hover:bg-brand-50"
                      >
                        <Phone className="size-4" />
                      </a>
                      <a
                        href={`https://wa.me/52${cleanPhone}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="WhatsApp al cliente"
                        className="grid size-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
                      >
                        <MessageCircle className="size-4" />
                      </a>
                    </div>
                  </div>

                  {/* Dirección en Arandas + Botones de Mapa */}
                  <div className="space-y-2.5 rounded-2xl bg-paper p-3 text-xs text-ink-700 ring-1 ring-ink-100/80">
                    <div className="flex items-start gap-2">
                      <MapPin className="mt-0.5 size-4 shrink-0 text-brand-600" />
                      <div className="flex-1">
                        <p className="font-bold text-ink-900">
                          {e.calle} #{e.num_exterior}
                          {e.num_interior ? `, Int. ${e.num_interior}` : ""}
                        </p>
                        <p>
                          Col. {e.colonia} · CP {e.codigo_postal}, {e.municipio}, Jal.
                        </p>
                        {e.referencias && (
                          <p className="mt-1 italic text-ink-500">Ref: “{e.referencias}”</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setOpenInlineMapId(showInlineMap ? null : e.id)}
                        className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-2.5 text-xs font-bold text-ink-800 ring-1 ring-ink-100 hover:bg-ink-100/60"
                      >
                        <Map className="size-3.5 text-brand-600" />
                        {showInlineMap ? "Ocultar mapa" : "Mapa aquí"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapTarget(addrInfo)}
                        className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-50 px-2.5 text-xs font-bold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-100"
                      >
                        <Navigation className="size-3.5" /> Ampliar ruta
                      </button>
                      <a
                        href={routeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 items-center justify-center gap-1 rounded-xl bg-brand-600 px-3 text-xs font-bold text-white hover:bg-brand-700"
                        title="Abrir navegación GPS en Google Maps"
                      >
                        GPS <ExternalLink className="size-3" />
                      </a>
                    </div>

                    {showInlineMap && (
                      <div className="h-44 w-full overflow-hidden rounded-xl bg-ink-100 ring-1 ring-ink-100">
                        <iframe
                          title={`Mapa entrega #${ped.folio}`}
                          src={buildGoogleMapsEmbedUrl(addrInfo)}
                          className="h-full w-full border-0"
                          loading="lazy"
                        />
                      </div>
                    )}
                  </div>

                  {/* Notas o sello de corroboración con alto contraste en modo oscuro */}
                  {ped.notas && (() => {
                    const photoPath = extractDeliveryPhotoPath(ped.notas);
                    const hasCloudPhoto = !!photoPath && photoPath.includes("/");
                    const cleanNote = formatDeliveryNotes(ped.notas);
                    return (
                      <div className="space-y-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-950 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-100 dark:ring-emerald-800/70">
                        <p className="leading-relaxed">{cleanNote}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {photoPath && (
                            <button
                              type="button"
                              disabled={loadingPhotoId === e.id}
                              onClick={() => openDeliveryPhoto(e.id, ped.folio, photoPath)}
                              className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
                            >
                              <Camera className="size-3.5" />
                              {loadingPhotoId === e.id ? "Cargando..." : "Ver foto de entrega"}
                            </button>
                          )}
                          {ped.estado === "entregado" && !hasCloudPhoto && (
                            <label className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-3 text-xs font-bold text-white transition-colors hover:bg-brand-700">
                              <Camera className="size-3.5" />
                              <span>{loadingPhotoId === e.id ? "Subiendo..." : "Adjuntar foto"}</span>
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                className="hidden"
                                onChange={(ev) => {
                                  const f = ev.target.files?.[0];
                                  if (f) void attachDeliveryPhoto(e, f);
                                }}
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Cobro y Total */}
                  <div className="flex items-center justify-between pt-1 text-sm">
                    <span
                      className={cn(
                        "rounded-lg px-2.5 py-1 text-xs font-bold",
                        cobraAlEntregar
                          ? "bg-amber-100 text-amber-900"
                          : "bg-emerald-50 text-emerald-700",
                      )}
                    >
                      {cobraAlEntregar ? "Cobrar efectivo al entregar" : "Pago confirmado"}
                    </span>
                    <span className="text-lg font-extrabold tabular-nums text-ink-900">
                      {formatMXN(ped.total)}
                    </span>
                  </div>

                  {/* Selector de Repartidor */}
                  <div className="space-y-1 pt-1">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-ink-500">
                      <UserCheck className="size-3.5" /> Repartidor asignado
                    </label>
                    <select
                      value={e.repartidor_id ?? ""}
                      disabled={busyId === e.id || ped.estado === "entregado"}
                      onChange={(ev) => assignDriver(e.id, ev.target.value)}
                      className="h-9 w-full rounded-xl bg-white px-3 text-xs font-semibold text-ink-800 ring-1 ring-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:opacity-60"
                    >
                      <option value="">Sin repartidor asignado</option>
                      {repartidores.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Acciones de ruta y corroboración */}
                <div className="mt-4 border-t border-ink-100 pt-3">
                  {ped.estado === "empacado" && (
                    <Button
                      size="sm"
                      className="w-full"
                      loading={busyId === e.id}
                      onClick={() => updateOrderState(e, "en_camino")}
                    >
                      <Navigation className="size-4" /> Iniciar ruta de entrega (En camino)
                    </Button>
                  )}
                  {ped.estado === "en_camino" && (
                    <Button
                      size="sm"
                      variant="sun"
                      className="w-full"
                      loading={busyId === e.id}
                      onClick={() => setVerifyEnvio(e)}
                    >
                      <ShieldCheck className="size-4" /> Corroborar y confirmar entrega
                    </Button>
                  )}
                  {ped.estado === "nuevo" && (
                    <div className="space-y-2">
                      <p className="text-center text-xs font-semibold text-amber-700">
                        Pedido recibido (pendiente de empacar en tienda).
                      </p>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="w-full"
                        loading={busyId === e.id}
                        onClick={() => updateOrderState(e, "empacado")}
                      >
                        <CheckCircle2 className="size-4" /> Marcar como Empacado
                      </Button>
                    </div>
                  )}
                  {ped.estado === "entregado" && (
                    <p className="flex items-center justify-center gap-1.5 text-center text-xs font-bold text-emerald-700">
                      <ShieldCheck className="size-4" /> Entrega corroborada{" "}
                      {e.entregado_en ? `(${timeAgo(e.entregado_en)})` : ""}
                    </p>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      <DeliveryMapModal info={mapTarget} onClose={() => setMapTarget(null)} />

      <DeliveryPhotoModal
        url={photoViewer?.url ?? null}
        folio={photoViewer?.folio ?? null}
        legacyFilename={photoViewer?.legacyFilename ?? null}
        onClose={() => setPhotoViewer(null)}
      />

      <CorroborarEntregaModal
        info={verifyEnvio ? toAddressInfo(verifyEnvio) : null}
        cobraAlEntregar={
          !!verifyEnvio?.pedido?.pagos[0] &&
          verifyEnvio.pedido.pagos[0].metodo === "efectivo" &&
          verifyEnvio.pedido.pagos[0].estado === "pendiente"
        }
        loading={!!verifyEnvio && busyId === verifyEnvio.id}
        onClose={() => setVerifyEnvio(null)}
        onConfirm={(data) => {
          if (verifyEnvio) void updateOrderState(verifyEnvio, "entregado", data);
        }}
      />
    </div>
  );
}
