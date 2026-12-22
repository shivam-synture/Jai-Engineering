"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createComponentAction,
  updateComponentAction,
} from "@/lib/actions/components";
import type {
  ComponentCategory,
  ComponentRecord,
  Customer,
  ParamFeatureGroup,
  StageExecutionType,
} from "@/types/erp";
import type { MasterLookupRow } from "@/lib/dal/masters";
import { CheckCircle2, Layers, Plus, Trash2, X } from "lucide-react";

interface VariantDraft {
  variant_label: string;
  material_grade: string;
  quality_class: string;
  in_code: string;
  raw_code: string;
  pattern_code: string;
  flange_standard: string;
  hydro_pressure_kgcm2: string;
  job_work_rate_inr: string;
  is_active: boolean;
}

interface ParamDraft {
  seq_no: number;
  param_name: string;
  feature_group: ParamFeatureGroup;
  nominal_value: string;
  tol_plus: string;
  tol_minus: string;
  fit_class: string;
  spec_text: string;
  instrument_code: string;
  applies_to_first_piece: boolean;
  applies_to_pdi: boolean;
}

const INSTRUMENTS = [
  "",
  "VC",
  "DV",
  "GAUGE",
  "DG",
  "TPG",
  "IC",
  "IM",
  "OM",
  "BG",
  "MM",
  "HG",
  "VD",
  "VERNIER",
  "DIAL GAUGE",
  "THREAD GAUGE",
  "SNAP GAUGE",
  "PLUG GAUGE",
  "SLIP GAUGE",
  "VISUAL",
  "SR",
  "SP",
];
const CONN_OPTIONS = ["A", "A+B", "A+D", "A+E", "A+B+D", "A+B+E", "A+B+C+D", "IV"];

function isVisualParam(p: Pick<ParamDraft, "param_name">) {
  return /visual/i.test(p.param_name || "");
}

function orderParamsWithVisualLast(list: ParamDraft[]): ParamDraft[] {
  const regular = list.filter((p) => !isVisualParam(p));
  const visual = list.filter((p) => isVisualParam(p));
  return [...regular, ...visual].map((p, idx) => ({ ...p, seq_no: idx + 1 }));
}

export function ComponentFormModal({
  mode,
  initialComponent,
  categories,
  customers,
  flangeStandards = [],
  source,
  onClose,
}: {
  mode: "create" | "edit" | "clone";
  initialComponent: ComponentRecord | null;
  categories: ComponentCategory[];
  customers: Customer[];
  flangeStandards?: MasterLookupRow[];
  source: "supabase" | "preview";
  onClose: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [tab, setTab] = useState<"specs" | "variants" | "execution" | "params">("specs");
  const [err, setErr] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [customConnCode, setCustomConnCode] = useState("");

  const [form, setForm] = useState({
    catalog_code:
      mode === "clone" && initialComponent
        ? `${initialComponent.catalog_code}-COPY`
        : initialComponent?.catalog_code ?? "",
    category_id: initialComponent?.category_id ?? categories[0]?.id ?? 1,
    pump_series: initialComponent?.pump_series ?? "HDA",
    name:
      mode === "clone" && initialComponent
        ? `${initialComponent.name} (Copy)`
        : initialComponent?.name ?? "",
    size_label: initialComponent?.size_label ?? "",
    is_multi_size: initialComponent?.is_multi_size ?? false,
    applicable_sizes_text: (initialComponent?.applicable_sizes ?? []).join(", "),
    base_drawing_no: initialComponent?.base_drawing_no ?? "",
    drawing_rev: initialComponent?.drawing_rev ?? "",
    execution_drawing_no: initialComponent?.execution_drawing_no ?? "",
    execution_formula_note: initialComponent?.execution_formula_note ?? "",
    pdi_format_code: initialComponent?.pdi_format_code ?? "JAI/IR/021",
    inpir_format_code: initialComponent?.inpir_format_code ?? "",
    primary_customer_id: initialComponent?.primary_customer_id ?? "",
    default_quality_class: initialComponent?.default_quality_class ?? "CL2B",
    requires_hydro: initialComponent?.requires_hydro ?? false,
    requires_lpt: initialComponent?.requires_lpt ?? false,
    hydro_test_plan: initialComponent?.hydro_test_plan ?? "QN 10439 & IT 02176 C REV. 4",
    hydro_hold_minutes: initialComponent?.hydro_hold_minutes ?? 30,
    lpt_procedure: initialComponent?.lpt_procedure ?? "QN 1110005",
    requires_wr: initialComponent?.requires_wr ?? false,
    wr_size_spec: initialComponent?.wr_size_spec ?? "",
    wr_in_code: initialComponent?.wr_in_code ?? "",
    requires_throttle: initialComponent?.requires_throttle ?? false,
    throttle_spec: initialComponent?.throttle_spec ?? "",
    throttle_in_code: initialComponent?.throttle_in_code ?? "",
    hg_no_of_holes:
      initialComponent?.hg_no_of_holes != null ? String(initialComponent.hg_no_of_holes) : "",
    hg_bore_dia: initialComponent?.hg_bore_dia ?? "",
    connection_drilling_opts: initialComponent?.connection_drilling_opts ?? ([] as string[]),
    stage_execution_type: (initialComponent?.stage_execution_type ?? "NONE") as StageExecutionType,
    stage_taper_spec: initialComponent?.stage_taper_spec ?? "",
    stage_drill_holes: initialComponent?.stage_drill_holes ? String(initialComponent.stage_drill_holes) : "",
    stage_drill_dist_mm: initialComponent?.stage_drill_dist_mm ? String(initialComponent.stage_drill_dist_mm) : "",
    notes: initialComponent?.notes ?? "",
  });

  const [variants, setVariants] = useState<VariantDraft[]>(
    initialComponent?.variants?.length
      ? initialComponent.variants.map((v) => ({
        variant_label: v.variant_label ?? "",
        material_grade: v.material_grade,
        quality_class: v.quality_class ?? "CL2B",
        in_code: v.in_code ?? "",
        raw_code: v.raw_code ?? "",
        pattern_code: v.pattern_code ?? "",
        flange_standard: v.flange_standard ?? "",
        hydro_pressure_kgcm2: v.hydro_pressure_kgcm2 != null ? String(v.hydro_pressure_kgcm2) : "",
        job_work_rate_inr: String(v.job_work_rate_inr ?? 0),
        is_active: v.is_active,
      }))
      : [
        {
          variant_label: "WCB / ASME 150# RF",
          material_grade: "WCB",
          quality_class: "CL2B",
          in_code: "",
          raw_code: "",
          pattern_code: "",
          flange_standard: "ASME B16.5 CLASS 150 RF",
          hydro_pressure_kgcm2: "",
          job_work_rate_inr: "0",
          is_active: true,
        },
      ]
  );

  const [params, setParams] = useState<ParamDraft[]>(() =>
    initialComponent?.inspection_params?.length
      ? orderParamsWithVisualLast(
          initialComponent.inspection_params
            .slice()
            .sort((a, b) => (a.seq_no ?? 0) - (b.seq_no ?? 0))
            .map((p, idx) => ({
              seq_no: p.seq_no || idx + 1,
              param_name: p.param_name,
              feature_group: p.feature_group,
              nominal_value: p.spec_text || (p.nominal_value != null ? String(p.nominal_value) : ""),
              tol_plus: p.tol_plus != null ? String(p.tol_plus) : "",
              tol_minus: p.tol_minus != null ? String(p.tol_minus) : "",
              fit_class: p.fit_class ?? "",
              spec_text: p.spec_text ?? "",
              instrument_code: p.instrument_code || "VC",
              applies_to_first_piece: p.applies_to_first_piece,
              applies_to_pdi: p.applies_to_pdi,
            }))
        )
      : [
        {
          seq_no: 1,
          param_name: "Visual Inspection",
          feature_group: "VISUAL_NDT",
          nominal_value: "",
          tol_plus: "",
          tol_minus: "",
          fit_class: "",
          spec_text: "",
          instrument_code: "VISUAL",
          applies_to_first_piece: true,
          applies_to_pdi: true,
        },
      ]
  );

  function toggleConnOpt(opt: string) {
    setForm((prev) => {
      const exists = prev.connection_drilling_opts.includes(opt);
      return {
        ...prev,
        connection_drilling_opts: exists
          ? prev.connection_drilling_opts.filter((x) => x !== opt)
          : [...prev.connection_drilling_opts, opt],
      };
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setFieldErrors({});

    const toNumOrNull = (val: string) => {
      const trimmed = val.trim();
      return trimmed === "" ? null : Number(trimmed);
    };

    const parseNominalInput = (raw: string): { nominal_value: number | null; spec_text: string | null } => {
      const trimmed = raw.trim();
      if (!trimmed) return { nominal_value: null, spec_text: null };
      if (/^[+-]?\d+(?:\.\d+)?$/.test(trimmed)) {
        return { nominal_value: Number(trimmed), spec_text: null };
      }
      // For specs like "25 +0.1 -0.1", "125 j6 (+0.014/-0.011)", "210 H6 (+0.029)", "10.2 (+0.1)", "8 nos", "(0.03)"
      const hasNonNumericUnit = /\bnos\b/i.test(trimmed);
      const leadingNum = !hasNonNumericUnit ? trimmed.match(/^(\d+(?:\.\d+)?)\b/) : null;
      return {
        nominal_value: leadingNum ? Number(leadingNum[1]) : null,
        spec_text: trimmed,
      };
    };

    const payload = {
      ...form,
      applicable_sizes: form.applicable_sizes_text
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      stage_drill_holes: toNumOrNull(form.stage_drill_holes),
      stage_drill_dist_mm: toNumOrNull(form.stage_drill_dist_mm),
      hg_no_of_holes: toNumOrNull(form.hg_no_of_holes),
      variants: variants.map((v) => ({
        ...v,
        hydro_pressure_kgcm2: toNumOrNull(v.hydro_pressure_kgcm2),
        job_work_rate_inr: Number(v.job_work_rate_inr || 0),
      })),
      inspection_params: orderParamsWithVisualLast(params).map((p, i) => {
        const parsedNom = parseNominalInput(p.nominal_value);
        return {
          ...p,
          seq_no: i + 1,
          nominal_value: parsedNom.nominal_value,
          spec_text: parsedNom.spec_text ?? (p.spec_text?.trim() || null),
          tol_plus: toNumOrNull(p.tol_plus),
          tol_minus: toNumOrNull(p.tol_minus),
        };
      }),
    };

    startTransition(async () => {
      const res =
        mode === "edit" && initialComponent
          ? await updateComponentAction(initialComponent.id, payload)
          : await createComponentAction(payload);
      if (!res.ok) {
        setErr(res.error || "Failed to save component");
        const fe = res.fieldErrors ?? {};
        setFieldErrors(fe);
        const keys = Object.keys(fe);
        if (keys.includes("variants")) setTab("variants");
        else if (keys.includes("inspection_params")) setTab("params");
        else if (
          keys.some((k) =>
            ["hydro_test_plan", "hydro_hold_minutes", "lpt_procedure", "wr_size_spec", "throttle_spec", "stage_taper_spec", "stage_drill_holes", "stage_drill_dist_mm"].includes(k)
          )
        ) {
          setTab("execution");
        } else if (keys.length > 0) {
          setTab("specs");
        }
        return;
      }
      onClose();
      router.refresh();
    });
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-5xl max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-teal-600" />
            <h2 className="text-lg font-bold text-slate-900">
              {mode === "edit"
                ? `Edit Component: ${initialComponent?.name}`
                : mode === "clone"
                  ? `Clone Component from ${initialComponent?.catalog_code}`
                  : "Create New Product / Component"}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="px-5 pt-2 border-b border-slate-200 flex flex-wrap gap-4 bg-slate-50">
          {[
            { id: "specs", label: "1. Drawing & Master Info" },
            { id: "variants", label: `2. Materials, IN Codes & Rates (${variants.length})` },
            { id: "execution", label: "3. Hydro, LPT, Kits & Execution" },
            { id: "params", label: `4. PDI / First Piece Params (${params.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors ${tab === t.id
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4 flex-1">
          {source === "preview" && (
            <div className="rounded-md bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
              Preview mode: Configure <code className="font-mono">.env.local</code> to enable saving changes to Supabase.
            </div>
          )}
          {err && (
            <div className="rounded-md bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 space-y-1">
              <div className="font-semibold">{err}</div>
              {Object.keys(fieldErrors).length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                  {Object.values(fieldErrors)
                    .flat()
                    .map((msg, i) => (
                      <li key={i}>{msg}</li>
                    ))}
                </ul>
              )}
            </div>
          )}

          {tab === "specs" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Catalog SKU Code *</label>
                  <input
                    required
                    value={form.catalog_code}
                    onChange={(e) => setForm({ ...form, catalog_code: e.target.value.toUpperCase() })}
                    placeholder="SUCT-HDA80-P31487"
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Component Category *</label>
                  <select
                    value={form.category_id}
                    onChange={(e) => {
                      const catId = Number(e.target.value);
                      const cat = categories.find((c) => c.id === catId);
                      setForm({
                        ...form,
                        category_id: catId,
                        pdi_format_code: cat?.default_pdi_format ?? form.pdi_format_code,
                        requires_hydro: cat?.is_pressure_part ?? form.requires_hydro,
                        requires_wr: cat?.supports_wr ?? form.requires_wr,
                        requires_throttle: cat?.supports_throttle ?? form.requires_throttle,
                      });
                    }}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Pump Series *</label>
                  <input
                    required
                    value={form.pump_series}
                    onChange={(e) => setForm({ ...form, pump_series: e.target.value.toUpperCase() })}
                    placeholder="HDA, RPH, WKT, HG3..."
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Component Name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Suction Casing HDA 80"
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Size Label *</label>
                  <input
                    required
                    value={form.size_label}
                    onChange={(e) => setForm({ ...form, size_label: e.target.value })}
                    placeholder="HDA 80 or HDA 65 & 80 or RPH 100-230"
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div className="rounded border border-slate-200 bg-slate-50 p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_multi_size}
                    onChange={(e) => setForm({ ...form, is_multi_size: e.target.checked })}
                  />
                  Multi-Size Shared Drawing (e.g. HDA 65 &amp; 80, HG 1-2)
                </label>
                {form.is_multi_size && (
                  <input
                    type="text"
                    value={form.applicable_sizes_text}
                    onChange={(e) => setForm({ ...form, applicable_sizes_text: e.target.value })}
                    placeholder="Comma-separated sizes: HDA 65, HDA 80"
                    className="flex-1 rounded border border-slate-300 px-3 py-1 text-xs bg-white"
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Base Drawing No *</label>
                  <input
                    required
                    value={form.base_drawing_no}
                    onChange={(e) => setForm({ ...form, base_drawing_no: e.target.value })}
                    placeholder="P31487-00"
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Revision</label>
                  <input
                    value={form.drawing_rev}
                    onChange={(e) => setForm({ ...form, drawing_rev: e.target.value })}
                    placeholder="REV-07"
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Execution Drawing No</label>
                  <input
                    value={form.execution_drawing_no}
                    onChange={(e) => setForm({ ...form, execution_drawing_no: e.target.value })}
                    placeholder="EXE-06 DRG NO P089185C"
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">First Piece Format (INPIR)</label>
                  <input
                    value={form.inpir_format_code}
                    onChange={(e) => setForm({ ...form, inpir_format_code: e.target.value.toUpperCase() })}
                    placeholder="JAI/INPIR/026"
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Primary Customer</label>
                  <select
                    value={form.primary_customer_id}
                    onChange={(e) => setForm({ ...form, primary_customer_id: e.target.value })}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                  >
                    <option value="">All / Shared</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.short_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Composite Execution Formula / Drawing Notes
                </label>
                <input
                  value={form.execution_formula_note}
                  onChange={(e) => setForm({ ...form, execution_formula_note: e.target.value })}
                  placeholder="e.g. EXE 08 = 05 Flange Machining + 07 IP20184D Drill Tap"
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            </div>
          )}

          {tab === "variants" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-600">
                  Add one row per Material Grade, IN Code, Flange Rating, Hydro Test Pressure &amp; Job-Work Rate.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setVariants([
                      ...variants,
                      {
                        variant_label: "",
                        material_grade: "CA6NM",
                        quality_class: "CL2B",
                        in_code: "",
                        raw_code: "",
                        pattern_code: "",
                        flange_standard: "ASME B16.5 CLASS 150 RF",
                        hydro_pressure_kgcm2: "",
                        job_work_rate_inr: "0",
                        is_active: true,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded border border-blue-300 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Variant Row
                </button>
              </div>

              <div className="space-y-2">
                {variants.map((v, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-2 sm:grid-cols-8 gap-2 bg-slate-50 border border-slate-200 rounded p-2.5 items-end"
                  >
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500">Material *</label>
                      <input
                        required
                        value={v.material_grade}
                        onChange={(e) => {
                          const next = [...variants];
                          next[i].material_grade = e.target.value.toUpperCase();
                          setVariants(next);
                        }}
                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs bg-white font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500">Class</label>
                      <input
                        value={v.quality_class}
                        onChange={(e) => {
                          const next = [...variants];
                          next[i].quality_class = e.target.value.toUpperCase();
                          setVariants(next);
                        }}
                        placeholder="CL2B"
                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500">IN / Item Code</label>
                      <input
                        value={v.in_code}
                        onChange={(e) => {
                          const next = [...variants];
                          next[i].in_code = e.target.value.toUpperCase();
                          setVariants(next);
                        }}
                        placeholder="IN072138"
                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500">Pattern P.C.</label>
                      <input
                        value={v.pattern_code}
                        onChange={(e) => {
                          const next = [...variants];
                          next[i].pattern_code = e.target.value.toUpperCase();
                          setVariants(next);
                        }}
                        placeholder="L00082"
                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs bg-white font-mono"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-semibold text-slate-500">Flange Standard</label>
                      <select
                        value={v.flange_standard}
                        onChange={(e) => {
                          const next = [...variants];
                          next[i].flange_standard = e.target.value;
                          setVariants(next);
                        }}
                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs bg-white"
                      >
                        <option value="">Select Flange Standard...</option>
                        {Array.from(
                          new Set([
                            ...flangeStandards.map((f) => f.code),
                            ...(v.flange_standard ? [v.flange_standard] : []),
                          ])
                        ).map((std) => (
                          <option key={std} value={std}>
                            {std}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500">Hydro kg/cm²</label>
                      <input
                        type="number"
                        step="0.1"
                        value={v.hydro_pressure_kgcm2}
                        onChange={(e) => {
                          const next = [...variants];
                          next[i].hydro_pressure_kgcm2 = e.target.value;
                          setVariants(next);
                        }}
                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs bg-white num"
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="flex-1">
                        <label className="block text-[10px] font-semibold text-slate-500">Rate ₹</label>
                        <input
                          type="number"
                          step="1"
                          value={v.job_work_rate_inr}
                          onChange={(e) => {
                            const next = [...variants];
                            next[i].job_work_rate_inr = e.target.value;
                            setVariants(next);
                          }}
                          className="w-full rounded border border-slate-300 px-2 py-1 text-xs bg-white num"
                        />
                      </div>
                      {variants.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setVariants(variants.filter((_, idx) => idx !== i))}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded mt-3"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "execution" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded border border-slate-200 p-3 space-y-2">
                  <div className="text-xs font-semibold text-slate-800">Testing &amp; NDT Requirements</div>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.requires_hydro}
                      onChange={(e) => setForm({ ...form, requires_hydro: e.target.checked })}
                    />
                    Requires Hydrostatic Pressure Test (JAI/HT/001)
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.requires_lpt}
                      onChange={(e) => setForm({ ...form, requires_lpt: e.target.checked })}
                    />
                    Requires Liquid Penetrant NDT (JAI/DP/001)
                  </label>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <label className="block text-[11px] text-slate-600">Hydro Plan Ref</label>
                      <input
                        value={form.hydro_test_plan}
                        onChange={(e) => setForm({ ...form, hydro_test_plan: e.target.value })}
                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600">Hold Time (Min)</label>
                      <input
                        type="number"
                        value={form.hydro_hold_minutes}
                        onChange={(e) => setForm({ ...form, hydro_hold_minutes: Number(e.target.value) })}
                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded border border-slate-200 p-3 space-y-2">
                  <div className="text-xs font-semibold text-slate-800">Sub-Component Kit Fitment (Volute / Cover)</div>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.requires_wr}
                      onChange={(e) => setForm({ ...form, requires_wr: e.target.checked })}
                    />
                    Requires Wear Ring (WR) Fitment
                  </label>
                  {form.requires_wr && (
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={form.wr_size_spec}
                        onChange={(e) => setForm({ ...form, wr_size_spec: e.target.value })}
                        placeholder="WR Size e.g. 255.1 / 180 X 160 X 15"
                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                      <input
                        value={form.wr_in_code}
                        onChange={(e) => setForm({ ...form, wr_in_code: e.target.value })}
                        placeholder="WR IN Code e.g. IN140604"
                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-mono"
                      />
                    </div>
                  )}
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.requires_throttle}
                      onChange={(e) => setForm({ ...form, requires_throttle: e.target.checked })}
                    />
                    Requires Throttle Bush Fitment
                  </label>
                  {form.requires_throttle && (
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={form.throttle_spec}
                        onChange={(e) => setForm({ ...form, throttle_spec: e.target.value })}
                        placeholder="Throttle Bush Spec"
                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                      <input
                        value={form.throttle_in_code}
                        onChange={(e) => setForm({ ...form, throttle_in_code: e.target.value })}
                        placeholder="Throttle IN Code"
                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-mono"
                      />
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                    <div>
                      <label className="block text-[11px] text-slate-600">
                        No. of Holes (HG2 / HG3)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={form.hg_no_of_holes}
                        onChange={(e) => setForm({ ...form, hg_no_of_holes: e.target.value })}
                        placeholder="e.g. 8"
                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600">
                        Bore Dia (HG2 / HG3)
                      </label>
                      <input
                        value={form.hg_bore_dia}
                        onChange={(e) => setForm({ ...form, hg_bore_dia: e.target.value })}
                        placeholder="e.g. 56 H8"
                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded border border-slate-200 p-3 space-y-3">
                <div className="text-xs font-semibold text-slate-800">
                  Stage Casing Execution / Volute Connection Drilling Options
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-600">Stage Execution Type</label>
                    <select
                      value={form.stage_execution_type}
                      onChange={(e) =>
                        setForm({ ...form, stage_execution_type: e.target.value as StageExecutionType })
                      }
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                    >
                      <option value="NONE">None</option>
                      <option value="DRILL_EXE">Drill Execution (JAI/DE)</option>
                      <option value="TAPER_EXE">Taper Execution (JAI/TE)</option>
                      <option value="COMPLETE_TAPER">Complete Machining + Taper</option>
                      <option value="BLEED_OFF">Bleed-Off Execution</option>
                      <option value="TURN_AND_DRILL">Turn + Drill</option>
                      <option value="REMACHINING">Re-machining</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600">Taper Size</label>
                    <input
                      value={form.stage_taper_spec}
                      onChange={(e) => setForm({ ...form, stage_taper_spec: e.target.value })}
                      placeholder="0.06 .. 0.21"
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600">No. of Drill Holes</label>
                    <input
                      type="number"
                      value={form.stage_drill_holes}
                      onChange={(e) => setForm({ ...form, stage_drill_holes: e.target.value })}
                      placeholder="1 or 2"
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600">Drill Distance (mm)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={form.stage_drill_dist_mm}
                      onChange={(e) => setForm({ ...form, stage_drill_dist_mm: e.target.value })}
                      placeholder="28 / 30 / 35"
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <div className="text-[11px] text-slate-600 mb-1.5">Connection Drilling Codes (Volute)</div>
                  <div className="flex flex-wrap gap-1.5 items-center">
                    {Array.from(new Set([...CONN_OPTIONS, ...form.connection_drilling_opts])).map((opt) => {
                      const active = form.connection_drilling_opts.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => toggleConnOpt(opt)}
                          className={`rounded px-2.5 py-1 text-xs font-mono border ${active
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                            }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                    <div className="inline-flex items-center gap-1 ml-1">
                      <input
                        type="text"
                        value={customConnCode}
                        onChange={(e) => setCustomConnCode(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const code = customConnCode.trim().toUpperCase();
                            if (!code) return;
                            setForm((prev) => ({
                              ...prev,
                              connection_drilling_opts: prev.connection_drilling_opts.includes(code)
                                ? prev.connection_drilling_opts
                                : [...prev.connection_drilling_opts, code],
                            }));
                            setCustomConnCode("");
                          }
                        }}
                        placeholder="Add code (e.g. A+C)"
                        className="w-32 rounded border border-slate-300 px-2 py-1 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const code = customConnCode.trim().toUpperCase();
                          if (!code) return;
                          setForm((prev) => ({
                            ...prev,
                            connection_drilling_opts: prev.connection_drilling_opts.includes(code)
                              ? prev.connection_drilling_opts
                              : [...prev.connection_drilling_opts, code],
                          }));
                          setCustomConnCode("");
                        }}
                        className="inline-flex items-center gap-1 rounded border border-blue-300 bg-blue-50 px-2 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100"
                      >
                        <Plus className="h-3 w-3" /> Add
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === "params" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-600">
                  Dimensional bores, PCD, tappings, and visual checks printed on First Piece &amp; PDI Reports.
                </p>
                <div className="flex items-center gap-2">
                  {!params.some((p) => /visual/i.test(p.param_name)) && (
                    <button
                      type="button"
                      onClick={() =>
                        setParams(
                          orderParamsWithVisualLast([
                            ...params,
                            {
                              seq_no: params.length + 1,
                              param_name: "Visual Inspection",
                              feature_group: "VISUAL_NDT",
                              nominal_value: "",
                              tol_plus: "",
                              tol_minus: "",
                              fit_class: "",
                              spec_text: "",
                              instrument_code: "VISUAL",
                              applies_to_first_piece: true,
                              applies_to_pdi: true,
                            },
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Visual Inspection
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setParams(
                        orderParamsWithVisualLast([
                          ...params,
                          {
                            seq_no: params.length + 1,
                            param_name: "",
                            feature_group: "TURNING_BORE_OD",
                            nominal_value: "",
                            tol_plus: "",
                            tol_minus: "",
                            fit_class: "",
                            spec_text: "",
                            instrument_code: "VC",
                            applies_to_first_piece: true,
                            applies_to_pdi: true,
                          },
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1 rounded border border-blue-300 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Parameter
                  </button>
                </div>
              </div>

              {params.length === 0 ? (
                <div className="rounded border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                  No inspection parameters added yet. Click &ldquo;Add Parameter&rdquo; to define bores, depths, PCDs or threads.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {params.map((p, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 bg-slate-50 border border-slate-200 rounded p-2 items-center"
                    >
                      <div className="col-span-1 text-xs font-mono text-slate-500 text-center">#{idx + 1}</div>
                      <input
                        required
                        placeholder="e.g. Step Dia / OD / Depth"
                        value={p.param_name}
                        onChange={(e) => {
                          const next = [...params];
                          next[idx].param_name = e.target.value;
                          setParams(next);
                        }}
                        className="col-span-3 rounded border border-slate-300 px-2 py-1 text-xs bg-white"
                      />
                      <select
                        value={p.feature_group}
                        onChange={(e) => {
                          const next = [...params];
                          next[idx].feature_group = e.target.value as ParamFeatureGroup;
                          setParams(next);
                        }}
                        className="col-span-3 rounded border border-slate-300 px-2 py-1 text-xs bg-white"
                      >
                        <option value="TURNING_BORE_OD">Turning / Bore / OD</option>
                        <option value="DRILLING_PCD">Drilling / PCD</option>
                        <option value="TAPPING_THREAD">Tapping / Thread</option>
                        <option value="FLANGE_FACE">Flange / Serration</option>
                        <option value="GROOVE_STEP">Groove / Step / Slot</option>
                        <option value="EXECUTION_STAGE">Execution Spec</option>
                        <option value="VISUAL_NDT">Visual / NDT</option>
                      </select>
                      <input
                        placeholder="e.g. 25 +0.1 -0.1 / 8 nos"
                        value={p.nominal_value}
                        onChange={(e) => {
                          const next = [...params];
                          next[idx].nominal_value = e.target.value;
                          setParams(next);
                        }}
                        className="col-span-2 rounded border border-slate-300 px-2 py-1 text-xs bg-white font-mono"
                      />
                      <select
                        value={p.instrument_code}
                        onChange={(e) => {
                          const next = [...params];
                          next[idx].instrument_code = e.target.value;
                          setParams(next);
                        }}
                        className="col-span-2 rounded border border-slate-300 px-2 py-1 text-xs bg-white font-mono"
                      >
                        {INSTRUMENTS.map((inst) => (
                          <option key={inst} value={inst}>
                            {inst}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setParams(params.filter((_, i) => i !== idx))}
                        className="col-span-1 p-1 text-rose-600 hover:bg-rose-50 rounded flex justify-center"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending || source === "preview"}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isPending
                ? "Saving…"
                : mode === "edit"
                  ? "Save Component Changes"
                  : "Create Component"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
