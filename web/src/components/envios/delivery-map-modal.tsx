"use client";

import { useEffect, useState } from "react";
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  LocateFixed,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  ShieldCheck,
  Store,
  UserCheck,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMXN } from "@/lib/utils";

export interface DeliveryAddressInfo {
  folio: number;
  destinatario: string;
  telefono: string;
  calle: string;
  num_exterior: string;
  num_interior?: string | null;
  colonia: string;
  codigo_postal: string;
  municipio?: string;
  referencias?: string | null;
  total?: number;
}

// Coordenadas exactas de Papelería ILE (Av. los Agaves 30, Col. La Peñita · Plus Code PMC3+P7)
const TIENDA_COORDS = "20.721812,-102.346812";
const TIENDA_ORIGEN = "20.721812,-102.346812";

export function buildFullAddress(d: DeliveryAddressInfo): string {
  const calle = d.calle.trim().replace(/^#/, "");
  const num = d.num_exterior.trim().replace(/^#/, "");
  const col = d.colonia.trim().replace(/^col\.?\s*/i, "");
  const cp = d.codigo_postal.trim() || "47180";
  return `${calle} ${num}, ${col}, ${cp} Arandas, Jal., Mexico`;
}

export function buildGoogleMapsEmbedUrl(d: DeliveryAddressInfo, coords?: { lat: number; lon: number } | null): string {
  const q = coords ? `${coords.lat},${coords.lon}` : buildFullAddress(d);
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&ll=${coords ? `${coords.lat},${coords.lon}` : TIENDA_COORDS}&z=16&t=m&ie=UTF8&output=embed`;
}

export function buildGoogleMapsRouteUrl(
  d: DeliveryAddressInfo,
  coords?: { lat: number; lon: number } | null,
  fromCurrentLocation = false,
): string {
  const dest = coords ? `${coords.lat},${coords.lon}` : buildFullAddress(d);
  if (fromCurrentLocation) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}&travelmode=driving`;
  }
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(TIENDA_ORIGEN)}&destination=${encodeURIComponent(dest)}&travelmode=driving`;
}

// Busca coordenadas exactas dentro del municipio de Arandas, Jalisco
async function geocodeInArandas(d: DeliveryAddressInfo): Promise<{ lat: number; lon: number } | null> {
  const calle = d.calle.trim();
  const num = d.num_exterior.trim().replace(/^#/, "");
  const col = d.colonia.trim();
  const queries = [
    `${calle} ${num}, ${col}, Arandas, Jalisco, Mexico`,
    `${calle} ${num}, Arandas, Jalisco, Mexico`,
    `${calle}, Arandas, Jalisco, Mexico`,
    `${col}, Arandas, Jalisco, Mexico`,
  ];

  // Caja delimitadora de Arandas, Jalisco para evitar resultados en otras ciudades
  const viewbox = "-102.395,20.745,-102.295,20.665";

  for (const q of queries) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&bounded=1&viewbox=${viewbox}&countrycodes=mx&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) continue;
      const arr = (await res.json()) as { lat: string; lon: string }[];
      if (arr.length > 0 && arr[0]) {
        const lat = Number(arr[0].lat);
        const lon = Number(arr[0].lon);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          return { lat, lon };
        }
      }
    } catch {
      // Continuar con el siguiente intento
    }
  }
  return null;
}

export function DeliveryMapModal({
  info,
  onClose,
}: {
  info: DeliveryAddressInfo | null;
  onClose: () => void;
}) {
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!info) {
      setCoords(null);
      return;
    }
    let cancelled = false;
    setLocating(true);
    setCoords(null);
    geocodeInArandas(info).then((res) => {
      if (!cancelled) {
        setCoords(res);
        setLocating(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [info]);

  if (!info) return null;

  const embedUrl = buildGoogleMapsEmbedUrl(info, coords);
  const routeFromStoreUrl = buildGoogleMapsRouteUrl(info, coords, false);
  const routeFromGpsUrl = buildGoogleMapsRouteUrl(info, coords, true);
  const cleanPhone = info.telefono.replace(/\D/g, "");
  const waUrl = `https://wa.me/52${cleanPhone}?text=${encodeURIComponent(
    `Hola ${info.destinatario}, soy el repartidor de Papelería de Ile. Voy en camino con tu pedido #${info.folio}.`,
  )}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Mapa de entrega del pedido #${info.folio}`}
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-3 backdrop-blur-[2px] sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-surface shadow-2xl ring-1 ring-ink-100">
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-brand-600 text-white">
              <Navigation className="size-4" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-ink-900">
                Mapa y Ruta de Entrega · Pedido #{info.folio}
              </h2>
              <p className="text-xs text-ink-500">
                {locating
                  ? "Ubicando dirección exacta en Arandas..."
                  : coords
                    ? `Ubicación verificada en Arandas (${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)})`
                    : `Arandas, Jalisco (CP ${info.codigo_postal})`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar mapa"
            className="grid size-9 place-items-center rounded-xl text-ink-500 hover:bg-ink-100"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          {/* Resumen de Ruta */}
          <div className="grid gap-2.5 rounded-2xl bg-paper p-3.5 text-xs ring-1 ring-ink-100 sm:grid-cols-2">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-700">
                <Store className="size-3.5" />
              </span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-500">Punto de salida</p>
                <p className="font-bold text-ink-900">Papelería de Ile (La Peñita)</p>
                <p className="text-ink-500">Av. Los Agaves #30 · Arandas, Jal.</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                <MapPin className="size-3.5" />
              </span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-500">Punto de entrega</p>
                <p className="font-bold text-ink-900">
                  {info.calle} #{info.num_exterior}
                  {info.num_interior ? `, Int. ${info.num_interior}` : ""}
                </p>
                <p className="text-ink-500">
                  Col. {info.colonia} · CP {info.codigo_postal}, Arandas, Jal.
                </p>
                {info.referencias && (
                  <p className="mt-0.5 font-semibold text-brand-700">Ref: “{info.referencias}”</p>
                )}
              </div>
            </div>
          </div>

          {/* Mapa interactivo */}
          <div className="relative h-64 w-full overflow-hidden rounded-2xl bg-ink-100 ring-1 ring-ink-100 sm:h-72">
            <iframe
              key={embedUrl}
              title={`Mapa pedido #${info.folio}`}
              src={embedUrl}
              className="h-full w-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>

          {/* Botones de contacto y navegación */}
          <div className="grid gap-2 sm:grid-cols-2">
            <a
              href={`tel:${cleanPhone}`}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-surface px-3.5 text-xs font-bold text-ink-800 ring-1 ring-ink-100 hover:bg-ink-100/70"
            >
              <Phone className="size-3.5 text-brand-600" /> Llamar ({info.telefono})
            </a>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
            >
              <MessageCircle className="size-3.5" /> Enviar WhatsApp
            </a>
            <a
              href={routeFromGpsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3.5 text-xs font-bold text-white shadow-pop hover:bg-brand-700"
            >
              <LocateFixed className="size-4" /> Ruta desde mi ubicación GPS
              <ExternalLink className="size-3.5" />
            </a>
            <a
              href={routeFromStoreUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-50 px-3.5 text-xs font-bold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-100"
            >
              <Navigation className="size-4" /> Ruta desde Papelería
              <ExternalLink className="size-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface CorroboracionData {
  recibidoPor: string;
  parentesco: string;
  observaciones: string;
  fotoNombre: string | null;
  fotoFile: File | null;
}

// Extrae la ruta o nombre de foto guardada en las notas del pedido
export function extractDeliveryPhotoPath(notas: string | null | undefined): string | null {
  if (!notas) return null;
  const m = notas.match(/(?:Evidencia|Foto):\s*([^\s|\]]+)/i);
  return m?.[1] ?? null;
}

// Limpia el texto de la ruta técnica para mostrar una nota legible
export function formatDeliveryNotes(notas: string): string {
  return notas.replace(/\s*·\s*(?:Evidencia|Foto):\s*[^\s|\]]+/gi, "").trim();
}

export function DeliveryPhotoModal({
  url,
  folio,
  legacyFilename,
  onClose,
}: {
  url: string | null;
  folio: number | null;
  legacyFilename?: string | null;
  onClose: () => void;
}) {
  if (!url && !legacyFilename) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Evidencia de entrega del pedido #${folio ?? ""}`}
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-3xl bg-surface shadow-2xl ring-1 ring-ink-100">
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-3.5">
          <h3 className="text-sm font-extrabold text-ink-900">
            Foto de entrega corroborada {folio ? `· Pedido #${folio}` : ""}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar foto"
            className="grid size-8 place-items-center rounded-xl text-ink-500 hover:bg-ink-100"
          >
            <X className="size-4" />
          </button>
        </div>
        {url ? (
          <div className="bg-black/90 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={`Evidencia de entrega pedido #${folio ?? ""}`}
              className="mx-auto max-h-[70dvh] w-auto rounded-xl object-contain"
            />
          </div>
        ) : (
          <div className="space-y-3 p-5 text-center text-sm text-ink-700">
            <p className="font-bold text-ink-900">Archivo registrado: {legacyFilename}</p>
            <p className="text-xs text-ink-500">
              Este pedido fue corroborado antes de activar la subida de imágenes a la nube. Puedes usar el botón “Adjuntar foto” en la tarjeta del pedido para subir la imagen y verla aquí.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function CorroborarEntregaModal({
  info,
  cobraAlEntregar,
  loading,
  onClose,
  onConfirm,
}: {
  info: DeliveryAddressInfo | null;
  cobraAlEntregar: boolean;
  loading?: boolean;
  onClose: () => void;
  onConfirm: (data: CorroboracionData) => void;
}) {
  const [recibidoPor, setRecibidoPor] = useState(info?.destinatario ?? "");
  const [parentesco, setParentesco] = useState("Titular");
  const [observaciones, setObservaciones] = useState("");
  const [checkUbicacion, setCheckUbicacion] = useState(true);
  const [checkCobro, setCheckCobro] = useState(!cobraAlEntregar);
  const [fotoNombre, setFotoNombre] = useState<string | null>(null);
  const [fotoFile, setFotoFile] = useState<File | null>(null);
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);

  useEffect(() => {
    if (info) {
      setRecibidoPor(info.destinatario);
      setParentesco("Titular");
      setObservaciones("");
      setCheckUbicacion(true);
      setCheckCobro(!cobraAlEntregar);
      setFotoNombre(null);
      setFotoFile(null);
      setFotoPreview(null);
    }
  }, [info, cobraAlEntregar]);

  useEffect(() => {
    return () => {
      if (fotoPreview) URL.revokeObjectURL(fotoPreview);
    };
  }, [fotoPreview]);

  if (!info) return null;

  const canSubmit =
    recibidoPor.trim().length >= 2 &&
    checkUbicacion &&
    (!cobraAlEntregar || checkCobro);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Corroborar entrega del pedido #${info.folio}`}
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-3 backdrop-blur-[2px] sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-surface shadow-2xl ring-1 ring-ink-100">
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-emerald-600 text-white">
              <ShieldCheck className="size-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-ink-900">
                Corroborar Entrega · Pedido #{info.folio}
              </h2>
              <p className="text-xs text-ink-500">
                Verificación del repartidor en domicilio
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Cerrar"
            className="grid size-9 place-items-center rounded-xl text-ink-500 hover:bg-ink-100"
          >
            <X className="size-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!canSubmit) return;
            onConfirm({
              recibidoPor: recibidoPor.trim(),
              parentesco,
              observaciones: observaciones.trim(),
              fotoNombre,
              fotoFile,
            });
          }}
          className="space-y-4 p-5"
        >
          <div className="rounded-2xl bg-paper p-3.5 text-xs ring-1 ring-ink-100">
            <p className="font-bold text-ink-900">
              {info.calle} #{info.num_exterior}
              {info.num_interior ? `, Int. ${info.num_interior}` : ""} · Col. {info.colonia}
            </p>
            <p className="mt-0.5 text-ink-500">
              Destinatario registrado: <strong>{info.destinatario}</strong> ({info.telefono})
            </p>
            {info.total !== undefined && (
              <p className="mt-1 font-extrabold text-brand-700">
                Importe del pedido: {formatMXN(info.total)}{" "}
                {cobraAlEntregar ? "(Cobrar en efectivo)" : "(Ya pagado)"}
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-[1fr_9.5rem]">
            <div>
              <label className="mb-1 block text-xs font-bold text-ink-700">
                Nombre de quien recibe el paquete
              </label>
              <div className="relative">
                <UserCheck className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
                <input
                  type="text"
                  required
                  minLength={2}
                  value={recibidoPor}
                  onChange={(e) => setRecibidoPor(e.target.value)}
                  placeholder="Nombre de la persona que recibe"
                  className="h-10 w-full rounded-xl bg-white pl-9 pr-3 text-sm ring-1 ring-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-ink-700">
                Quién recibió
              </label>
              <select
                value={parentesco}
                onChange={(e) => setParentesco(e.target.value)}
                className="h-10 w-full rounded-xl bg-white px-3 text-sm font-semibold ring-1 ring-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="Titular">Titular</option>
                <option value="Familiar">Familiar</option>
                <option value="Recepción / Vecino">Recepción / Vecino</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-ink-700">
              Evidencia fotográfica o nota de entrega (opcional)
            </label>
            <div className="flex items-center gap-2">
              <label className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-paper px-3.5 text-xs font-bold text-ink-700 ring-1 ring-ink-100 hover:bg-ink-100/60">
                <Camera className="size-4 text-brand-600" />
                <span>{fotoNombre ? "Cambiar foto" : "Tomar foto"}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setFotoNombre(f.name);
                      setFotoFile(f);
                      if (fotoPreview) URL.revokeObjectURL(fotoPreview);
                      setFotoPreview(URL.createObjectURL(f));
                    }
                  }}
                />
              </label>
              <input
                type="text"
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Ej. Entregado en puerta principal..."
                className="h-10 flex-1 rounded-xl bg-white px-3 text-xs ring-1 ring-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            {fotoPreview && (
              <div className="mt-2 flex items-center gap-3 rounded-xl bg-paper p-2 ring-1 ring-ink-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={fotoPreview} alt="Vista previa" className="size-12 rounded-lg object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    ✓ Foto lista para guardar
                  </p>
                  <p className="truncate text-[11px] text-ink-500">{fotoNombre}</p>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2.5 rounded-2xl bg-emerald-50 p-3.5 text-xs ring-1 ring-emerald-200 dark:bg-emerald-950/50 dark:ring-emerald-800/70">
            <label className="flex cursor-pointer items-start gap-2.5 font-semibold text-emerald-950 dark:text-emerald-100">
              <input
                type="checkbox"
                checked={checkUbicacion}
                onChange={(e) => setCheckUbicacion(e.target.checked)}
                className="mt-0.5 size-4 rounded border-ink-300 text-emerald-600"
              />
              <span>
                Corroboro que entregué el paquete completo en el domicilio indicado ({info.calle} #{info.num_exterior}).
              </span>
            </label>

            {cobraAlEntregar && (
              <label className="flex cursor-pointer items-start gap-2.5 font-bold text-amber-900 dark:text-amber-300">
                <input
                  type="checkbox"
                  checked={checkCobro}
                  onChange={(e) => setCheckCobro(e.target.checked)}
                  className="mt-0.5 size-4 rounded border-amber-400 text-amber-600"
                />
                <span>
                  Corroboro que recibí el pago en efectivo por {formatMXN(info.total ?? 0)}.
                </span>
              </label>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
              Cancelar
            </Button>
            <Button type="submit" loading={loading} disabled={!canSubmit}>
              <CheckCircle2 className="size-4" /> Confirmar entrega verificada
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
