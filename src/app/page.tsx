import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Cog,
  FileCheck2,
  LogIn,
  ShieldCheck,
} from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* Top Navbar */}
      <header className="border-b border-slate-200 bg-white/95 sticky top-0 z-20 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Image
              src="/images/logo.png"
              alt="Jai Engineering & Repairing Works Logo"
              width={36}
              height={36}
              priority
              className="h-9 w-9 rounded-full object-contain shrink-0"
            />
            <div>
              <div className="text-sm font-bold tracking-tight text-slate-900">
                Jai Engineering &amp; Repairing Works
              </div>
              <div className="text-[11px] text-slate-500">
                Gat No. 505, Palshi, Shirwal · Tal. Khandala, Dist. Satara
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogIn className="h-3.5 w-3.5" />
              Staff Login
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              Open ERP Dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-24">
          <div className="max-w-3xl space-y-5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-semibold text-blue-800">
              Precision CNC / VMC Job-Work &amp; Pump Component Finishing
            </span>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 leading-tight">
              Precision Machining, Testing &amp; Dispatch for Industrial Pump Castings
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
              Serving leading OEM and foundry partners including KSB Limited (Shirwal &amp;
              Chinchwad), JSONS Foundry Pvt. Ltd., and Maind Flow Controls with full serialized
              traceability from casting inward to Hydro/LPT certification and GST dispatch.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Go to ERP Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <LogIn className="h-4 w-4" />
                Staff Sign In / Register
              </Link>
            </div>
          </div>

          <div className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5 space-y-2">
              <Cog className="h-6 w-6 text-blue-700" />
              <h2 className="text-base font-bold text-slate-900">
                Finish Machining &amp; INPIR
              </h2>
              <p className="text-sm text-slate-600">
                Suction, Discharge, Volute, Stage Casings, and Bearing Housings on VTL, VMC, and
                horizontal boring setups with 1st-piece operator sign-off.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5 space-y-2">
              <FileCheck2 className="h-6 w-6 text-teal-700" />
              <h2 className="text-base font-bold text-slate-900">
                PDI, Hydro &amp; LPT QA
              </h2>
              <p className="text-sm text-slate-600">
                4-piece lot PDI reports (JAI/IR/019 &amp; JAI/IR/023), Hydrostatic testing
                (JAI/HT/001), and Level-II LPT NDT certification (JAI/DP/001).
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5 space-y-2">
              <ShieldCheck className="h-6 w-6 text-amber-700" />
              <h2 className="text-base font-bold text-slate-900">
                Dual-Track Traceability
              </h2>
              <p className="text-sm text-slate-600">
                Dedicated KSB Direct OEM and JSONS Foundry-Mediated workflows with Heat Code &amp;
                Job Sr. No. tracking through Delivery Challans and Tax Invoices.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50 py-5">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            <span>M/s Jai Engineering &amp; Repairing Works · GSTIN: 27AAPFJ7138K1ZQ</span>
          </div>
          <div>Website Landing Page · ERP hosted at /dashboard</div>
        </div>
      </footer>
    </div>
  );
}
