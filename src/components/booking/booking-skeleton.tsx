import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

export function BookingSkeleton(): ReactNode {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-3 lg:col-span-2">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
          <Skeleton className="h-40" />
        </div>
        <div className="space-y-3 lg:col-span-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-72" />
        </div>
      </div>
    </div>
  );
}
