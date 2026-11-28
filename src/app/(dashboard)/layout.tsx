import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { TABS } from "@/lib/tabs";
import { MVP_PATH } from "@/lib/appMode";
import { isFullAccess } from "@/lib/previewAccess";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  // Production (MVP) mode shows only the ChatGPT Mentions tab; preview/dev — or an unlocked visitor — sees all.
  const full = await isFullAccess();
  const tabs = full ? TABS : TABS.filter((t) => t.href === MVP_PATH);
  return <AppShell tabs={tabs}>{children}</AppShell>;
}
