"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { ComponentParamRow } from "@/lib/dal/operations";

export interface InwardRegisterMeta {
  company: string;
  plant: string;
  raw_code: string;
  rt_no: string;
  po_no: string;
  po_date: string;
  description: string;
  size: string;
  ksb_despatch_month: string;
  dn_size: string;
  flange_details: string;
  drawing_no: string;
  sub_machining_drg: string;
  connection_drilling: string;
  in_code: string;
  material: string;
  taper_size: string;
  no_of_holes: string;
  drill_dist: string;
  quality_class: string;
  rate: string;
  priority: string;
  wear_ring_size: string;
  wr_availability: string;
  wr_in_code: string;
  hg_no_of_holes: string;
  hg_bore_dia: string;
  throttle_fitment: string;
  throttle_availability: string;
  throttle_in_code: string;
  status: string;
  remark: string;
}

export function buildInitialRegisterMeta(src: {
  company?: string | null;
  plant?: string | null;
  rawCode?: string | null;
  poNo?: string | null;
  poDate?: string | null;
  description?: string | null;
  size?: string | null;
  despatchMonth?: string | null;
  flangeDetails?: string | null;
  drawingNo?: string | null;
  drawingRev?: string | null;
  subMachiningDrg?: string | null;
  connectionDrilling?: string[] | null;
  inCode?: string | null;
  material?: string | null;
  taperSize?: string | null;
  noOfHoles?: number | null;
  drillDist?: number | null;
  qualityClass?: string | null;
  rate?: number | null;
  priority?: string | null;
  requiresWr?: boolean | null;
  wrSize?: string | null;
  wrInCode?: string | null;
  requiresThrottle?: boolean | null;
  throttleSpec?: string | null;
  throttleInCode?: string | null;
  hgNoOfHoles?: number | null;
  hgBoreDia?: string | null;
  deliveryDate?: string | null;
  params?: ComponentParamRow[] | null;
  remark?: string | null;
}): InwardRegisterMeta {
  const drg = [src.drawingNo, src.drawingRev].filter(Boolean).join(" ");
  const plist = src.params ?? [];
  const findParamSpec = (re: RegExp) => {
    const p = plist.find((x) => re.test(x.param_name));
    if (!p) return "";
    if (p.spec_text) return p.spec_text;
    if (p.nominal_value != null) return String(p.nominal_value);
    const cleaned = p.param_name.replace(re, "").replace(/^[\s.:-]+/, "").trim();
    return cleaned || p.param_name;
  };
  const wrFromParam = findParamSpec(/wear\s*ring(\s*id|\s*bore|\s*size)?/i);
  const throttleFromParam = findParamSpec(/thrott?le(\s*bush|\s*fitment|\s*bore)?/i);
  const hgHolesFromParam = findParamSpec(/no\.?\s*of\s*holes?/i);
  const hgBoreFromParam = findParamSpec(/bore\s*dia\.?/i);
  const taperFromParam = findParamSpec(/taper(\s*size)?/i);
  const drillDistFromParam = findParamSpec(/drill\s*dist(?:ance)?/i);
  const despatchMonth =
    src.despatchMonth ||
    (src.deliveryDate ? src.deliveryDate.slice(0, 7) : "");

  return {
    company: src.company ?? "",
    plant: src.plant ?? "",
    raw_code: src.rawCode ?? "",
    rt_no: "",
    po_no: src.poNo ?? "",
    po_date: src.poDate ?? "",
    description: src.description ?? "",
    size: src.size ?? "",
    ksb_despatch_month: despatchMonth,
    dn_size: "",
    flange_details: src.flangeDetails ?? "",
    drawing_no: drg,
    sub_machining_drg: src.subMachiningDrg ?? "",
    connection_drilling: (src.connectionDrilling ?? []).join(", "),
    in_code: src.inCode ?? "",
    material: src.material ?? "",
    taper_size: src.taperSize || taperFromParam,
    no_of_holes: src.noOfHoles != null ? String(src.noOfHoles) : "",
    drill_dist: src.drillDist != null ? String(src.drillDist) : drillDistFromParam,
    quality_class: src.qualityClass ?? "",
    rate: src.rate != null ? String(src.rate) : "",
    priority: src.priority ?? "NORMAL",
    wear_ring_size: src.wrSize || wrFromParam,
    wr_availability: src.requiresWr || wrFromParam ? "AVL" : "NA",
    wr_in_code: src.wrInCode ?? "",
    hg_no_of_holes: src.hgNoOfHoles != null ? String(src.hgNoOfHoles) : hgHolesFromParam,
    hg_bore_dia: src.hgBoreDia || hgBoreFromParam,
    throttle_fitment: src.throttleSpec || throttleFromParam,
    throttle_availability: src.requiresThrottle || throttleFromParam ? "AVL" : "NA",
    throttle_in_code: src.throttleInCode ?? "",
    status: "INWARD",
    remark: src.remark ?? "",
  };
}

const FIELDS: { key: keyof InwardRegisterMeta; label: string; placeholder?: string }[] = [
  { key: "company", label: "Company" },
  { key: "plant", label: "Plant" },
  { key: "raw_code", label: "Raw Code" },
  { key: "rt_no", label: "RT No.", placeholder: "NA / Foundry RT" },
  { key: "po_no", label: "PO No." },
  { key: "po_date", label: "PO Date" },
  { key: "description", label: "Description" },
  { key: "size", label: "Size" },
  { key: "ksb_despatch_month", label: "KSB Despatch Month" },
  { key: "dn_size", label: "DN Size", placeholder: "e.g. 100" },
  { key: "flange_details", label: "Flange Details" },
  { key: "drawing_no", label: "Drawing No." },
  { key: "sub_machining_drg", label: "Sub Machining / Addl. Exe. Drg" },
  { key: "connection_drilling", label: "Connection Drilling (Volute)" },
  { key: "in_code", label: "IN Code" },
  { key: "material", label: "Material" },
  { key: "taper_size", label: "Taper Size (STGC)" },
  { key: "no_of_holes", label: "No. of Holes (STGC)" },
  { key: "drill_dist", label: "Drill Dist (STGC)" },
  { key: "quality_class", label: "Class" },
  { key: "rate", label: "Rate (INR)" },
  { key: "priority", label: "Priority" },
  { key: "wear_ring_size", label: "Wear Ring Size" },
  { key: "wr_availability", label: "WR Availability", placeholder: "AVL / NA" },
  { key: "wr_in_code", label: "WR IN Code" },
  { key: "hg_no_of_holes", label: "No. of Holes for HG" },
  { key: "hg_bore_dia", label: "Bore Dia for HG" },
  { key: "throttle_fitment", label: "Throttle Fitment (Volute)" },
  { key: "throttle_availability", label: "Throttle Availability", placeholder: "AVL / NA" },
  { key: "throttle_in_code", label: "Throttle IN Code" },
  { key: "status", label: "Status", placeholder: "INWARD / DISP" },
  { key: "remark", label: "Remark" },
];

export function InwardRegisterFields({
  value,
  onChange,
}: {
  value: InwardRegisterMeta;
  onChange: (next: InwardRegisterMeta) => void;
}) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5 text-xs">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between text-left font-semibold text-slate-800"
      >
        <span>
          Common Inward Register Fields (Auto-filled from PO &amp; Component Master)
        </span>
        {expanded ? (
          <ChevronUp className="h-4 w-4 text-slate-500" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-500" />
        )}
      </button>

      {expanded && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
          {FIELDS.map((f) => (
            <div key={f.key}>
              <label className="block text-[10px] font-medium text-slate-600 mb-0.5 truncate">
                {f.label}
              </label>
              <input
                value={value[f.key]}
                onChange={(e) => onChange({ ...value, [f.key]: e.target.value })}
                placeholder={f.placeholder ?? ""}
                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
