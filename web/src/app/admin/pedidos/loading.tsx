import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Cargando pedidos">
      <Skeleton className="h-10 w-56" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, c) => (
          <div key={c} className="space-y-3 rounded-3xl bg-ink-100/40 p-3">
            <Skeleton className="h-6 w-32" />
            {Array.from({ length: c === 3 ? 1 : 2 }).map((_, i) => (
              <Skeleton key={i} className="h-44 rounded-2xl" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
