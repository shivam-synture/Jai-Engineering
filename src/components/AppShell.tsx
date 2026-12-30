import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { getViewerContext } from "@/lib/dal/auth";
import { getTodayBirthdayWorkers } from "@/lib/dal/hrms";
import { SidebarNav } from "./SidebarNav";
import { BirthdayAlertBanner } from "./BirthdayAlertBanner";
import { AlertTriangle, CheckCircle2, LogIn, UserCheck } from "lucide-react";

export async function AppShell({ children }: { children: React.ReactNode }) {
  await connection();
  const viewer = await getViewerContext();
  const birthdayWorkers =
    viewer.authenticated && viewer.role === "ADMIN"
      ? await getTodayBirthdayWorkers()
      : [];

  if (viewer.configured && !viewer.authenticated) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-center">
        <main className="mx-auto w-full max-w-2xl px-4 py-8">{children}</main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 text-slate-900">
      {/* Left Navigation Sidebar */}
      <aside className="no-print w-full lg:w-64 lg:sticky lg:top-0 lg:h-screen shrink-0 bg-slate-900 text-slate-100 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-800">
        <div className="px-4 py-4 border-b border-slate-800 flex items-center justify-between lg:block shrink-0">
          <div>
            <Link href="/dashboard" className="flex items-center gap-2.5 group">
              <Image
                src="/images/logo.png"
                alt="Jai Engineering & Repairing Works Logo"
                width={32}
                height={32}
                className="h-8 w-8 rounded-full object-contain shrink-0"
              />
              <div>
                <div className="text-sm font-semibold tracking-tight text-white">
                  Jai Engineering ERP
                </div>
                <div className="text-[11px] text-slate-400">
                  Palshi Works · Job-Work Suite
                </div>
              </div>
            </Link>
          </div>
        </div>

        <SidebarNav />

        <div className="mt-auto shrink-0 p-3 border-t border-slate-800 text-xs">
          {!viewer.configured ? (
            <Link
              href="/dashboard/settings/supabase"
              className="flex items-center gap-2 rounded-md bg-amber-950/60 border border-amber-700/60 px-2.5 py-2 text-amber-200 hover:bg-amber-900/60 transition-colors"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <div className="leading-tight">
                <div className="font-medium">Preview Mode</div>
                <div className="text-[11px] text-amber-300/80">Connect Supabase DB →</div>
              </div>
            </Link>
          ) : viewer.authenticated ? (
            <div className="flex items-center justify-between gap-2 rounded-md bg-slate-800/80 px-2.5 py-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-medium text-white truncate">
                  <UserCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">{viewer.fullName}</span>
                </div>
                <div className="text-[11px] text-slate-400">{viewer.role}</div>
              </div>
              <Link
                href="/login"
                className="text-[11px] text-slate-300 hover:text-white underline shrink-0"
              >
                Account
              </Link>
            </div>
          ) : (
            <Link
              href="/login"
              className="flex items-center gap-2 rounded-md bg-blue-600/20 border border-blue-500/40 px-2.5 py-2 text-blue-200 hover:bg-blue-600/30 transition-colors"
            >
              <LogIn className="h-4 w-4 shrink-0" />
              <div className="leading-tight">
                <div className="font-medium">Sign In Required</div>
                <div className="text-[11px] text-blue-300">Open Staff Login →</div>
              </div>
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {!viewer.configured ? (
          <div className="bg-amber-50 border-b border-amber-200 px-4 lg:px-8 py-2 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                <strong>Supabase Preview Mode:</strong> Showing verified client records &amp; 388 PDI 2026-2027 components. Configure <code className="font-mono bg-amber-100 px-1 rounded">.env.local</code> and run <code className="font-mono bg-amber-100 px-1 rounded">supabase/migrations/</code> to enable live CRUD saves.
              </span>
            </div>
            <Link
              href="/dashboard/settings/supabase"
              className="font-medium text-amber-900 underline hover:text-amber-700"
            >
              Setup Guide →
            </Link>
          </div>
        ) : (
          <div className="no-print">
            <div className="bg-white border-b border-slate-200 px-4 lg:px-8 py-2 text-xs text-slate-600 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>Database Connected</span>
                <span className="text-slate-300">·</span>
                <span>FY 2026-27</span>
              </div>
              <div className="text-slate-500 hidden sm:block">
                M/s Jai Engineering &amp; Repairing Works · GSTIN: 27AAPFJ7138K1ZQ
              </div>
            </div>
            {viewer.authenticated && viewer.role === "ADMIN" && (
              <BirthdayAlertBanner birthdays={birthdayWorkers} />
            )}
            {!viewer.authenticated && (
              <div className="bg-blue-50 border-b border-blue-200 px-4 lg:px-8 py-2 text-xs text-blue-900 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <LogIn className="h-4 w-4 text-blue-600 shrink-0" />
                  <span>
                    <strong>Staff Sign-In Required:</strong> Live Supabase tables are protected by Row-Level Security. Sign in with an active staff account to view &amp; manage Customers, PDI Catalog, Orders, QC &amp; Dispatch.
                  </span>
                </div>
                <Link
                  href="/login"
                  className="font-semibold text-blue-800 underline hover:text-blue-600"
                >
                  Open Staff Login →
                </Link>
              </div>
            )}
          </div>
        )}

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
