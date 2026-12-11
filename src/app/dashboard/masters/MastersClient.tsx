"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createMasterLookupAction,
  deleteMasterLookupAction,
  updateMasterLookupAction,
} from "@/lib/actions/masters";
import type { MasterLookupRow } from "@/lib/dal/masters";
import { Edit3, ListChecks, Plus, Trash2, X } from "lucide-react";

const PRESET_CATEGORIES = [
  { id: "FLANGE_STANDARD", label: "Flange Standards" },
  { id: "MACHINE", label: "Machines (Shop-Floor)" },
];

export function MastersClient({
  items,
  source,
}: {
  items: MasterLookupRow[];
  source: "supabase" | "preview";
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeCat, setActiveCat] = useState<string>("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MasterLookupRow | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const allCategories = Array.from(
    new Set([
      ...PRESET_CATEGORIES.map((c) => c.id),
      ...items.map((i) => i.category),
    ])
  );

  const [form, setForm] = useState({
    category: "FLANGE_STANDARD",
    customCategory: "",
    code: "",
    label: "",
    details: "",
    sort_order: "100",
    is_active: true,
  });

  function openCreate() {
    setEditing(null);
    setErr(null);
    const defaultCat = activeCat === "ALL" ? "FLANGE_STANDARD" : activeCat;
    setForm({
      category: PRESET_CATEGORIES.some((c) => c.id === defaultCat) ? defaultCat : "__custom__",
      customCategory: PRESET_CATEGORIES.some((c) => c.id === defaultCat) ? "" : defaultCat,
      code: "",
      label: "",
      details: "",
      sort_order: "100",
      is_active: true,
    });
    setModalOpen(true);
  }

  function openEdit(row: MasterLookupRow) {
    setEditing(row);
    setErr(null);
    const isPreset = PRESET_CATEGORIES.some((c) => c.id === row.category);
    setForm({
      category: isPreset ? row.category : "__custom__",
      customCategory: isPreset ? "" : row.category,
      code: row.code,
      label: row.label,
      details: row.details ?? "",
      sort_order: String(row.sort_order),
      is_active: row.is_active,
    });
    setModalOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setOkMsg(null);
    const category =
      form.category === "__custom__" ? form.customCategory.trim() : form.category;
    const payload = {
      category,
      code: form.code,
      label: form.label || form.code,
      details: form.details || null,
      sort_order: Number(form.sort_order) || 100,
      is_active: form.is_active,
    };

    startTransition(async () => {
      const res = editing
        ? await updateMasterLookupAction(editing.id, payload)
        : await createMasterLookupAction(payload);
      if (!res.ok) {
        setErr(res.error || "Failed to save master record.");
        return;
      }
      setModalOpen(false);
      setEditing(null);
      setOkMsg(editing ? `Updated ${payload.code}.` : `Added ${payload.code}.`);
      router.refresh();
    });
  }

  function handleDelete(row: MasterLookupRow) {
    setErr(null);
    setOkMsg(null);
    startTransition(async () => {
      const res = await deleteMasterLookupAction(row.id);
      if (!res.ok) {
        setErr(res.error || "Failed to delete master record.");
        return;
      }
      setOkMsg(`Deleted ${row.code}.`);
      router.refresh();
    });
  }

  function handleToggleActive(row: MasterLookupRow) {
    setErr(null);
    startTransition(async () => {
      const res = await updateMasterLookupAction(row.id, {
        category: row.category,
        code: row.code,
        label: row.label,
        details: row.details,
        sort_order: row.sort_order,
        is_active: !row.is_active,
      });
      if (!res.ok) {
        setErr(res.error || "Failed to update status.");
        return;
      }
      router.refresh();
    });
  }

  const visible =
    activeCat === "ALL" ? items : items.filter((i) => i.category === activeCat);

  const catLabel = (cat: string) =>
    PRESET_CATEGORIES.find((c) => c.id === cat)?.label ?? cat;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <ListChecks className="h-6 w-6 text-blue-600" />
            Master Lookups (Flange Standards, Machines &amp; Extra Data)
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Single unified lookup table powering dropdowns across Component Specs and 1st Piece Inspection Reports.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> Add Master Entry
        </button>
      </div>

      {source === "preview" && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          Connect Supabase to manage live Master Lookups.
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          {err}
        </div>
      )}
      {okMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
          {okMsg}
        </div>
      )}

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveCat("ALL")}
          className={`rounded-md px-3 py-1.5 text-xs font-medium border ${
            activeCat === "ALL"
              ? "bg-slate-900 text-white border-slate-900"
              : "bg-white text-slate-700 border-slate-300"
          }`}
        >
          All ({items.length})
        </button>
        {allCategories.map((cat) => {
          const count = items.filter((i) => i.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCat(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium border ${
                activeCat === cat
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-300"
              }`}
            >
              {catLabel(cat)} ({count})
            </button>
          );
        })}
      </div>

      {/* Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider">
              <th className="py-2.5 px-3">Category</th>
              <th className="py-2.5 px-3">Code / Value</th>
              <th className="py-2.5 px-3">Display Name / Label</th>
              <th className="py-2.5 px-3">Details</th>
              <th className="py-2.5 px-3 text-center">Order</th>
              <th className="py-2.5 px-3 text-center">Status</th>
              <th className="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {visible.map((row) => (
              <tr key={row.id} className="hover:bg-slate-50">
                <td className="py-2.5 px-3">
                  <span className="rounded bg-slate-100 border border-slate-200 px-2 py-0.5 font-mono text-[11px] text-slate-700">
                    {row.category}
                  </span>
                </td>
                <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                  {row.code}
                </td>
                <td className="py-2.5 px-3 text-slate-800">{row.label}</td>
                <td className="py-2.5 px-3 text-slate-500">{row.details ?? "—"}</td>
                <td className="py-2.5 px-3 text-center num">{row.sort_order}</td>
                <td className="py-2.5 px-3 text-center">
                  <button
                    type="button"
                    onClick={() => handleToggleActive(row)}
                    disabled={isPending}
                    className={`rounded px-2 py-0.5 text-[11px] font-semibold border ${
                      row.is_active
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : "bg-slate-100 text-slate-500 border-slate-200"
                    }`}
                  >
                    {row.is_active ? "Active" : "Inactive"}
                  </button>
                </td>
                <td className="py-2.5 px-3 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(row)}
                      className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700"
                      title="Edit"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(row)}
                      disabled={isPending}
                      className="rounded border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500">
                  No master entries found for this category.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="text-sm font-bold text-slate-900">
                {editing ? `Edit Master Entry (${editing.code})` : "Add Master Lookup Entry"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditing(null);
                }}
              >
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Category *</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                >
                  {PRESET_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} ({c.id})
                    </option>
                  ))}
                  <option value="__custom__">Other / Custom Category...</option>
                </select>
                {form.category === "__custom__" && (
                  <input
                    required
                    value={form.customCategory}
                    onChange={(e) => setForm((p) => ({ ...p, customCategory: e.target.value }))}
                    placeholder="e.g. OPERATOR or TEST_PLAN"
                    className="mt-1.5 w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono uppercase"
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Code / Dropdown Value *
                  </label>
                  <input
                    required
                    value={form.code}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        code: e.target.value,
                        label: p.label === p.code || !p.label ? e.target.value : p.label,
                      }))
                    }
                    placeholder="e.g. VTL 1 or ASME B16.5 CLASS 150 RF"
                    className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Display Name / Label *
                  </label>
                  <input
                    required
                    value={form.label}
                    onChange={(e) => setForm((p) => ({ ...p, label: e.target.value }))}
                    placeholder="e.g. VTL 1 — Vertical Turret Lathe"
                    className="w-full rounded border border-slate-300 px-2.5 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Details / Notes</label>
                <textarea
                  rows={2}
                  value={form.details}
                  onChange={(e) => setForm((p) => ({ ...p, details: e.target.value }))}
                  placeholder="Optional specifications, machine location, or flange drilling notes"
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Sort Order</label>
                  <input
                    type="number"
                    min={0}
                    value={form.sort_order}
                    onChange={(e) => setForm((p) => ({ ...p, sort_order: e.target.value }))}
                    className="w-full rounded border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <label className="inline-flex items-center gap-2 pt-5 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                  />
                  Active in dropdowns
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditing(null);
                }}
                className="rounded border border-slate-300 px-3.5 py-2"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {isPending ? "Saving..." : editing ? "Update Entry" : "Add Entry"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
