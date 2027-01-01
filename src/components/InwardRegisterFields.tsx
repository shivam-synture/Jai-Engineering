"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { ComponentParamRow } from "@/lib/dal/operations";
import { detectComponentFamily } from "@/lib/utils/inward-register-export";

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
  execution_formula_note: string;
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
  executionFormulaNote?: string | null;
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
  const { isVolute, isStage, isHg } = detectComponentFamily(src.description);
  const wrFromParam = findParamSpec(/wear\s*ring(\s*id|\s*bore|\s*size)?/i);
  const throttleFromParam = isVolute
    ? findParamSpec(/thrott?le(\s*bush|\s*fitment|\s*bore)?/i)
    : "";
  const hgHolesFromParam = isHg ? findParamSpec(/no\.?\s*of\s*holes?/i) : "";
  const hgBoreFromParam = isHg ? findParamSpec(/bore\s*dia\.?/i) : "";
  const taperFromParam = isStage ? findParamSpec(/taper(\s*size)?/i) : "";
  const drillDistFromParam = isStage ? findParamSpec(/drill\s*dist(?:ance)?/i) : "";
  const despatchMonth =
    src.despatchMonth ||
    (src.deliveryDate ? src.deliveryDate.slice(0, 7) : "");

  const hasWr = Boolean(src.requiresWr || src.wrSize || wrFromParam || src.wrInCode);
  const hasThrottle = Boolean(
    isVolute && (src.requiresThrottle || src.throttleSpec || throttleFromParam || src.throttleInCode)
  );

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
    execution_formula_note: src.executionFormulaNote ?? "",
    connection_drilling: isVolute ? (src.connectionDrilling ?? []).join(", ") : "",
    in_code: src.inCode ?? "",
    material: src.material ?? "",
    taper_size: isStage ? src.taperSize || taperFromParam : "",
    no_of_holes: isStage && src.noOfHoles != null ? String(src.noOfHoles) : "",
    drill_dist:
      isStage ? (src.drillDist != null ? String(src.drillDist) : drillDistFromParam) : "",
    quality_class: src.qualityClass ?? "",
    rate: src.rate != null ? String(src.rate) : "",
    priority: "",
    wear_ring_size: hasWr ? src.wrSize || wrFromParam : "",
    wr_availability: hasWr ? "AVL" : "",
    wr_in_code: hasWr ? src.wrInCode ?? "" : "",
    hg_no_of_holes:
      isHg ? (src.hgNoOfHoles != null ? String(src.hgNoOfHoles) : hgHolesFromParam) : "",
    hg_bore_dia: isHg ? src.hgBoreDia || hgBoreFromParam : "",
    throttle_fitment: hasThrottle ? src.throttleSpec || throttleFromParam : "",
    throttle_availability: hasThrottle ? "AVL" : "",
    throttle_in_code: hasThrottle ? src.throttleInCode ?? "" : "",
    status: "INWARD",
    remark: src.remark ?? "",
  };
}

type FieldGroup = "CORE" | "VOLUTE" | "STAGE" | "HG" | "WR" | "THROTTLE";

const FIELDS: {
  key: keyof InwardRegisterMeta;
  label: string;
  group: FieldGroup;
  placeholder?: string;
}[] = [
  { key: "company", label: "Company", group: "CORE" },
  { key: "plant", label: "Plant", group: "CORE" },
  { key: "raw_code", label: "Raw Code", group: "CORE" },
  { key: "rt_no", label: "RT No.", group: "CORE", placeholder: "Foundry RT Ref" },
  { key: "po_no", label: "PO No.", group: "CORE" },
  { key: "po_date", label: "PO Date", group: "CORE" },
  { key: "description", label: "Description", group: "CORE" },
  { key: "size", label: "Size", group: "CORE" },
  { key: "ksb_despatch_month", label: "KSB Despatch Month", group: "CORE" },
  { key: "dn_size", label: "DN Size", group: "CORE", placeholder: "e.g. 100" },
  { key: "flange_details", label: "Flange Details", group: "CORE" },
  { key: "drawing_no", label: "Drawing No.", group: "CORE" },
  { key: "sub_machining_drg", label: "Sub Machining / Addl. Exe. Drg", group: "CORE" },
  { key: "execution_formula_note", label: "Composite Execution Formula / Drawing Notes", group: "CORE" },
  { key: "in_code", label: "IN Code", group: "CORE" },
  { key: "material", label: "Material", group: "CORE" },
  { key: "quality_class", label: "Class", group: "CORE" },
  { key: "rate", label: "Rate (INR)", group: "CORE" },
  { key: "connection_drilling", label: "Connection Drilling (Volute)", group: "VOLUTE" },
  { key: "taper_size", label: "Taper Size (STGC)", group: "STAGE" },
  { key: "no_of_holes", label: "No. of Holes (STGC)", group: "STAGE" },
  { key: "drill_dist", label: "Drill Dist (STGC)", group: "STAGE" },
  { key: "wear_ring_size", label: "Wear Ring Size", group: "WR" },
  { key: "wr_availability", label: "WR Availability", group: "WR", placeholder: "AVL" },
  { key: "wr_in_code", label: "WR IN Code", group: "WR" },
  { key: "hg_no_of_holes", label: "No. of Holes for HG", group: "HG" },
  { key: "hg_bore_dia", label: "Bore Dia for HG", group: "HG" },
  { key: "throttle_fitment", label: "Throttle Fitment (Volute)", group: "THROTTLE" },
  { key: "throttle_availability", label: "Throttle Availability", group: "THROTTLE", placeholder: "AVL" },
  { key: "throttle_in_code", label: "Throttle IN Code", group: "THROTTLE" },
  { key: "status", label: "Status", group: "CORE", placeholder: "INWARD / DISP" },
  { key: "remark", label: "Remark", group: "CORE" },
];

export function InwardRegisterFields({
  value,
  onChange,
}: {
  value: InwardRegisterMeta;
  onChange: (next: InwardRegisterMeta) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const [showAllGroups, setShowAllGroups] = useState(false);

  const { isVolute, isStage, isHg } = detectComponentFamily(value.description);
  const hasWrValues = Boolean(value.wear_ring_size || value.wr_availability || value.wr_in_code);
  const hasThrottleValues = Boolean(
    value.throttle_fitment || value.throttle_availability || value.throttle_in_code
  );

  const visibleFields = showAllGroups
    ? FIELDS
    : FIELDS.filter((f) => {
        if (f.group === "CORE") return true;
        if (f.group === "VOLUTE") return isVolute || Boolean(value.connection_drilling);
        if (f.group === "THROTTLE") return isVolute || hasThrottleValues;
        if (f.group === "STAGE")
          return isStage || Boolean(value.taper_size || value.no_of_holes || value.drill_dist);
        if (f.group === "HG")
          return isHg || Boolean(value.hg_no_of_holes || value.hg_bore_dia);
        if (f.group === "WR") return isVolute || hasWrValues;
        return true;
      });

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex-1 flex items-center justify-between text-left font-semibold text-slate-800"
        >
          <span>
            Common Inward Register Fields (Related fields auto-filled from PO &amp; Catalog)
          </span>
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-slate-500" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-500" />
          )}
        </button>
        {expanded && (
          <button
            type="button"
            onClick={() => setShowAllGroups((v) => !v)}
            className="text-[11px] font-medium text-blue-700 hover:underline shrink-0"
          >
            {showAllGroups ? "Show related only" : "Show all groups"}
          </button>
        )}
      </div>

      {expanded && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
          {visibleFields.map((f) => (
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
