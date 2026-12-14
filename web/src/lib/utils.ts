import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const mxn = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
export const formatMXN = (n: number) => mxn.format(n);

// Normaliza para búsquedas insensibles a acentos y mayúsculas ("lapiz" encuentra "Lápiz")
export const normalizeText = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

// Redondeo monetario seguro a 2 decimales (evita 0.1 + 0.2)
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// Evita open-redirects: solo rutas internas
export function safeNext(next: string | null | undefined, fallback = "/tienda") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  return next;
}

export function timeAgo(iso: string) {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "ahora";
  if (mins < 60) return `hace ${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.floor(h / 24)} d`;
}
