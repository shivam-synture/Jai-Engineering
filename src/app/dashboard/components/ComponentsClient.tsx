"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { deleteComponentAction } from "@/lib/actions/components";
import { ComponentFormModal } from "./ComponentFormModal";
import type {
  ComponentCategory,
  ComponentRecord,
  Customer,
} from "@/types/erp";
import type { MasterLookupRow } from "@/lib/dal/masters";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Edit3,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";

export function ComponentsClient({
  items,
  total,
  page,
  pageSize,
  categories,
  seriesList,
  customers,
  flangeStandards = [],
  source,
  openNewDefault,
}: {
  items: ComponentRecord[];
  total: number;
  page: number;
  pageSize: number;
  categories: ComponentCategory[];
  seriesList: string[];
  customers: Customer[];
  flangeStandards?: MasterLookupRow[];
  source: "supabase" | "preview";
  openNewDefault?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const [searchInput, setSearchInput] = useState(searchParams.get("q") ?? "");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [modalState, setModalState] = useState<{
    open: boolean;
    mode: "create" | "edit" | "clone";
    target: ComponentRecord | null;
  }>({
    open: Boolean(openNewDefault),
    mode: "create",
    target: null,
  });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentQuery = (searchParams.get("q") ?? "").trim();
  const currentCat = searchParams.get("category") ?? "";
  const currentSeries = searchParams.get("series") ?? "ALL";
  const currentHydro = searchParams.get("hydro") === "1";

  function updateUrlParams(updates: Record<string, string | null>, replace = false) {
    const next = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([k, v]) => {
      if (v === null || v === "" || v === "ALL") {
        next.delete(k);
      } else {
        next.set(k, v);
      }
    });
    if (!("page" in updates)) next.delete("page");
    const qs = next.toString();
    const targetUrl = qs ? `/dashboard/components?${qs}` : "/dashboard/components";
    startTransition(() => {
      if (replace) {
        router.replace(targetUrl, { scroll: false });
      } else {
        router.push(targetUrl);
      }
    });
  }

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === currentQuery) return;
    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams.toString());
      if (!trimmed) next.delete("q");
      else next.set("q", trimmed);
      next.delete("page");
      const qs = next.toString();
      const targetUrl = qs ? `/dashboard/components?${qs}` : "/dashboard/components";
      startTransition(() => {
        router.replace(targetUrl, { scroll: false });
      });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput, currentQuery, searchParams, router]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    updateUrlParams({ q: searchInput.trim() || null }, true);
  }

  function handleDelete(c: ComponentRecord) {
    if (!confirm(`Delete component "${c.name}" (${c.base_drawing_no})?`)) return;
    startTransition(async () => {
      const res = await deleteComponentAction(c.id);
      if (!res.ok) {
        alert(res.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Product &amp; Component Catalog (PDI 2026-2027)
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {total} master components across {categories.length} pump categories · Single &amp; Multi-Component Variants, Drawings &amp; Inspection Specs.
          </p>
        </div>

        <div className="flex justify-end flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setModalState({ open: true, mode: "create", target: null })}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Add Single Component
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-lg bg-white border border-slate-200 p-3 space-y-3">
        <div className="flex flex-col md:flex-row gap-2.5">
          <form onSubmit={handleSearchSubmit} className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, drawing no (e.g. P31487, IW28506), size, IN code, material, PDI format…"
              className="w-full rounded-md border border-slate-300 pl-9 pr-14 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
            />
            <div className="absolute right-2 top-1.5 flex items-center gap-1">
              {isPending && (
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-label="Filtering components" />
              )}
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    updateUrlParams({ q: null }, true);
                  }}
                  title="Clear search"
                  aria-label="Clear search"
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </form>

          <select
            value={currentCat}
            onChange={(e) => updateUrlParams({ category: e.target.value || null })}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm bg-white"
          >
            <option value="">All Categories ({categories.length})</option>
            {categories.map((cat) => (
              <option key={cat.id} value={String(cat.id)}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            value={currentSeries}
            onChange={(e) => updateUrlParams({ series: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm bg-white"
          >
            <option value="ALL">All Pump Series ({seriesList.length})</option>
            {seriesList.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer bg-white">
            <input
              type="checkbox"
              checked={currentHydro}
              onChange={(e) => updateUrlParams({ hydro: e.target.checked ? "1" : null })}
            />
            Hydro Required
          </label>
        </div>
      </div>

      {/* Main Catalog Table */}
      <div className="rounded-lg bg-white border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
              <tr>
                <th className="py-2.5 px-3 w-8"></th>
                <th className="py-2.5 px-3">Component &amp; Size</th>
                <th className="py-2.5 px-3">Series / Category</th>
                <th className="py-2.5 px-3">Drawing &amp; Rev</th>
                <th className="py-2.5 px-3">Material Variants</th>
                <th className="py-2.5 px-3">QC / Execution Flags</th>
                <th className="py-2.5 px-3">PDI Params</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((item) => {
                const isExpanded = expandedId === item.id;
                const vars = item.variants ?? [];
                const params = item.inspection_params ?? [];
                return (
                  <FragmentRow
                    key={item.id}
                    item={item}
                    isExpanded={isExpanded}
                    onToggleExpand={() => setExpandedId(isExpanded ? null : item.id)}
                    onEdit={() => setModalState({ open: true, mode: "edit", target: item })}
                    onClone={() => setModalState({ open: true, mode: "clone", target: item })}
                    onDelete={() => handleDelete(item)}
                    isPending={isPending}
                    variants={vars}
                    params={params}
                  />
                );
              })}
            </tbody>
          </table>
        </div>

        {items.length === 0 && (
          <div className="p-8 text-center text-sm text-slate-500">
            No components match the active search/filter criteria.
          </div>
        )}

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-600">
          <div>
            Showing page <strong className="num">{page}</strong> of{" "}
            <strong className="num">{totalPages}</strong> (<strong className="num">{total}</strong> components)
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => updateUrlParams({ page: String(page - 1) })}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 hover:bg-slate-100 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => updateUrlParams({ page: String(page + 1) })}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 hover:bg-slate-100 disabled:opacity-40"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {modalState.open && (
        <ComponentFormModal
          mode={modalState.mode}
          initialComponent={modalState.target}
          categories={categories}
          customers={customers}
          flangeStandards={flangeStandards}
          source={source}
          onClose={() => setModalState({ open: false, mode: "create", target: null })}
        />
      )}
    </div>
  );
}

function FragmentRow({
  item,
  isExpanded,
  onToggleExpand,
  onEdit,
  onClone,
  onDelete,
  isPending,
  variants,
  params,
}: {
  item: ComponentRecord;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onEdit: () => void;
  onClone: () => void;
  onDelete: () => void;
  isPending: boolean;
  variants: NonNullable<ComponentRecord["variants"]>;
  params: NonNullable<ComponentRecord["inspection_params"]>;
}) {
  return (
    <>
      <tr className="hover:bg-slate-50/80 transition-colors">
        <td className="py-2.5 px-3">
          <button
            type="button"
            onClick={onToggleExpand}
            className="rounded p-1 text-slate-500 hover:bg-slate-200"
            title="Expand variants & PDI parameters"
          >
            {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </td>
        <td className="py-2.5 px-3">
          <div className="font-semibold text-slate-900">{item.name}</div>
          <div className="text-xs text-slate-500 font-mono">
            {item.catalog_code} · Size: <span className="text-slate-700 font-sans font-medium">{item.size_label}</span>
          </div>
        </td>
        <td className="py-2.5 px-3">
          <span className="inline-flex rounded bg-slate-100 border border-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-800">
            {item.pump_series}
          </span>
          <div className="text-xs text-slate-500 mt-0.5">{item.category?.name}</div>
        </td>
        <td className="py-2.5 px-3 font-mono text-xs">
          <div className="font-semibold text-slate-800">{item.base_drawing_no}</div>
          <div className="text-slate-500">
            {item.drawing_rev || "—"} · {item.pdi_format_code}
          </div>
        </td>
        <td className="py-2.5 px-3">
          <div className="flex flex-wrap gap-1 max-w-[200px]">
            {variants.map((v) => (
              <span
                key={v.id}
                className="inline-flex items-center rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[11px] font-medium text-blue-800"
              >
                {v.material_grade}
                {v.hydro_pressure_kgcm2 ? ` (${v.hydro_pressure_kgcm2})` : ""}
              </span>
            ))}
          </div>
        </td>
        <td className="py-2.5 px-3">
          <div className="flex flex-wrap gap-1">
            {item.requires_hydro && (
              <span className="rounded bg-teal-50 border border-teal-200 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                HYDRO
              </span>
            )}
            {item.requires_lpt && (
              <span className="rounded bg-cyan-50 border border-cyan-200 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-800">
                LPT
              </span>
            )}
            {item.requires_wr && (
              <span className="rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                WR
              </span>
            )}
            {item.stage_execution_type !== "NONE" && (
              <span className="rounded bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800">
                {item.stage_execution_type}
              </span>
            )}
            {item.is_multi_size && (
              <span className="rounded bg-purple-50 border border-purple-200 px-1.5 py-0.5 text-[10px] font-semibold text-purple-800">
                MULTI-SIZE
              </span>
            )}
          </div>
        </td>
        <td className="py-2.5 px-3 text-xs num text-slate-600">
          {params.length} params
        </td>
        <td className="py-2.5 px-3 text-right">
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={onEdit}
              title="Edit component"
              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
            >
              <Edit3 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClone}
              title="Clone as new variant"
              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700"
            >
              <Copy className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={onDelete}
              title="Delete component"
              className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </td>
      </tr>

      {isExpanded && (
        <tr className="bg-slate-50/90">
          <td colSpan={8} className="p-4 border-t border-slate-200">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div>
                <div className="font-semibold text-slate-800 mb-2">
                  Material, Flange, IN Code &amp; Hydro Variants ({variants.length})
                </div>
                {item.execution_formula_note && (
                  <div className="mb-2 rounded bg-indigo-50 border border-indigo-200 px-2.5 py-1.5 text-indigo-900">
                    <strong>Execution Formula:</strong> {item.execution_formula_note}
                  </div>
                )}
                <div className="border border-slate-200 rounded bg-white overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-100 text-slate-600 text-left">
                      <tr>
                        <th className="p-2">Material</th>
                        <th className="p-2">IN Code</th>
                        <th className="p-2">Flange</th>
                        <th className="p-2">Hydro (kg/cm²)</th>
                        <th className="p-2">Rate ₹</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {variants.map((v) => (
                        <tr key={v.id}>
                          <td className="p-2 font-medium">{v.material_grade}</td>
                          <td className="p-2 font-mono">{v.in_code || "—"}</td>
                          <td className="p-2">{v.flange_standard || "—"}</td>
                          <td className="p-2 num">{v.hydro_pressure_kgcm2 ?? "—"}</td>
                          <td className="p-2 num">₹{v.job_work_rate_inr}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <div className="font-semibold text-slate-800 mb-2">
                  PDI Inspection Checklist Parameters ({params.length})
                  {item.source_pdi_file && (
                    <span className="ml-2 font-normal text-slate-500">
                      Source: {item.source_pdi_file}
                    </span>
                  )}
                </div>
                {params.length === 0 ? (
                  <div className="rounded border border-slate-200 bg-white p-3 text-slate-500">
                    No inspection rows captured yet. Click Edit to add parameters.
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded bg-white max-h-56 overflow-y-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-100 text-slate-600 text-left sticky top-0">
                        <tr>
                          <th className="p-1.5 w-8">#</th>
                          <th className="p-1.5">Parameter &amp; Tolerance</th>
                          <th className="p-1.5">Inst</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {params.map((p, idx) => (
                          <tr key={p.id || idx}>
                            <td className="p-1.5 num text-slate-400">{p.seq_no || idx + 1}</td>
                            <td className="p-1.5 font-mono text-[11px] text-slate-800">{p.param_name}</td>
                            <td className="p-1.5 font-semibold text-slate-700">{p.instrument_code}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
