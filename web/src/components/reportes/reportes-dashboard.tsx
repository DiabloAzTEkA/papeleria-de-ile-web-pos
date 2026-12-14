"use client";

import { useMemo, useState } from "react";
import { BarChart3, CreditCard, Download, Smartphone, Store, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { cn, formatMXN } from "@/lib/utils";
import type { EstadoPedido } from "@/lib/types";

export interface PedidoReporte {
  id: string;
  folio: number;
  canal: "pos" | "web" | "movil";
  tipo_entrega: "mostrador" | "recoger_tienda" | "envio_local";
  estado: EstadoPedido;
  subtotal: number;
  costo_envio: number;
  total: number;
  creado_en: string;
  metodo_pago: "efectivo" | "tarjeta" | "transferencia";
  detalles: { producto_id: string; nombre_snapshot: string; cantidad: number; subtotal: number }[];
}

type Rango = "7" | "30" | "90" | "all";

export function ReportesDashboard({ pedidos }: { pedidos: PedidoReporte[] }) {
  const [rango, setRango] = useState<Rango>("30");

  const pedidosFiltrados = useMemo(() => {
    const valid = pedidos.filter((p) => p.estado !== "cancelado");
    if (rango === "all") return valid;
    const dias = Number(rango);
    const cutoff = Date.now() - dias * 24 * 60 * 60 * 1000;
    return valid.filter((p) => new Date(p.creado_en).getTime() >= cutoff);
  }, [pedidos, rango]);

  const metrics = useMemo(() => {
    const ingresos = pedidosFiltrados.reduce((s, p) => s + p.total, 0);
    const numPedidos = pedidosFiltrados.length;
    const ticketPromedio = numPedidos > 0 ? ingresos / numPedidos : 0;
    const piezasVendidas = pedidosFiltrados.reduce(
      (s, p) => s + p.detalles.reduce((acc, d) => acc + d.cantidad, 0),
      0,
    );

    const porCanal = { pos: 0, web: 0, movil: 0 };
    const porMetodo = { efectivo: 0, tarjeta: 0, transferencia: 0 };

    const mapProductos = new Map<
      string,
      { nombre: string; cantidad: number; importe: number }
    >();

    for (const p of pedidosFiltrados) {
      porCanal[p.canal] += p.total;
      porMetodo[p.metodo_pago] += p.total;

      for (const d of p.detalles) {
        const prev = mapProductos.get(d.producto_id) ?? {
          nombre: d.nombre_snapshot,
          cantidad: 0,
          importe: 0,
        };
        mapProductos.set(d.producto_id, {
          nombre: d.nombre_snapshot,
          cantidad: prev.cantidad + d.cantidad,
          importe: prev.importe + d.subtotal,
        });
      }
    }

    const topProductos = Array.from(mapProductos.values())
      .sort((a, b) => b.importe - a.importe)
      .slice(0, 8);

    // Serie de los últimos 7 días para el gráfico de barras
    const diasSerie: { label: string; fechaKey: string; total: number; count: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("es-MX", { weekday: "short", day: "numeric" });
      diasSerie.push({ label, fechaKey: key, total: 0, count: 0 });
    }
    for (const p of pedidos) {
      if (p.estado === "cancelado") continue;
      const k = p.creado_en.slice(0, 10);
      const slot = diasSerie.find((s) => s.fechaKey === k);
      if (slot) {
        slot.total += p.total;
        slot.count += 1;
      }
    }

    return {
      ingresos,
      numPedidos,
      ticketPromedio,
      piezasVendidas,
      porCanal,
      porMetodo,
      topProductos,
      diasSerie,
    };
  }, [pedidosFiltrados, pedidos]);

  function exportCSV() {
    const headers = ["Folio", "Fecha", "Canal", "TipoEntrega", "Estado", "MetodoPago", "Subtotal", "Envio", "Total"];
    const rows = pedidosFiltrados.map((p) => [
      p.folio,
      new Date(p.creado_en).toISOString(),
      p.canal,
      p.tipo_entrega,
      p.estado,
      p.metodo_pago,
      p.subtotal.toFixed(2),
      p.costo_envio.toFixed(2),
      p.total.toFixed(2),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reporte_ventas_papeleria_ile_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const maxDia = Math.max(...metrics.diasSerie.map((d) => d.total), 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Reportes e Inteligencia de Negocio</h1>
          <p className="text-sm text-ink-500">
            Métricas omnicanal consolidadas (Mostrador POS, Tienda Web y App Móvil).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-white p-1 ring-1 ring-ink-100">
            {(
              [
                { id: "7", label: "7 días" },
                { id: "30", label: "30 días" },
                { id: "90", label: "90 días" },
                { id: "all", label: "Histórico" },
              ] as const
            ).map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setRango(id)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-bold transition",
                  rango === id ? "bg-brand-600 text-white" : "text-ink-600 hover:bg-ink-100/70",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <Button variant="secondary" size="sm" onClick={exportCSV}>
            <Download className="size-4" /> Exportar CSV
          </Button>
        </div>
      </div>

      {/* KPIs Ejecutivos */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">
          <p className="text-xs font-bold uppercase tracking-wider text-brand-600">Ingresos netos</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-ink-900">
            {formatMXN(metrics.ingresos)}
          </p>
          <p className="mt-0.5 text-xs text-ink-500">Pedidos no cancelados</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-500">Transacciones cerradas</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">{metrics.numPedidos}</p>
          <p className="mt-0.5 text-xs text-ink-500">{metrics.piezasVendidas} artículos desplazados</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">Ticket promedio</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-600">
            {formatMXN(metrics.ticketPromedio)}
          </p>
          <p className="mt-0.5 text-xs text-ink-500">Por orden de compra</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-500">Participación Digital</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">
            {metrics.ingresos > 0
              ? `${Math.round(((metrics.porCanal.web + metrics.porCanal.movil) / metrics.ingresos) * 100)}%`
              : "0%"}
          </p>
          <p className="mt-0.5 text-xs text-ink-500">Web + App Móvil vs POS</p>
        </div>
      </div>

      {/* Gráfico de Barras de los últimos 7 días + Desglose por Canal y Pago */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-3xl bg-white p-6 shadow-card ring-1 ring-ink-100 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold">Tendencia de Ventas (Últimos 7 días)</h2>
              <p className="text-xs text-ink-500">Facturación diaria acumulada en todos los canales</p>
            </div>
            <TrendingUp className="size-5 text-brand-600" />
          </div>

          <div className="mt-6 grid h-52 grid-cols-7 items-end gap-3 pt-6">
            {metrics.diasSerie.map((d) => {
              const pct = Math.max(8, Math.round((d.total / maxDia) * 100));
              return (
                <div key={d.fechaKey} className="flex h-full flex-col items-center justify-end gap-2">
                  <span className="text-[10px] font-bold tabular-nums text-ink-600">
                    {d.total > 0 ? formatMXN(d.total) : "—"}
                  </span>
                  <div className="flex w-full flex-1 items-end justify-center">
                    <div
                      style={{ height: `${pct}%` }}
                      className={cn(
                        "w-full max-w-11 rounded-t-xl transition-all",
                        d.total > 0 ? "bg-brand-600" : "bg-ink-100",
                      )}
                      title={`${d.label}: ${formatMXN(d.total)} (${d.count} pedidos)`}
                    />
                  </div>
                  <span className="text-xs font-semibold capitalize text-ink-500">{d.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Desglose por Canal y Método de Pago */}
        <div className="space-y-4">
          <div className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100">
            <h2 className="mb-3 text-sm font-extrabold uppercase tracking-wider text-ink-500">
              Ventas por Canal
            </h2>
            <div className="space-y-3 text-sm">
              {[
                { key: "pos", label: "Mostrador (POS)", val: metrics.porCanal.pos, icon: Store, color: "bg-brand-600" },
                { key: "web", label: "Tienda en Línea (Web)", val: metrics.porCanal.web, icon: BarChart3, color: "bg-emerald-500" },
                { key: "movil", label: "App Móvil (Clientes)", val: metrics.porCanal.movil, icon: Smartphone, color: "bg-sun-500" },
              ].map(({ key, label, val, icon: Icon, color }) => {
                const pct = metrics.ingresos > 0 ? Math.round((val / metrics.ingresos) * 100) : 0;
                return (
                  <div key={key} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 font-semibold text-ink-800">
                        <Icon className="size-4 text-ink-500" /> {label}
                      </span>
                      <span className="font-extrabold tabular-nums">
                        {formatMXN(val)} <span className="text-xs text-ink-400">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-paper">
                      <div style={{ width: `${pct}%` }} className={cn("h-full rounded-full", color)} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-ink-500">
              <CreditCard className="size-4" /> Métodos de Cobro
            </h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-600">Efectivo</dt>
                <dd className="font-extrabold tabular-nums">{formatMXN(metrics.porMetodo.efectivo)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-600">Tarjeta bancaria</dt>
                <dd className="font-extrabold tabular-nums">{formatMXN(metrics.porMetodo.tarjeta)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-600">Transferencia SPEI</dt>
                <dd className="font-extrabold tabular-nums">{formatMXN(metrics.porMetodo.transferencia)}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* Ranking de Productos Más Vendidos */}
      <div className="overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-ink-100">
        <div className="border-b border-ink-100 px-6 py-4">
          <h2 className="text-base font-extrabold">Top Productos Más Vendidos en el Periodo</h2>
        </div>
        {metrics.topProductos.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<BarChart3 className="size-8" />}
              title="Sin ventas en el rango seleccionado"
              description="En cuanto se registren ventas en POS, Web o App Móvil verás el ranking de productos aquí."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-ink-100 bg-paper text-xs font-bold uppercase text-ink-500">
                <tr>
                  <th className="px-6 py-3">#</th>
                  <th className="px-6 py-3">Producto</th>
                  <th className="px-6 py-3 text-right">Unidades Vendidas</th>
                  <th className="px-6 py-3 text-right">Importe Generado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {metrics.topProductos.map((item, idx) => (
                  <tr key={item.nombre} className="hover:bg-paper/60">
                    <td className="px-6 py-3 font-extrabold text-brand-600">{idx + 1}</td>
                    <td className="px-6 py-3 font-bold text-ink-900">{item.nombre}</td>
                    <td className="px-6 py-3 text-right font-semibold tabular-nums">
                      {item.cantidad} pza(s)
                    </td>
                    <td className="px-6 py-3 text-right font-extrabold tabular-nums text-ink-900">
                      {formatMXN(item.importe)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
