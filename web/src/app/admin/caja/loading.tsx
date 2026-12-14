import { Skeleton } from "@/components/ui/skeleton";

export default function CajaLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-56 rounded-3xl" />
      <Skeleton className="h-80 rounded-3xl" />
    </div>
  );
}
