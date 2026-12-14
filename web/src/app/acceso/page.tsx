import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Acceso" };

export default function AccesoPage() {
  return (
    <Suspense>
      <AuthForm />
    </Suspense>
  );
}
