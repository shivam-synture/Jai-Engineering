"use client";

import { useCallback, useEffect, useState } from "react";
import { PrintFrame } from "@/components/PrintFrame";
import {
  INWARD_REGISTER_COLUMNS,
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
  const [printOpen, setPrintOpen] = useState(false);

  const buildQuery = useCallback(
    (format: "json" | "xlsx") => {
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
        } else {
          setError(null);
          setRows(data.rows ?? []);
          setActiveColumns(data.activeColumns ?? []);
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

  const hiddenColsCount = Math.max(
    0,
    INWARD_REGISTER_COLUMNS.length - activeColumns.length
  );
  const totalRecd = rows.reduce((s, r) => s + r.qtyReceived, 0);
  const totalDisp = rows.reduce((s, r) => s + r.qtyDespatch, 0);
  const totalBal = rows.reduce((s, r) => s + r.balQty, 0);
  const totalBalAmt = rows.reduce((s, r) => s + r.balanceAmount, 0);

  // Build Row-5 super-header spans from pruned activeColumns
  const groupSpans: { label: string | null; span: number }[] = [];
  for (const col of activeColumns) {
    const label =
      col.groupBanner === "FOR VOLUTE CASING (THROTTLE)"
        ? "FOR VOLUTE CASING"
        : (col.groupBanner ?? null);
    const prev = groupSpans[groupSpans.length - 1];
    if (prev && prev.label === label && label !== null) {
      prev.span += 1;
    } else if (prev && prev.label === null && label === null) {
      prev.span += 1;
    } else {
      groupSpans.push({ label, span: 1 });
    }
  }
  const hasAnyGroupBanner = groupSpans.some((g) => g.label !== null);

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
    const colCount = activeColumns.length;
    const compactFont =
      colCount >= 24 ? "text-[6.5px]" : colCount >= 18 ? "text-[7.5px]" : "text-[8.5px]";
    const cellPad = compact ? "px-1 py-1" : "px-2 py-1";
    const headPad = compact ? "px-1 py-1" : "px-2 py-1.5";
    return (
      <table
        className={`w-full border-collapse text-left ${compact ? `${compactFont} leading-tight` : "text-[11px]"}`}
      >
        <thead>
          {hasAnyGroupBanner && (
            <tr className="bg-blue-50/90 text-slate-900">
              {groupSpans.map((g, idx) => (
                <th
                  key={idx}
                  colSpan={g.span}
                  className={`border border-slate-300 ${compact ? "px-1 py-0.5" : "px-2 py-1"} text-center font-bold uppercase ${
                    g.label ? "bg-blue-100/80 text-blue-950" : "bg-white border-x-0 border-t-0"
                  }`}
                >
                  {g.label ?? ""}
                </th>
              ))}
            </tr>
          )}
          <tr className="bg-slate-100 text-slate-800 uppercase">
            {activeColumns.map((col) => (
              <th
                key={col.key}
                className={`border border-slate-300 ${headPad} font-bold ${
                  compact ? "whitespace-normal break-words" : "whitespace-nowrap"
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
          {rows.map((r) => (
            <tr key={r.batchId} className="hover:bg-slate-50">
              {activeColumns.map((col) => (
                <td
                  key={col.key}
                  className={`border border-slate-300 ${cellPad} ${
                    compact ? "break-words" : ""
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
          ))}
          {rows.length > 0 && (
            <tr className="bg-slate-100 font-bold text-slate-900">
              {activeColumns.map((col, idx) => {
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
                  const total = rows.reduce((s, r) => s + Number(r[col.key] ?? 0), 0);
                  text = col.isCurrency
                    ? `₹${total.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
                    : String(total);
                }
                return (
                  <td
                    key={col.key}
                    className={`border border-slate-400 ${cellPad} ${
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
            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              disabled={rows.length === 0 || loading}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Sheet
            </button>
            <a
              href={buildQuery("xlsx")}
              download
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Download className="h-3.5 w-3.5" />
              Download Excel (.xlsx)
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
            <div className="text-[10px] uppercase text-slate-500">Inward Lots</div>
            <div className="text-base font-bold text-slate-900 num">{rows.length}</div>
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

      {/* Print Frame (Landscape A4 with only active non-empty columns) */}
      <PrintFrame
        open={printOpen}
        orientation="landscape"
        title={`Common Inward Register ${poNo ? `— PO ${poNo}` : ""}`}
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
                Lots: <strong>{rows.length}</strong> · Qty Recd: <strong>{totalRecd}</strong> ·
                Disp: <strong>{totalDisp}</strong> · Bal: <strong>{totalBal}</strong>
              </div>
              <div>
                Active Columns: {activeColumns.length} (Empty / unrelated omitted)
              </div>
            </div>
          </div>
          {renderRegisterTable(true)}
        </div>
      </PrintFrame>
    </div>
  );
}
