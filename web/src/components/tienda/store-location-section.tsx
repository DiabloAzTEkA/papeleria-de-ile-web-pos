"use client";

import { useState } from "react";
import { Clock, ExternalLink, MapPin, MessageCircle, Navigation, Phone, Store, X } from "lucide-react";

export const TIENDA_INFO = {
  nombre: "Papelería ILE",
  direccion: "Av. los Agaves #30 (esq. Ocampo), Col. La Peñita, CP 47180, Arandas, Jalisco",
  plusCode: "PMC3+P7 Arandas, Jalisco, México",
  coords: "20.721812,-102.346812",
  telefono: "3481000062",
  telefonoFormato: "348 100 0062",
  horarioSemana: "Lunes a Sábado: 9:00 a.m. – 2:00 p.m. y 4:00 p.m. – 8:00 p.m.",
  horarioDomingo: "Domingos: Cerrado",
} as const;

export function StoreLocationSection() {
  const [modalOpen, setModalOpen] = useState(false);

  const embedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(
    "Papelería ILE, Av. los Agaves 30, 47180 Arandas, Jal., México",
  )}&ll=${TIENDA_INFO.coords}&z=17&t=m&ie=UTF8&output=embed`;
  const routeUrl = `https://www.google.com/maps/dir/?api=1&destination=${TIENDA_INFO.coords}&travelmode=driving`;
  const waUrl = `https://wa.me/52${TIENDA_INFO.telefono}?text=${encodeURIComponent(
    "Hola Papelería de Ile, tengo una consulta sobre sus productos.",
  )}`;

  return (
    <section
      id="ubicacion-tienda"
      aria-labelledby="ubicacion-title"
      className="mt-10 overflow-hidden rounded-3xl bg-surface p-5 shadow-card ring-1 ring-ink-100 sm:p-7"
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr] lg:items-center">
        {/* Datos fijos del negocio */}
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-600 text-white shadow-pop">
              <Store className="size-5" />
            </span>
            <div>
              <h2 id="ubicacion-title" className="text-xl font-extrabold tracking-tight text-ink-900">
                Visítanos en {TIENDA_INFO.nombre}
              </h2>
              <p className="text-xs font-semibold text-ink-500">
                Recoge tus pedidos sin fila o compra directo en mostrador
              </p>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl bg-paper p-4 text-sm ring-1 ring-ink-100">
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-ink-500">Dirección</p>
                <p className="font-bold text-ink-900">{TIENDA_INFO.direccion}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-ink-500">Horario de atención</p>
                <p className="font-semibold text-ink-900">{TIENDA_INFO.horarioSemana}</p>
                <p className="text-xs font-bold text-amber-700 dark:text-amber-300">{TIENDA_INFO.horarioDomingo}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Phone className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-ink-500">Teléfono y WhatsApp</p>
                <p className="font-bold text-ink-900">{TIENDA_INFO.telefonoFormato}</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={routeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-xs font-bold text-white shadow-pop transition-colors hover:bg-brand-700"
            >
              <Navigation className="size-4" /> Cómo llegar en Google Maps
              <ExternalLink className="size-3.5" />
            </a>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-50 px-3.5 text-xs font-bold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-100"
            >
              Ampliar mapa
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <a
              href={`tel:${TIENDA_INFO.telefono}`}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-paper px-3 text-xs font-bold text-ink-800 ring-1 ring-ink-100 hover:bg-ink-100/60"
            >
              <Phone className="size-3.5 text-brand-600" /> Llamar ahora
            </a>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-200 dark:ring-emerald-800/70"
            >
              <MessageCircle className="size-3.5" /> Mandar WhatsApp
            </a>
          </div>
        </div>

        {/* Mapa fijo de la sucursal */}
        <div className="overflow-hidden rounded-2xl bg-ink-100 ring-1 ring-ink-100">
          <iframe
            key={embedUrl}
            title="Ubicación de Papelería de Ile en Arandas, Jalisco"
            src={embedUrl}
            className="h-72 w-full border-0 sm:h-80"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      </div>

      {/* Modal ampliado (igual al de pedidos, con dirección fija no editable) */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mapa de ubicación de Papelería de Ile"
          className="fixed inset-0 z-50 grid place-items-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-surface shadow-2xl ring-1 ring-ink-100">
            <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-xl bg-brand-600 text-white">
                  <MapPin className="size-4" />
                </span>
                <div>
                  <h3 className="text-base font-extrabold text-ink-900">
                    Ubicación · {TIENDA_INFO.nombre}
                  </h3>
                  <p className="text-xs text-ink-500">{TIENDA_INFO.direccion}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar mapa"
                className="grid size-9 place-items-center rounded-xl text-ink-500 hover:bg-ink-100"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="space-y-4 p-4 sm:p-5">
              <div className="h-80 w-full overflow-hidden rounded-2xl bg-ink-100 ring-1 ring-ink-100 sm:h-96">
                <iframe
                  key={`${embedUrl}-modal`}
                  title="Mapa ampliado de Papelería de Ile"
                  src={embedUrl}
                  className="h-full w-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-600">
                <div>
                  <p className="font-bold text-ink-900">{TIENDA_INFO.horarioSemana}</p>
                  <p className="font-semibold text-amber-700 dark:text-amber-300">{TIENDA_INFO.horarioDomingo}</p>
                </div>
                <a
                  href={routeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-xs font-bold text-white shadow-pop hover:bg-brand-700"
                >
                  <Navigation className="size-4" /> Abrir ruta en Google Maps
                  <ExternalLink className="size-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
