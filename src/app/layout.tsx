import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Jai Engineering ERP — Precision Job-Work & Quality Control",
  description:
    "End-to-end ERP for Jai Engineering & Repairing Works: Customer & Foundry POs, PDI 2026-2027 Component Catalog, Hydro/LPT QC, Rework & Delivery Challans.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-slate-50 text-slate-900">
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
              Loading Jai Engineering ERP…
            </div>
          }
        >
          <AppShell>{children}</AppShell>
        </Suspense>
      </body>
    </html>
  );
}
