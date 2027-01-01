"use client";

import { useCallback, useEffect, useState } from "react";
import { PrintFrame } from "@/components/PrintFrame";
import {
  getRegisterColumnWeight,
  INWARD_REGISTER_COLUMNS,
  selectActiveRegisterColumns,
  type CommonInwardRegisterRow,
  type RegisterColumnDef,
} from "@/lib/utils/inward-register-export";
import {
  Download,
  EyeOff,
  FileSpreadsheet,
  Filter,
  Loader2,
  Printer,
  X,
} from "lucide-react";

export function CommonInwardRegisterModal({
  open,
  onClose,
  poId,
  poNo,
  initialTrack = "ALL",
}: {
  open: boolean;
  onClose: () => void;
  poId?: string;
  poNo?: string;
  initialTrack?: "ALL" | "KSB" | "JSONS";
}) {
  const [track, setTrack] = useState<"ALL" | "KSB" | "JSONS">(initialTrack);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "DISP">("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [hideEmpty, setHideEmpty] = useState(true);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<CommonInwardRegisterRow[]>([]);
  const [activeColumns, setActiveColumns] = useState<RegisterColumnDef[]>([]);
  const [selectedBatchIds, setSelectedBatchIds] = useState<Set<string>>(new Set());
  const [printOpen, setPrintOpen] = useState(false);

  const buildQuery = useCallback(
    (format: "json" | "xlsx", batchIds?: string[]) => {
      const params = new URLSearchParams();
      params.set("format", format);
      params.set("hideEmpty", hideEmpty ? "1" : "0");
      if (poId) {
        params.set("poId", poId);
      } else if (track !== "ALL") {
        params.set("track", track);
      }
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (fromDate) params.set("fromDate", fromDate);
      if (toDate) params.set("toDate", toDate);
      if (batchIds && batchIds.length > 0) {
        params.set("batchIds", batchIds.join(","));
      }
      return `/api/orders/inward-register/export?${params.toString()}`;
    },
    [poId, track, statusFilter, fromDate, toDate, hideEmpty]
  );

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const controller = new AbortController();

    fetch(buildQuery("json"), { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        const text = await res.text();
        let data: {
          ok?: boolean;
          error?: string;
          rows?: CommonInwardRegisterRow[];
          activeColumns?: RegisterColumnDef[];
        } = {};
        try {
          data = JSON.parse(text);
        } catch {
          data = {};
        }
        if (cancelled) return;
        if (!res.ok || !data.ok) {
          setError(data.error || `Failed to load inward register (HTTP ${res.status}).`);
          setRows([]);
          setActiveColumns([]);
          setSelectedBatchIds(new Set());
        } else {
          const loadedRows = data.rows ?? [];
          const validIds = new Set(loadedRows.map((r) => r.batchId));
          setError(null);
          setRows(loadedRows);
          setActiveColumns(data.activeColumns ?? []);
          setSelectedBatchIds((prev) => new Set(Array.from(prev).filter((id) => validIds.has(id))));
        }
        setLoading(false);
      })
      .catch(() => {
        if (cancelled || controller.signal.aborted) return;
        setError("Network error while loading inward register.");
        setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [open, buildQuery]);

  if (!open) return null;

  const hasSelection = selectedBatchIds.size > 0;
  const allSelected = rows.length > 0 && selectedBatchIds.size === rows.length;
  const selectedIdsList = hasSelection ? Array.from(selectedBatchIds) : undefined;
  const targetRows = (
    hasSelection ? rows.filter((r) => selectedBatchIds.has(r.batchId)) : rows
  ).map((r, idx) => ({ ...r, srNo: idx + 1 }));

  // In Print View, always omit columns that have no data in the printed rows
  const printColumns = selectActiveRegisterColumns(targetRows, true);

  function toggleRowSelection(batchId: string) {
    setSelectedBatchIds((prev) => {
      const next = new Set(prev);
      if (next.has(batchId)) next.delete(batchId);
      else next.add(batchId);
      return next;
    });
  }

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedBatchIds(new Set());
    } else {
      setSelectedBatchIds(new Set(rows.map((r) => r.batchId)));
    }
  }

  const hiddenColsCount = Math.max(
    0,
    INWARD_REGISTER_COLUMNS.length - activeColumns.length
  );
  const totalRecd = targetRows.reduce((s, r) => s + r.qtyReceived, 0);
  const totalDisp = targetRows.reduce((s, r) => s + r.qtyDespatch, 0);
  const totalBal = targetRows.reduce((s, r) => s + r.balQty, 0);
  const totalBalAmt = targetRows.reduce((s, r) => s + r.balanceAmount, 0);

  function buildGroupSpans(cols: RegisterColumnDef[]) {
    const spans: { label: string | null; span: number }[] = [];
    for (const col of cols) {
      const label =
        col.groupBanner === "FOR VOLUTE CASING (THROTTLE)"
          ? "FOR VOLUTE CASING"
          : (col.groupBanner ?? null);
      const prev = spans[spans.length - 1];
      if (prev && prev.label === label && label !== null) {
        prev.span += 1;
      } else if (prev && prev.label === null && label === null) {
        prev.span += 1;
      } else {
        spans.push({ label, span: 1 });
      }
    }
    return spans;
  }

  function renderCellContent(row: CommonInwardRegisterRow, col: RegisterColumnDef) {
    const raw = row[col.key];
    if (col.isCurrency) {
      return `₹${Number(raw ?? 0).toLocaleString("en-IN", {
        maximumFractionDigits: 2,
      })}`;
    }
    if (col.isNumeric) return Number(raw ?? 0);
    return raw ? String(raw) : "";
  }

  function renderRegisterTable(compact = false) {
    const tableCols = compact ? printColumns : activeColumns;
    const tableRows = compact ? targetRows : rows;
    const spans = buildGroupSpans(tableCols);
    const hasBanner = spans.some((g) => g.label !== null);
    const colCount = tableCols.length;
    const compactFont =
      colCount >= 28
        ? "text-[6px]"
        : colCount >= 22
          ? "text-[6.8px]"
          : colCount >= 16
            ? "text-[7.5px]"
            : "text-[8.5px]";
    const cellPad = compact ? "px-[2px] py-[2.5px]" : "px-2 py-1";
    const headPad = compact ? "px-[2px] py-[3px]" : "px-2 py-1.5";
    const totalWeight = tableCols.reduce((s, c) => s + getRegisterColumnWeight(c), 0) || 1;

    return (
      <table
        className={`w-full border-collapse text-left ${
          compact ? `table-fixed ${compactFont} leading-[1.15]` : "text-[11px]"
        }`}
      >
        {compact && (
          <colgroup>
            {tableCols.map((col) => (
              <col
                key={col.key}
                style={{
                  width: `${((getRegisterColumnWeight(col) / totalWeight) * 100).toFixed(2)}%`,
                }}
              />
            ))}
          </colgroup>
        )}
        <thead>
          {hasBanner && (
            <tr className="bg-blue-50/90 text-slate-900">
              {!compact && (
                <th className="border border-slate-300 bg-white border-x-0 border-t-0" />
              )}
              {spans.map((g, idx) => (
                <th
                  key={idx}
                  colSpan={g.span}
                  className={`border border-slate-300 ${compact ? "px-0.5 py-0.5 [overflow-wrap:anywhere]" : "px-2 py-1"} text-center font-bold uppercase ${
                    g.label ? "bg-blue-100/80 text-blue-950" : "bg-white border-x-0 border-t-0"
                  }`}
                >
                  {g.label ?? ""}
                </th>
              ))}
            </tr>
          )}
          <tr className="bg-slate-100 text-slate-800 uppercase">
            {!compact && (
              <th className={`border border-slate-300 ${headPad} text-center w-9`}>
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleSelectAll}
                  title={allSelected ? "Clear selection" : "Select all entries"}
                  className="h-3.5 w-3.5 rounded border-slate-300 accent-blue-600 cursor-pointer"
                />
              </th>
            )}
            {tableCols.map((col) => (
              <th
                key={col.key}
                className={`border border-slate-300 ${headPad} font-bold ${
                  compact
                    ? "whitespace-normal [overflow-wrap:anywhere]"
                    : "whitespace-nowrap"
                } ${
                  col.align === "right"
                    ? "text-right"
                    : col.align === "center"
                      ? "text-center"
                      : "text-left"
                }`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tableRows.map((r) => {
            const isChecked = selectedBatchIds.has(r.batchId);
            return (
              <tr
                key={r.batchId}
                className={
                  !compact && isChecked
                    ? "bg-blue-50/60 hover:bg-blue-50"
                    : "hover:bg-slate-50"
                }
              >
                {!compact && (
                  <td
                    onClick={() => toggleRowSelection(r.batchId)}
                    className={`border border-slate-300 ${cellPad} text-center cursor-pointer`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleRowSelection(r.batchId)}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Select PO ${r.poNo ?? r.srNo}`}
                      className="h-3.5 w-3.5 rounded border-slate-300 accent-blue-600 cursor-pointer"
                    />
                  </td>
                )}
                {tableCols.map((col) => (
                  <td
                    key={col.key}
                    className={`border border-slate-300 ${cellPad} ${
                      compact ? "[overflow-wrap:anywhere]" : ""
                    } ${
                      col.align === "right"
                        ? "text-right num"
                        : col.align === "center"
                          ? "text-center"
                          : "text-left"
                    } ${
                      col.key === "status"
                        ? r.status === "DISP"
                          ? "font-bold text-emerald-700"
                          : r.status === "PARTIAL"
                            ? "font-bold text-blue-700"
                            : "font-bold text-amber-700"
                        : col.key === "srNo" || col.key === "poNo" || col.key === "inCode"
                          ? "font-mono"
                          : ""
                    }`}
                  >
                    {renderCellContent(r, col)}
                  </td>
                ))}
              </tr>
            );
          })}
          {tableRows.length > 0 && (
            <tr className="bg-slate-100 font-bold text-slate-900">
              {!compact && <td className={`border border-slate-400 ${cellPad}`} />}
              {tableCols.map((col, idx) => {
                const sumKeys = new Set([
                  "qtyReceived",
                  "qtyDespatch",
                  "balQty",
                  "amountReceived",
                  "amountDispatched",
                  "balanceAmount",
                ]);
                let text = "";
                if (idx === 0) text = "TOTAL";
                else if (sumKeys.has(col.key)) {
                  const total = tableRows.reduce((s, r) => s + Number(r[col.key] ?? 0), 0);
                  text = col.isCurrency
                    ? `₹${total.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
                    : String(total);
                }
                return (
                  <td
                    key={col.key}
                    className={`border border-slate-400 ${cellPad} ${
                      compact ? "[overflow-wrap:anywhere]" : ""
                    } ${
                      col.align === "right" ? "text-right num" : "text-center"
                    }`}
                  >
                    {text}
                  </td>
                );
              })}
            </tr>
          )}
        </tbody>
      </table>
    );
  }

  return (
    <div
      className="print-modal-wrapper fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-hidden"
      onClick={onClose}
    >
      <div
        className="no-print w-full max-w-[96vw] rounded-xl bg-white shadow-xl flex flex-col max-h-[92vh] overflow-hidden text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Overall Common Inward Register {poNo ? `— PO ${poNo}` : ""}
              </h2>
              <p className="text-[11px] text-slate-500">
                Matches OVERALL COMMON INWARD REGISTER.xlsx with live formulas and automatic hiding of empty/unrelated columns.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasSelection && (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 border border-blue-200 px-2.5 py-1 text-[11px] font-semibold text-blue-800">
                {selectedBatchIds.size} of {rows.length} selected
                <button
                  type="button"
                  onClick={() => setSelectedBatchIds(new Set())}
                  className="text-blue-600 hover:text-blue-900 underline font-medium"
                >
                  Clear
                </button>
              </span>
            )}
            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              disabled={rows.length === 0 || loading}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" />
              {hasSelection ? `Print Sheet (${selectedBatchIds.size})` : "Print Sheet"}
            </button>
            <a
              href={buildQuery("xlsx", selectedIdsList)}
              download
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Download className="h-3.5 w-3.5" />
              {hasSelection
                ? `Download Excel (${selectedBatchIds.size})`
                : "Download Excel (.xlsx)"}
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">

        {/* Filters */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 flex flex-wrap items-end gap-3">
          {!poId && (
            <div>
              <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
                Customer Track
              </label>
              <select
                value={track}
                onChange={(e) => {
                  setLoading(true);
                  setTrack(e.target.value as "ALL" | "KSB" | "JSONS");
                }}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All Customers</option>
                <option value="KSB">KSB Direct</option>
                <option value="JSONS">JSONS Foundry</option>
              </select>
            </div>
          )}
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
              Dispatch Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => {
                setLoading(true);
                setStatusFilter(e.target.value as "ALL" | "PENDING" | "DISP");
              }}
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">All Lots</option>
              <option value="PENDING">Pending Balance</option>
              <option value="DISP">Fully Dispatched</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
              From Received Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setLoading(true);
                setFromDate(e.target.value);
              }}
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
              To Received Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setLoading(true);
                setToDate(e.target.value);
              }}
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
          <label className="inline-flex items-center gap-2 rounded border border-slate-300 bg-white px-3 py-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hideEmpty}
              onChange={(e) => {
                setLoading(true);
                setHideEmpty(e.target.checked);
              }}
              className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600"
            />
            <span className="font-medium text-slate-800">
              Hide empty &amp; unrelated columns
            </span>
          </label>
          <div className="ml-auto flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1 rounded bg-white border border-slate-200 px-2 py-1">
              <Filter className="h-3 w-3 text-blue-600" />
              <strong>{activeColumns.length}</strong> active columns
            </span>
            {hideEmpty && hiddenColsCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-1 text-emerald-800">
                <EyeOff className="h-3 w-3" />
                {hiddenColsCount} empty / unrelated columns hidden
              </span>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] uppercase text-slate-500">
              {hasSelection ? "Selected Lots" : "Inward Lots"}
            </div>
            <div className="text-base font-bold text-slate-900 num">{targetRows.length}</div>
          </div>
          <div className="rounded border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] uppercase text-slate-500">Qty Received</div>
            <div className="text-base font-bold text-blue-700 num">{totalRecd}</div>
          </div>
          <div className="rounded border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] uppercase text-slate-500">Qty Dispatched</div>
            <div className="text-base font-bold text-emerald-700 num">{totalDisp}</div>
          </div>
          <div className="rounded border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] uppercase text-slate-500">Balance Qty / Amount</div>
            <div className="text-base font-bold text-indigo-700 num">
              {totalBal} · ₹{Math.round(totalBalAmt).toLocaleString("en-IN")}
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            {error}
          </div>
        )}

        {/* Table Preview */}
        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Generating Common Inward Register preview...
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-slate-500">
            No inward casting batches match the current filters.
          </div>
        ) : (
          <div className="max-h-[58vh] overflow-auto rounded-lg border border-slate-300">
            {renderRegisterTable(false)}
          </div>
        )}
        </div>
      </div>

      {/* Print Frame (Landscape A4 fit-to-width with only active non-empty columns) */}
      <PrintFrame
        open={printOpen}
        orientation="landscape"
        fitToScreen
        title={`Common Inward Register ${poNo ? `— PO ${poNo}` : ""}${hasSelection ? ` (${targetRows.length} selected)` : ""}`}
        onClose={() => setPrintOpen(false)}
      >
        <div className="space-y-2 text-[10px]">
          <div className="flex items-center justify-between border-b border-slate-400 pb-1.5">
            <div>
              <div className="font-bold text-sm uppercase">
                M/S JAI ENGINEERING &amp; REPAIRING WORKS
              </div>
              <div className="text-[10px] font-semibold text-slate-700">
                OVERALL COMMON INWARD REGISTER {poNo ? `(PO ${poNo})` : ""}
              </div>
            </div>
            <div className="text-right text-[10px] text-slate-600">
              <div>
                Lots: <strong>{targetRows.length}</strong> · Qty Recd: <strong>{totalRecd}</strong> ·
                Disp: <strong>{totalDisp}</strong> · Bal: <strong>{totalBal}</strong>
              </div>
              <div>
                Active Columns: {printColumns.length} (Empty / unrelated omitted)
              </div>
            </div>
          </div>
          {renderRegisterTable(true)}
        </div>
      </PrintFrame>
    </div>
  );
}
