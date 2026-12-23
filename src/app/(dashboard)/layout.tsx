import type { ReactNode } from "react";
import DashboardShell from "@/components/layout/DashboardShell";
import MessProvider from "@/components/providers/MessProvider";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <MessProvider>
      <DashboardShell>{children}</DashboardShell>
    </MessProvider>
  );
}
