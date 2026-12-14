"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import { LockKeyholeOpen } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { createClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/errors";
import { aperturaCajaSchema } from "@/lib/validation/schemas";
import type { SesionCaja } from "@/lib/types";

type Values = { fondo_inicial: string };

export function OpenRegister({ userId, onOpened }: { userId: string; onOpened: (s: SesionCaja) => void }) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(aperturaCajaSchema), defaultValues: { fondo_inicial: "500" }, mode: "onTouched" });

  async function onSubmit(v: Values) {
    const { data, error } = await createClient()
      .from("sesiones_caja")
      .insert({ cajero_id: userId, fondo_inicial: Number(v.fondo_inicial) })
      .select("id, fondo_inicial, abierta_en")
      .single();
    if (error || !data) {
      // 23505 = ya existe una caja abierta para este cajero (índice único parcial)
      return toast.error(error?.code === "23505" ? "Ya tienes una caja abierta. Recarga la página." : friendlyError(error, "No pudimos abrir la caja."));
    }
    toast.success("Caja abierta. ¡Buen turno!");
    onOpened({ id: data.id, fondo_inicial: Number(data.fondo_inicial), abierta_en: data.abierta_en });
  }

  return (
    <motion.form
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="mx-auto mt-10 max-w-md space-y-5 rounded-3xl bg-white p-8 shadow-card ring-1 ring-ink-100"
    >
      <div className="grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-600">
        <LockKeyholeOpen className="size-7" />
      </div>
      <div>
        <h1 className="text-2xl font-extrabold">Abrir caja</h1>
        <p className="mt-1 text-sm text-ink-500">Cuenta el efectivo con el que inicias el turno. Sin caja abierta no se puede vender.</p>
      </div>
      <Field label="Fondo inicial (MXN)" inputMode="decimal" autoFocus enterKeyHint="done" error={errors.fondo_inicial?.message} {...register("fondo_inicial")} />
      <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
        Abrir caja e iniciar turno
      </Button>
    </motion.form>
  );
}
