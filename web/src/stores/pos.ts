import { create } from "zustand";
import { round2 } from "@/lib/utils";
import type { ProductoPos } from "@/lib/types";

export interface PosLine {
  producto_id: string;
  codigo_barras: string;
  nombre: string;
  precio: number;
  cantidad: number;
  stock: number;
}

interface PosState {
  lines: PosLine[];
  // Último producto escaneado (para el flash visual)
  lastAddedId: string | null;
  add: (p: ProductoPos) => "ok" | "sin_stock" | "limite";
  setQty: (id: string, qty: number) => void;
  inc: (id: string, delta: number) => void;
  remove: (id: string) => void;
  syncStock: (id: string, stock: number) => void;
  clear: () => void;
}

export const usePos = create<PosState>((set, get) => ({
  lines: [],
  lastAddedId: null,
  add: (p) => {
    const line = get().lines.find((l) => l.producto_id === p.id);
    const current = line?.cantidad ?? 0;
    if (p.stock_actual <= 0) return "sin_stock";
    if (current >= p.stock_actual) return "limite";
    set((s) => ({
      lastAddedId: p.id,
      lines: line
        ? s.lines.map((l) => (l.producto_id === p.id ? { ...l, cantidad: l.cantidad + 1, stock: p.stock_actual } : l))
        : [
            {
              producto_id: p.id,
              codigo_barras: p.codigo_barras,
              nombre: p.nombre,
              precio: Number(p.precio_venta),
              cantidad: 1,
              stock: p.stock_actual,
            },
            ...s.lines,
          ],
    }));
    return "ok";
  },
  setQty: (id, qty) =>
    set((s) => ({
      lines: s.lines
        .map((l) => (l.producto_id === id ? { ...l, cantidad: Math.min(Math.max(0, Math.trunc(qty) || 0), l.stock) } : l))
        .filter((l) => l.cantidad > 0),
    })),
  inc: (id, delta) => {
    const l = get().lines.find((x) => x.producto_id === id);
    if (l) get().setQty(id, l.cantidad + delta);
  },
  remove: (id) => set((s) => ({ lines: s.lines.filter((l) => l.producto_id !== id) })),
  syncStock: (id, stock) =>
    set((s) => ({
      lines: s.lines
        .map((l) => (l.producto_id === id ? { ...l, stock, cantidad: Math.min(l.cantidad, Math.max(0, stock)) } : l))
        .filter((l) => l.cantidad > 0),
    })),
  clear: () => set({ lines: [], lastAddedId: null }),
}));

export const selectPosTotal = (s: PosState) => round2(s.lines.reduce((t, l) => t + l.precio * l.cantidad, 0));
export const selectPosUnits = (s: PosState) => s.lines.reduce((n, l) => n + l.cantidad, 0);
