import type { ReactNode } from "react";
import { redirect } from "next/navigation";

interface AssinaturaPageProps {
  searchParams: Promise<{ checkout?: string | string[] }>;
}

function checkoutFlag(value: string | string[] | undefined): "success" | "cancel" | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === "success" || raw === "cancel") return raw;
  return null;
}

export default async function AssinaturaPage({
  searchParams,
}: AssinaturaPageProps): Promise<ReactNode> {
  const params = await searchParams;
  const flag = checkoutFlag(params.checkout);
  if (flag) {
    redirect(`/agendar?tab=my_plan&checkout=${flag}`);
  }
  redirect("/agendar?tab=plans");
}
