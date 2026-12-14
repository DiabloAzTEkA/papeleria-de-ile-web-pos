"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Eye, EyeOff, NotebookPen } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { createClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/errors";
import { cn, safeNext } from "@/lib/utils";
import { loginSchema, registroSchema, type LoginInput, type RegistroInput } from "@/lib/validation/schemas";

type Mode = "login" | "registro";

export function AuthForm() {
  const [mode, setMode] = useState<Mode>("login");
  return (
    <div className="relative min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 pt-6">
        <Link
          href="/tienda"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-surface px-3.5 text-sm font-semibold text-ink-700 ring-1 ring-ink-100 transition-colors duration-150 hover:bg-brand-50 hover:text-brand-700"
        >
          <ArrowLeft className="size-4" aria-hidden /> Volver a la tienda
        </Link>
        <ThemeToggle showLabel />
      </header>

      <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-10 lg:grid-cols-2 lg:py-16">
        <div className="hidden lg:block">
          <div className="mb-6 grid size-14 place-items-center rounded-2xl bg-brand-600 text-white shadow-pop">
            <NotebookPen className="size-7" />
          </div>
          <h1 className="text-balance text-4xl font-extrabold leading-tight tracking-[-0.03em] text-ink-900">
            Todo para tu escuela y oficina, <span className="text-brand-600">en Arandas.</span>
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-ink-500">
            Compra en línea, recoge en mostrador o recibe en tu domicilio el mismo día dentro de Arandas, Jalisco.
          </p>
        </div>

        <div className="rounded-2xl bg-surface p-6 ring-1 ring-ink-100 sm:p-8">
          <div role="tablist" aria-label="Acceso" className="mb-6 grid grid-cols-2 rounded-xl bg-paper p-1 ring-1 ring-ink-100">
            {(["login", "registro"] as const).map((m) => (
              <button
                key={m}
                role="tab"
                type="button"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={cn(
                  "h-10 rounded-lg text-sm font-bold transition-colors duration-150",
                  mode === m ? "bg-brand-600 text-white shadow-sm" : "text-ink-500 hover:text-ink-900",
                )}
              >
                {m === "login" ? "Iniciar sesión" : "Crear cuenta"}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={mode}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            >
              {mode === "login" ? <LoginForm /> : <RegistroForm onDone={() => setMode("login")} />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function PasswordToggle({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={shown ? "Ocultar contraseña" : "Mostrar contraseña"}
      aria-pressed={shown}
      className="grid size-9 place-items-center rounded-lg text-ink-500 transition-colors duration-150 hover:bg-ink-100/70"
    >
      {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
    </button>
  );
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [show, setShow] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema), mode: "onTouched" });

  async function onSubmit(values: LoginInput) {
    const supabase = createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: values.email.trim().toLowerCase(),
      password: values.password,
    });
    if (error || !data.user) {
      toast.error("Correo o contraseña incorrectos.");
      return;
    }
    // ¿Es personal de la tienda? (RLS solo deja ver tu propia fila)
    const { data: staff } = await supabase
      .from("usuarios_staff")
      .select("rol")
      .eq("id", data.user.id)
      .eq("activo", true)
      .maybeSingle();
    const requested = params.get("next");
    const dest = requested ? safeNext(requested) : staff ? "/admin/pos" : "/tienda";
    toast.success(staff ? "Acceso administrativo verificado." : "¡Bienvenido de vuelta!");
    router.replace(dest);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <Field
        label="Correo electrónico"
        type="email"
        id="email"
        autoComplete="username"
        spellCheck={false}
        enterKeyHint="next"
        placeholder="tucorreo@ejemplo.com"
        error={errors.email?.message}
        {...register("email")}
      />
      <Field
        label="Contraseña"
        type={show ? "text" : "password"}
        id="current-password"
        autoComplete="current-password"
        enterKeyHint="done"
        error={errors.password?.message}
        trailing={<PasswordToggle shown={show} onToggle={() => setShow((s) => !s)} />}
        {...register("password")}
      />
      <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
        Iniciar sesión
      </Button>
    </form>
  );
}

function RegistroForm({ onDone }: { onDone: () => void }) {
  const [show, setShow] = useState(false);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegistroInput>({
    resolver: zodResolver(registroSchema),
    mode: "onTouched",
    defaultValues: { nombre: "", email: "", telefono: "", password: "" },
  });

  async function onSubmit(v: RegistroInput) {
    const supabase = createClient();
    const { data, error } = await supabase.auth.signUp({
      email: v.email.trim().toLowerCase(),
      password: v.password,
      options: { data: { nombre: v.nombre.trim(), telefono: v.telefono } },
    });
    if (error) {
      toast.error(friendlyError(error, "No pudimos crear tu cuenta. Revisa tus datos."));
      return;
    }
    if (data.session) {
      toast.success("¡Cuenta creada!");
      window.location.assign("/tienda");
    } else {
      toast.success("Cuenta creada. Revisa tu correo para confirmarla y luego inicia sesión.");
      onDone();
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <Field
        label="Nombre completo"
        autoComplete="name"
        enterKeyHint="next"
        error={errors.nombre?.message}
        {...register("nombre")}
      />
      <Field
        label="Correo electrónico"
        type="email"
        autoComplete="username"
        spellCheck={false}
        enterKeyHint="next"
        error={errors.email?.message}
        {...register("email")}
      />
      <Field
        label="Teléfono (10 dígitos)"
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        maxLength={10}
        enterKeyHint="next"
        error={errors.telefono?.message}
        {...register("telefono", {
          onChange: (e) => setValue("telefono", e.target.value.replace(/\D/g, ""), { shouldValidate: false }),
        })}
      />
      <Field
        label="Contraseña"
        type={show ? "text" : "password"}
        id="new-password"
        autoComplete="new-password"
        enterKeyHint="done"
        hint="Mínimo 8 caracteres, con letras y números."
        error={errors.password?.message}
        trailing={<PasswordToggle shown={show} onToggle={() => setShow((s) => !s)} />}
        {...register("password")}
      />
      <div>
        <label className="flex items-start gap-2.5 text-sm text-ink-700">
          <input type="checkbox" className="mt-0.5 size-4 accent-brand-600" {...register("acepta")} />
          <span>Acepto el aviso de privacidad y el uso de mis datos para gestionar mis pedidos.</span>
        </label>
        {errors.acepta && (
          <p role="alert" className="mt-1 text-xs font-medium text-red-600">
            {errors.acepta.message}
          </p>
        )}
      </div>
      <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
        Crear mi cuenta
      </Button>
    </form>
  );
}
