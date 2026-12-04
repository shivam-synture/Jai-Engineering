"use client";

import Link from "next/link";
import { CheckCircle2, ArrowRight } from "lucide-react";

export type CustomerTrack = "ALL" | "KSB" | "JSONS";

interface StepDef {
  step: number;
  label: string;
  docRef: string;
  href: string;
}

const KSB_STEPS: StepDef[] = [
  { step: 1, label: "KSB PO & Inward", docRef: "KSB PO / JAI/ST/008", href: "/dashboard/orders?track=KSB" },
  { step: 2, label: "1st Piece INPIR", docRef: "JAI/INPIR/028", href: "/dashboard/production?track=KSB" },
  { step: 3, label: "PDI Report", docRef: "JAI/IR/019 (4-Pc Lot)", href: "/dashboard/quality?track=KSB" },
  { step: 4, label: "Hydro Test Cert", docRef: "JAI/HT/001 (25.5 kg/cm²)", href: "/dashboard/quality?track=KSB" },
  { step: 5, label: "Delivery Challan", docRef: "26/NNN & NB Return", href: "/dashboard/dispatch?track=KSB" },
  { step: 6, label: "Tax Invoice", docRef: "26-27/NNN (HSN 9988)", href: "/dashboard/dispatch?track=KSB" },
];

const JSONS_STEPS: StepDef[] = [
  { step: 1, label: "KSB PO + JSONS DC", docRef: "JF/F/1506 / JAI/ST/008A", href: "/dashboard/orders?track=JSONS" },
  { step: 2, label: "1st Piece INPIR", docRef: "JAI/INPIR/036", href: "/dashboard/production?track=JSONS" },
  { step: 3, label: "PDI Report", docRef: "JAI/IR/023 (No Hydro)", href: "/dashboard/quality?track=JSONS" },
  { step: 4, label: "LPT Certificate", docRef: "JAI/DP/001 (QN 1110005)", href: "/dashboard/quality?track=JSONS" },
  { step: 5, label: "Delivery Challan", docRef: "Dual PO + PC + Heat", href: "/dashboard/dispatch?track=JSONS" },
  { step: 6, label: "Tax Invoice", docRef: "Dual PO (JSONS + KSB)", href: "/dashboard/dispatch?track=JSONS" },
];

export function ProcessTrackBar({
  track,
  onTrackChange,
  activeStep,
}: {
  track: CustomerTrack;
  onTrackChange: (t: CustomerTrack) => void;
  activeStep: number;
}) {
  const steps = track === "JSONS" ? JSONS_STEPS : KSB_STEPS;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <span>Process Track:</span>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => onTrackChange("ALL")}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                track === "ALL"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              All Customers
            </button>
            <button
              type="button"
              onClick={() => onTrackChange("KSB")}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                track === "KSB"
                  ? "bg-blue-700 text-white shadow-sm"
                  : "text-blue-700 hover:bg-blue-50"
              }`}
            >
              KSB (Shirwal / Chinchwad)
            </button>
            <button
              type="button"
              onClick={() => onTrackChange("JSONS")}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                track === "JSONS"
                  ? "bg-amber-600 text-white shadow-sm"
                  : "text-amber-700 hover:bg-amber-50"
              }`}
            >
              JSONS Foundry (Dual PO + LPT)
            </button>
          </div>
        </div>
        <div className="text-[11px] text-slate-500">
          {track === "JSONS"
            ? "JSONS Flow: KSB PO + JSONS DC (JF/F/1506) → INPIR/036 → PDI (JAI/IR/023) → LPT (JAI/DP/001) → Dual-PO Challan & Invoice"
            : track === "KSB"
              ? "KSB Flow: KSB PO → INPIR/028 → PDI (JAI/IR/019) → Hydro Test (JAI/HT/001) → Challan (OK/Crack) & Invoice"
              : "Showing both KSB (Direct OEM + Hydro) and JSONS (Foundry DC + LPT) tracks"}
        </div>
      </div>

      {track !== "ALL" && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {steps.map((s, idx) => {
            const isCurrent = s.step === activeStep;
            const isPast = s.step < activeStep;
            const activeColors =
              track === "JSONS"
                ? "border-amber-500 bg-amber-50 text-amber-950"
                : "border-blue-600 bg-blue-50 text-blue-950";
            return (
              <div key={s.step} className="flex items-center gap-1.5 shrink-0">
                <Link
                  href={s.href}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                    isCurrent
                      ? `${activeColors} font-semibold shadow-sm`
                      : isPast
                        ? "border-emerald-200 bg-emerald-50/60 text-emerald-900 hover:bg-emerald-50"
                        : "border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {isPast ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                        isCurrent
                          ? track === "JSONS"
                            ? "bg-amber-600 text-white"
                            : "bg-blue-700 text-white"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {s.step}
                    </span>
                  )}
                  <div>
                    <div className="leading-tight">{s.label}</div>
                    <div className="text-[10px] font-mono opacity-75">{s.docRef}</div>
                  </div>
                </Link>
                {idx < steps.length - 1 && (
                  <ArrowRight className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
