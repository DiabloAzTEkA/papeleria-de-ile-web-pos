import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { round2 } from "@/lib/utils";

export interface CartItem {
  producto_id: string;
  nombre: string;
  precio: number;
  imagen_url: string | null;
  cantidad: number;
  stock: number;
}

interface CartState {
  items: CartItem[];
  open: boolean;
  hydrated: boolean;
  // Devuelve false si ya se alcanzó el stock disponible
  add: (item: Omit<CartItem, "cantidad">, qty?: number) => boolean;
  setQty: (id: string, qty: number) => void;
  remove: (id: string) => void;
  clear: () => void;
  setOpen: (open: boolean) => void;
  setHydrated: (v: boolean) => void;
}

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      open: false,
      hydrated: false,
      add: (item, qty = 1) => {
        const existing = get().items.find((i) => i.producto_id === item.producto_id);
        const current = existing?.cantidad ?? 0;
        if (item.stock <= 0 || current >= item.stock) return false;
        const next = Math.min(current + qty, item.stock, 999);
        set((s) => ({
          items: existing
            ? s.items.map((i) => (i.producto_id === item.producto_id ? { ...i, ...item, cantidad: next } : i))
            : [...s.items, { ...item, cantidad: next }],
        }));
        return true;
      },
      setQty: (id, qty) =>
        set((s) => ({
          items: s.items
            .map((i) => (i.producto_id === id ? { ...i, cantidad: Math.max(0, Math.min(qty, i.stock, 999)) } : i))
            .filter((i) => i.cantidad > 0),
        })),
      remove: (id) => set((s) => ({ items: s.items.filter((i) => i.producto_id !== id) })),
      clear: () => set({ items: [] }),
      setOpen: (open) => set({ open }),
      setHydrated: (v) => set({ hydrated: v }),
    }),
    {
      name: "ile-cart-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ items: s.items }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);

if (typeof window !== "undefined") {
  useCart.setState({ hydrated: true });
}

export const selectCount = (s: CartState) => s.items.reduce((n, i) => s.items.length ? n + i.cantidad : 0, 0);
export const selectSubtotal = (s: CartState) => round2(s.items.reduce((t, i) => t + i.precio * i.cantidad, 0));
