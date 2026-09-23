import type { ReactNode } from "react";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { SettingsHub } from "@/components/settings/settings-hub";

export const dynamic = "force-dynamic";

export default async function SettingsPage(): Promise<ReactNode> {
  await requireStaffSession();
  return <SettingsHub />;
}
