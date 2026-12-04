import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading Jai Engineering ERP…
        </div>
      }
    >
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
