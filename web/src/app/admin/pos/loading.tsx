import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_24rem]" aria-busy="true" aria-label="Cargando punto de venta">
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-28 rounded-3xl" />
        <Skeleton className="h-11" />
        <Skeleton className="h-96 rounded-3xl" />
      </div>
      <Skeleton className="h-[34rem] rounded-3xl" />
    </div>
  );
}
