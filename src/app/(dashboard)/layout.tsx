import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { TABS } from "@/lib/tabs";
import { isMvpMode, MVP_PATH } from "@/lib/appMode";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  // Production (MVP) mode shows only the ChatGPT Mentions tab; preview/dev shows every section.
  const tabs = isMvpMode() ? TABS.filter((t) => t.href === MVP_PATH) : TABS;
  return <AppShell tabs={tabs}>{children}</AppShell>;
}
