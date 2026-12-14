"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { createClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/errors";
import { cierreCajaSchema } from "@/lib/validation/schemas";
import { cn, formatMXN } from "@/lib/utils";

type Values = { monto_declarado: string };
type Resultado = { esperado: number; declarado: number; diferencia: number };

export function CloseRegisterModal({
  open,
  sesionId,
  onClose,
  onClosed,
}: {
  open: boolean;
  sesionId: string;
  onClose: () => void;
  onClosed: () => void;
}) {
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(cierreCajaSchema), mode: "onTouched" });

  async function onSubmit(v: Values) {
    const { data, error } = await createClient().rpc("cerrar_caja", { p_sesion_id: sesionId, p_monto_declarado: Number(v.monto_declarado) });
    if (error) return toast.error(friendlyError(error, "No pudimos cerrar la caja."));
    setResultado(data as Resultado);
  }

  function finish() {
    const done = resultado !== null;
    setResultado(null);
    reset();
    if (done) onClosed();
    else onClose();
  }

  return (
    <Modal open={open} onClose={finish} title={resultado ? "Corte de caja" : "Cerrar caja"} dismissible={!isSubmitting}>
      {resultado ? (
        <div className="space-y-4">
          <dl className="space-y-2 rounded-2xl bg-paper p-4 text-sm">
            <div className="flex justify-between"><dt className="text-ink-500">Efectivo esperado</dt><dd className="font-bold tabular-nums">{formatMXN(resultado.esperado)}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-500">Efectivo contado</dt><dd className="font-bold tabular-nums">{formatMXN(resultado.declarado)}</dd></div>
            <div className="flex justify-between border-t border-ink-100 pt-2 text-base">
              <dt className="font-bold">Diferencia</dt>
              <dd className={cn("font-extrabold tabular-nums", resultado.diferencia === 0 ? "text-emerald-600" : "text-red-600")}>
                {formatMXN(resultado.diferencia)}
              </dd>
            </div>
          </dl>
          <Button size="lg" className="w-full" onClick={finish}>Terminar turno</Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <p className="text-sm text-ink-500">Cuenta todo el efectivo en el cajón (incluye el fondo inicial) e ingrésalo. El sistema calculará la diferencia.</p>
          <Field label="Efectivo contado (MXN)" inputMode="decimal" autoFocus enterKeyHint="done" error={errors.monto_declarado?.message} {...register("monto_declarado")} />
          <div className="flex gap-3">
            <Button type="button" variant="secondary" className="flex-1" onClick={finish}>Cancelar</Button>
            <Button type="submit" variant="danger" className="flex-1" loading={isSubmitting}>Cerrar caja</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
