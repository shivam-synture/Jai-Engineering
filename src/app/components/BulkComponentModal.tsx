"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createBulkComponentsAction } from "@/lib/actions/components";
import type { ComponentCategory } from "@/types/erp";
import { CheckCircle2, Layers, Plus, Trash2, X } from "lucide-react";

interface BatchRow {
  catalog_code: string;
  name: string;
  size_label: string;
  base_drawing_no: string;
  drawing_rev: string;
  pdi_format_code: string;
  job_work_rate_inr: string;
}

const COMMON_MATERIALS = ["WCB", "CA6NM", "FG260", "LCB", "CF3M", "CF8M", "GR 2A", "GR 5A"];

export function BulkComponentModal({
  categories,
  source,
  onClose,
}: {
  categories: ComponentCategory[];
  source: "supabase" | "preview";
  onClose: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  const [categoryId, setCategoryId] = useState<number>(categories[0]?.id ?? 1);
  const [pumpSeries, setPumpSeries] = useState("HDA");
  const [selectedMaterials, setSelectedMaterials] = useState<string[]>(["WCB", "CA6NM"]);
  const [flangeStandard, setFlangeStandard] = useState("ASME B16.5 CLASS 150 RF");
  const [requiresHydro, setRequiresHydro] = useState(true);
  const [requiresLpt, setRequiresLpt] = useState(true);

  const selectedCat = categories.find((c) => c.id === categoryId) ?? categories[0];

  const [rows, setRows] = useState<BatchRow[]>([
    {
      catalog_code: "SUCT-HDA50-NEW",
      name: `${selectedCat?.name ?? "Suction Casing"} HDA 50`,
      size_label: "HDA 50",
      base_drawing_no: "P25948-00",
      drawing_rev: "REV-15",
      pdi_format_code: selectedCat?.default_pdi_format ?? "JAI/IR/019",
      job_work_rate_inr: "5438",
    },
    {
      catalog_code: "SUCT-HDA65-NEW",
      name: `${selectedCat?.name ?? "Suction Casing"} HDA 65`,
      size_label: "HDA 65",
      base_drawing_no: "P31548-00",
      drawing_rev: "REV-04",
      pdi_format_code: selectedCat?.default_pdi_format ?? "JAI/IR/020",
      job_work_rate_inr: "5700",
    },
  ]);

  function toggleMaterial(m: string) {
    setSelectedMaterials((prev) =>
      prev.includes(m) ? (prev.length > 1 ? prev.filter((x) => x !== m) : prev) : [...prev, m]
    );
  }

  function addBatchRow() {
    const catPrefix = (selectedCat?.code ?? "COMP").slice(0, 4);
    setRows((prev) => [
      ...prev,
      {
        catalog_code: `${catPrefix}-${pumpSeries}-${prev.length + 1}`,
        name: `${selectedCat?.name ?? "Component"} ${pumpSeries}`,
        size_label: `${pumpSeries} `,
        base_drawing_no: "",
        drawing_rev: "REV-00",
        pdi_format_code: selectedCat?.default_pdi_format ?? "JAI/IR/021",
        job_work_rate_inr: "0",
      },
    ]);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);

    const items = rows.map((r) => ({
      catalog_code: r.catalog_code,
      category_id: categoryId,
      pump_series: pumpSeries,
      name: r.name,
      size_label: r.size_label,
      is_multi_size: false,
      applicable_sizes: [],
      base_drawing_no: r.base_drawing_no,
      drawing_rev: r.drawing_rev || null,
      pdi_format_code: r.pdi_format_code,
      requires_hydro: requiresHydro,
      requires_lpt: requiresLpt,
      requires_wr: selectedCat?.supports_wr ?? false,
      requires_throttle: selectedCat?.supports_throttle ?? false,
      stage_execution_type: "NONE" as const,
      variants: selectedMaterials.map((mat) => ({
        variant_label: `${mat} / ${flangeStandard || "Standard"}`,
        material_grade: mat,
        quality_class: mat === "FG260" ? "CL3" : "CL2B",
        flange_standard: flangeStandard || null,
        job_work_rate_inr: Number(r.job_work_rate_inr || 0),
        is_active: true,
      })),
      inspection_params: [],
    }));

    startTransition(async () => {
      const res = await createBulkComponentsAction({ items });
      if (!res.ok) {
        setErr(res.error || "Batch create failed.");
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
            <Layers className="h-5 w-5 text-indigo-600" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Batch Create Multiple Components
              </h2>
              <p className="text-xs text-slate-500">
                Quickly register multiple sizes/drawings sharing category, materials, and QC flags in one atomic batch.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4 flex-1">
          {source === "preview" && (
            <div className="rounded-md bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
              Preview mode: Configure <code className="font-mono">.env.local</code> to commit batches to Supabase.
            </div>
          )}
          {err && (
            <div className="rounded-md bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              {err}
            </div>
          )}

          {/* Shared Batch Defaults */}
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Shared Category</label>
                <select
                  value={categoryId}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    const cat = categories.find((c) => c.id === id);
                    setCategoryId(id);
                    if (cat) setRequiresHydro(cat.is_pressure_part);
                  }}
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Shared Pump Series</label>
                <input
                  required
                  value={pumpSeries}
                  onChange={(e) => setPumpSeries(e.target.value.toUpperCase())}
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm bg-white uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Default Flange Standard</label>
                <input
                  value={flangeStandard}
                  onChange={(e) => setFlangeStandard(e.target.value)}
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div>
                <div className="text-xs font-medium text-slate-700 mb-1">
                  Apply Material Variants to Every Row:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COMMON_MATERIALS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => toggleMaterial(m)}
                      className={`rounded px-2.5 py-1 text-xs font-medium border ${
                        selectedMaterials.includes(m)
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-white text-slate-700 border-slate-300"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-700">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requiresHydro}
                    onChange={(e) => setRequiresHydro(e.target.checked)}
                  />
                  Hydro Required
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requiresLpt}
                    onChange={(e) => setRequiresLpt(e.target.checked)}
                  />
                  LPT Required
                </label>
              </div>
            </div>
          </div>

          {/* Component Rows */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-700">
                Components to Generate ({rows.length} components × {selectedMaterials.length} materials = {rows.length * selectedMaterials.length} total SKUs/variants)
              </div>
              <button
                type="button"
                onClick={addBatchRow}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" /> Add Row
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 text-slate-700 text-left">
                  <tr>
                    <th className="p-2">SKU Code *</th>
                    <th className="p-2">Component Name *</th>
                    <th className="p-2">Size *</th>
                    <th className="p-2">Drawing No *</th>
                    <th className="p-2">Rev</th>
                    <th className="p-2">PDI Format</th>
                    <th className="p-2">Rate ₹</th>
                    <th className="p-2 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rows.map((r, idx) => (
                    <tr key={idx} className="bg-white">
                      <td className="p-1.5">
                        <input
                          required
                          value={r.catalog_code}
                          onChange={(e) => {
                            const next = [...rows];
                            next[idx].catalog_code = e.target.value.toUpperCase();
                            setRows(next);
                          }}
                          className="w-full rounded border border-slate-300 px-2 py-1 font-mono"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          required
                          value={r.name}
                          onChange={(e) => {
                            const next = [...rows];
                            next[idx].name = e.target.value;
                            setRows(next);
                          }}
                          className="w-full rounded border border-slate-300 px-2 py-1"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          required
                          value={r.size_label}
                          onChange={(e) => {
                            const next = [...rows];
                            next[idx].size_label = e.target.value;
                            setRows(next);
                          }}
                          className="w-full rounded border border-slate-300 px-2 py-1"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          required
                          value={r.base_drawing_no}
                          onChange={(e) => {
                            const next = [...rows];
                            next[idx].base_drawing_no = e.target.value;
                            setRows(next);
                          }}
                          className="w-full rounded border border-slate-300 px-2 py-1 font-mono"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          value={r.drawing_rev}
                          onChange={(e) => {
                            const next = [...rows];
                            next[idx].drawing_rev = e.target.value;
                            setRows(next);
                          }}
                          className="w-full rounded border border-slate-300 px-2 py-1 font-mono w-20"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          required
                          value={r.pdi_format_code}
                          onChange={(e) => {
                            const next = [...rows];
                            next[idx].pdi_format_code = e.target.value;
                            setRows(next);
                          }}
                          className="w-full rounded border border-slate-300 px-2 py-1 font-mono w-24"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          value={r.job_work_rate_inr}
                          onChange={(e) => {
                            const next = [...rows];
                            next[idx].job_work_rate_inr = e.target.value;
                            setRows(next);
                          }}
                          className="w-full rounded border border-slate-300 px-2 py-1 num w-20"
                        />
                      </td>
                      <td className="p-1.5 text-center">
                        {rows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setRows(rows.filter((_, i) => i !== idx))}
                            className="text-rose-600 hover:bg-rose-50 p-1 rounded"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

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
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isPending ? "Creating Batch…" : `Create ${rows.length} Components`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
