import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { listCustomers } from "@/lib/dal/customers";
import { getOperationalSummary } from "@/lib/dal/operations";
import {
  ArrowRight,
  Building2,
  ClipboardList,
  Cog,
  FileCheck2,
  Layers,
  Truck,
} from "lucide-react";

async function DashboardOverviewContent() {
  await connection();
  const [{ customers, source }, ops] = await Promise.all([
    listCustomers(),
    getOperationalSummary({
      includeCounts: true,
      includeBalances: true,
      includeLineDetails: false,
      includeInstruments: false,
      includeInwardBatches: false,
      includePieces: false,
    }),
  ]);

  const directCount = customers.filter((c) => c.flow_type === "DIRECT").length;
  const foundryCount = customers.filter((c) => c.flow_type === "FOUNDRY_MEDIATED").length;

  const ksbLines = ops.poBalances.filter((r) => r.flow_type === "DIRECT");
  const jsonsLines = ops.poBalances.filter((r) => r.flow_type === "FOUNDRY_MEDIATED");
  const ksbBalAtJai = ksbLines.reduce((a, r) => a + (r.bal_qty_at_jai || 0), 0);
  const ksbWipInr = ksbLines.reduce((a, r) => a + Number(r.wip_amount_inr || 0), 0);
  const jsonsBalAtJai = jsonsLines.reduce((a, r) => a + (r.bal_qty_at_jai || 0), 0);
  const jsonsBalPending = jsonsLines.reduce((a, r) => a + (r.bal_qty_from_foundry || 0), 0);
  const jsonsWipInr = jsonsLines.reduce((a, r) => a + Number(r.wip_amount_inr || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Operations &amp; Catalog Control Center
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            End-to-end job-work workflow for KSB Shirwal, KSB Chinchwad, JSONS Foundry &amp; Maind Flow Controls.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/customers?new=1"
            className="inline-flex items-center gap-1.5 rounded-md bg-white border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Building2 className="h-4 w-4 text-blue-600" />
            Add Customer
          </Link>
          <Link
            href="/dashboard/components?new=1"
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Layers className="h-4 w-4" />
            Add Component
          </Link>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          href="/dashboard/customers"
          className="rounded-lg bg-white border border-slate-200 p-4 hover:border-blue-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>ACTIVE CUSTOMERS &amp; FOUNDRIES</span>
            <Building2 className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 num">
            {customers.length}
          </div>
          <div className="mt-1 text-xs text-slate-600">
            <span className="text-blue-700 font-medium">{directCount} Direct</span> ·{" "}
            <span className="text-amber-700 font-medium">{foundryCount} Foundry-Mediated</span>
          </div>
        </Link>

        <Link
          href="/dashboard/components"
          className="rounded-lg bg-white border border-slate-200 p-4 hover:border-blue-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>PDI 2026-2027 CATALOG</span>
            <Layers className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 num">
            {ops.counts.components}
          </div>
          <div className="mt-1 text-xs text-slate-600">
            12 Categories · Multi-Material &amp; Inspection Specs
          </div>
        </Link>

        <Link
          href="/dashboard/orders"
          className="rounded-lg bg-white border border-slate-200 p-4 hover:border-blue-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>CASTINGS AT JAI (WIP)</span>
            <ClipboardList className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 num">
            {ops.counts.balQtyAtJai} NOS
          </div>
          <div className="mt-1 text-xs text-slate-600">
            {source === "supabase"
              ? `${ops.counts.balFromFoundry} Pending from Foundry`
              : "Live qty syncs once Supabase POs are logged"}
          </div>
        </Link>

        <Link
          href="/dashboard/orders"
          className="rounded-lg bg-white border border-slate-200 p-4 hover:border-blue-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>WIP VALUATION (INR)</span>
            <Truck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 num">
            ₹{ops.counts.wipValueInr.toLocaleString("en-IN")}
          </div>
          <div className="mt-1 text-xs text-slate-600">
            Open PO Lines: {ops.counts.openPoLines}
          </div>
        </Link>
      </div>

      {/* Separate KSB vs JSONS Process Tracks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-lg border border-blue-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="inline-flex rounded bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                KSB TRACK · DIRECT OEM (SHIRWAL &amp; CHINCHWAD)
              </span>
              <h2 className="text-base font-bold text-slate-900 mt-1">
                KSB 6-Step Flow (JAI/ST/008 + Hydro)
              </h2>
            </div>
            <Link
              href="/dashboard/orders?track=KSB"
              className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              Open KSB Track
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs bg-blue-50/50 rounded-md p-2.5 border border-blue-100">
            <div>
              <div className="text-slate-500">PO Lines</div>
              <div className="font-bold text-slate-900 num">{ksbLines.length}</div>
            </div>
            <div>
              <div className="text-slate-500">Bal @ Jai</div>
              <div className="font-bold text-blue-800 num">{ksbBalAtJai} NOS</div>
            </div>
            <div>
              <div className="text-slate-500">WIP Value</div>
              <div className="font-bold text-slate-900 num">₹{ksbWipInr.toLocaleString("en-IN")}</div>
            </div>
          </div>
          <div className="text-[11px] text-slate-600 flex flex-wrap gap-1.5">
            <Link href="/dashboard/orders?track=KSB" className="underline hover:text-blue-700">1. KSB PO</Link> →
            <Link href="/dashboard/production?track=KSB" className="underline hover:text-blue-700">2. JAI/INPIR/028</Link> →
            <Link href="/dashboard/quality?track=KSB" className="underline hover:text-blue-700">3. PDI (JAI/IR/019)</Link> →
            <Link href="/dashboard/quality?track=KSB" className="underline hover:text-blue-700">4. Hydro (JAI/HT/001)</Link> →
            <Link href="/dashboard/dispatch?track=KSB" className="underline hover:text-blue-700">5. Challan (OK/Crack/NB)</Link> →
            <Link href="/dashboard/dispatch?track=KSB" className="underline hover:text-blue-700">6. Tax Invoice</Link>
          </div>
        </div>

        <div className="rounded-lg border border-amber-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="inline-flex rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                JSONS TRACK · FOUNDRY-MEDIATED (KUPWAD / SANGLI)
              </span>
              <h2 className="text-base font-bold text-slate-900 mt-1">
                JSONS 6-Step Flow (JF/F/1506 + LPT)
              </h2>
            </div>
            <Link
              href="/dashboard/orders?track=JSONS"
              className="rounded-md bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
            >
              Open JSONS Track
            </Link>
          </div>
          <div className="grid grid-cols-4 gap-2 text-xs bg-amber-50/50 rounded-md p-2.5 border border-amber-100">
            <div>
              <div className="text-slate-500">PO Lines</div>
              <div className="font-bold text-slate-900 num">{jsonsLines.length}</div>
            </div>
            <div>
              <div className="text-slate-500">Bal @ Jai</div>
              <div className="font-bold text-amber-800 num">{jsonsBalAtJai} NOS</div>
            </div>
            <div>
              <div className="text-slate-500">Bal @ JSONS</div>
              <div className="font-bold text-orange-700 num">{jsonsBalPending} NOS</div>
            </div>
            <div>
              <div className="text-slate-500">WIP Value</div>
              <div className="font-bold text-slate-900 num">₹{jsonsWipInr.toLocaleString("en-IN")}</div>
            </div>
          </div>
          <div className="text-[11px] text-slate-600 flex flex-wrap gap-1.5">
            <Link href="/dashboard/orders?track=JSONS" className="underline hover:text-amber-700">1. KSB PO + JSONS DC</Link> →
            <Link href="/dashboard/production?track=JSONS" className="underline hover:text-amber-700">2. JAI/INPIR/036</Link> →
            <Link href="/dashboard/quality?track=JSONS" className="underline hover:text-amber-700">3. PDI (JAI/IR/023)</Link> →
            <Link href="/dashboard/quality?track=JSONS" className="underline hover:text-amber-700">4. LPT (JAI/DP/001)</Link> →
            <Link href="/dashboard/dispatch?track=JSONS" className="underline hover:text-amber-700">5. Dual-PO Challan</Link> →
            <Link href="/dashboard/dispatch?track=JSONS" className="underline hover:text-amber-700">6. Dual-PO Invoice</Link>
          </div>
        </div>
      </div>

      {/* End-to-End Flow Navigation Cards */}
      <div className="rounded-lg bg-white border border-slate-200 p-5">
        <h2 className="text-base font-semibold text-slate-900">
          Job-Work Workflow Steps
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Start with Customer &amp; Component Masters, then run daily PO, Machining, QC, and Dispatch operations.
        </p>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            {
              step: "Step 1",
              title: "Customer Companies & Foundries",
              desc: "Manage KSB Shirwal, KSB Chinchwad, JSONS Foundry & Maind Flow Controls with contacts, GSTIN & flow type.",
              href: "/dashboard/customers",
              badge: "bg-blue-50 text-blue-700 border-blue-200",
              icon: Building2,
            },
            {
              step: "Step 2",
              title: "Product & Component Catalog",
              desc: "Single & bulk CRUD for all PDI 2026-2027 drawings, materials, IN codes, Hydro pressures & tolerances.",
              href: "/dashboard/components",
              badge: "bg-teal-50 text-teal-700 border-teal-200",
              icon: Layers,
            },
            {
              step: "Step 3",
              title: "PO & Inward Dual-Balance",
              desc: "Direct KSB POs (JAI/ST/008) & Foundry 3-Party multi-batch receipts (JAI/ST/008A).",
              href: "/dashboard/orders",
              badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
              icon: ClipboardList,
            },
            {
              step: "Step 4",
              title: "Shop Floor, Kits & Rework",
              desc: "Track WR/Throttle availability, Stage Taper/Drill execution, split flange holds & repair-weld cycles.",
              href: "/dashboard/production",
              badge: "bg-amber-50 text-amber-800 border-amber-200",
              icon: Cog,
            },
            {
              step: "Step 5",
              title: "QC: INPIR, PDI, Hydro & LPT",
              desc: "Inspection matrices, Hydro Test (JAI/HT/001), LPT (JAI/DP/001) & NABL calibration locks (JAI/CAL/001).",
              href: "/dashboard/quality",
              badge: "bg-cyan-50 text-cyan-800 border-cyan-200",
              icon: FileCheck2,
            },
            {
              step: "Step 6",
              title: "Delivery & NB Return Challans",
              desc: "Consolidate multi-PO/multi-Heat finished castings onto FY Challans (26/NNN or NB-26/NNN).",
              href: "/dashboard/dispatch",
              badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
              icon: Truck,
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                className="group rounded-lg border border-slate-200 p-4 hover:border-blue-400 hover:bg-slate-50/60 transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold border ${card.badge}`}
                    >
                      {card.step}
                    </span>
                    <Icon className="h-4 w-4 text-slate-400 group-hover:text-blue-600" />
                  </div>
                  <h3 className="mt-2.5 text-sm font-semibold text-slate-900">
                    {card.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {card.desc}
                  </p>
                </div>
                <div className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-blue-600">
                  Open module <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-8 w-64 rounded bg-slate-200 animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 rounded-lg bg-slate-200 animate-pulse" />
            ))}
          </div>
        </div>
      }
    >
      <DashboardOverviewContent />
    </Suspense>
  );
}
