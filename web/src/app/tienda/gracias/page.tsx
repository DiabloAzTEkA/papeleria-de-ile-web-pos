import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

export const metadata: Metadata = { title: "¡Pedido recibido!" };

export default async function GraciasPage({ searchParams }: { searchParams: Promise<{ folio?: string }> }) {
  const { folio } = await searchParams;
  const safeFolio = folio && /^\d{1,12}$/.test(folio) ? folio : null;
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <div className="mx-auto mb-6 grid size-20 place-items-center rounded-full bg-emerald-100 text-emerald-600">
        <CheckCircle2 className="size-11" />
      </div>
      <h1 className="text-3xl font-extrabold tracking-tight">¡Gracias por tu compra!</h1>
      {safeFolio && <p className="mt-2 text-lg font-bold text-brand-700">Pedido #{safeFolio}</p>}
      <p className="mt-3 text-ink-500">
        Recibimos tu pedido. Si pagaste por transferencia, validaremos tu comprobante y comenzaremos a prepararlo enseguida.
      </p>
      <Link href="/tienda" className="mt-8 inline-flex h-12 items-center rounded-xl bg-brand-600 px-6 font-semibold text-white shadow-pop hover:bg-brand-700">
        Seguir comprando
      </Link>
    </div>
  );
}
