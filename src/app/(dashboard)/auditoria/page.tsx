import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default function AuditPage(): never {
  redirect("/configuracoes?tab=auditoria");
}
