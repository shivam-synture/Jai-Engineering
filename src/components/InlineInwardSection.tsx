"use client";

import {
  buildInitialRegisterMeta,
  InwardRegisterFields,
  type InwardRegisterMeta,
} from "@/components/InwardRegisterFields";
import type { CastingPieceRow, InwardBatchDetailRow } from "@/lib/dal/operations";
import type { ProcurementFlowType } from "@/types/erp";
import { PackageCheck, Plus, Trash2 } from "lucide-react";

export interface InwardPieceDraft {
  id?: string | null;
  current_status?: string;
  jai_serial_no: string;
  heat_no: string;
  po_piece_ref: string;
  jsons_po_seq_ref: string;
  incoming_crack: boolean;
  incoming_crack_note: string;
}

export interface InwardBatchDraft {
  batch_id?: string | null;
  enabled: boolean;
  received_date: string;
  ksb_batch_ref: string;
  jsons_dc_no: string;
  jsons_dc_date: string;
  goods_value_inr: string;
  nature_of_processing: string;
  expected_duration_days: string;
  start_sr_no: string;
  qty: number;
  default_heat: string;
  pieces: InwardPieceDraft[];
  register_meta: InwardRegisterMeta;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function generatePieceDrafts({
  poNo,
  qty,
  startSr,
  defaultHeat,
  existingPieces = [],
  existingCount = 0,
  jsonsDcNo = "",
  forceSerials = false,
  forceHeat = false,
}: {
  poNo: string;
  qty: number;
  startSr: string;
  defaultHeat: string;
  existingPieces?: InwardPieceDraft[];
  existingCount?: number;
  jsonsDcNo?: string;
  forceSerials?: boolean;
  forceHeat?: boolean;
}): InwardPieceDraft[] {
  const digits = startSr.replace(/\D/g, "");
  const hasStart = digits.length > 0;
  const startNum = hasStart ? parseInt(digits, 10) : 0;
  const padLen = Math.max(3, digits.length);
  const count = Math.max(1, Math.min(1000, qty));
  const prefix = poNo.trim() || "PO";

  return Array.from({ length: count }, (_, i) => {
    const prev = existingPieces[i];
    const generatedSr = hasStart ? String(startNum + i).padStart(padLen, "0") : "";
    const jai_serial_no = forceSerials
      ? generatedSr
      : prev?.jai_serial_no || generatedSr;
    const heat_no = forceHeat
      ? defaultHeat
      : prev?.heat_no ?? defaultHeat;
    return {
      id: prev?.id ?? null,
      current_status: prev?.current_status,
      jai_serial_no,
      heat_no,
      po_piece_ref:
        prev?.id || prev?.po_piece_ref
          ? prev.po_piece_ref
          : `${prefix}/${existingCount + i + 1}`,
      jsons_po_seq_ref:
        prev?.jsons_po_seq_ref || (jsonsDcNo ? `${jsonsDcNo}/${10 + i}` : ""),
      incoming_crack: prev?.incoming_crack ?? false,
      incoming_crack_note: prev?.incoming_crack_note ?? "",
    };
  });
}

export function buildDefaultInwardBatchDraft({
  qty = 1,
  poNo = "",
  enabled = true,
  existingCount = 0,
  registerMeta,
}: {
  qty?: number;
  poNo?: string;
  enabled?: boolean;
  existingCount?: number;
  registerMeta?: InwardRegisterMeta;
}): InwardBatchDraft {
  const safeQty = Math.max(1, qty || 1);
  const today = todayIso();
  return {
    batch_id: null,
    enabled,
    received_date: today,
    ksb_batch_ref: "",
    jsons_dc_no: "",
    jsons_dc_date: today,
    goods_value_inr: "",
    nature_of_processing: "FINISH MACHINING (AFTER PROOF M/CING)",
    expected_duration_days: "365",
    start_sr_no: "",
    qty: safeQty,
    default_heat: "12K26",
    pieces: generatePieceDrafts({
      poNo,
      qty: safeQty,
      startSr: "",
      defaultHeat: "12K26",
      existingCount,
    }),
    register_meta: registerMeta ?? buildInitialRegisterMeta({}),
  };
}

export function buildEditableInwardBatchDraft({
  batch,
  pieces,
  fallbackMeta,
  poNo,
}: {
  batch: InwardBatchDetailRow;
  pieces: CastingPieceRow[];
  fallbackMeta: InwardRegisterMeta;
  poNo: string;
}): InwardBatchDraft {
  const rawMeta = (batch.register_meta ?? {}) as Record<string, string | null | undefined>;
  const mergedMeta: InwardRegisterMeta = { ...fallbackMeta };
  for (const k of Object.keys(mergedMeta) as (keyof InwardRegisterMeta)[]) {
    const stored = rawMeta[k];
    if (stored !== undefined && stored !== null && String(stored).trim() !== "") {
      mergedMeta[k] = String(stored);
    }
  }

  const orderedPieces = pieces
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.jai_serial_no.localeCompare(b.jai_serial_no));

  const pieceDrafts: InwardPieceDraft[] =
    orderedPieces.length > 0
      ? orderedPieces.map((p, idx) => ({
          id: p.id,
          current_status: p.current_status,
          jai_serial_no: p.jai_serial_no,
          heat_no: p.heat_no,
          po_piece_ref: p.po_piece_ref ?? `${poNo}/${idx + 1}`,
          jsons_po_seq_ref: p.jsons_po_seq_ref ?? "",
          incoming_crack: p.current_status === "CRACK_REJECTED",
          incoming_crack_note: p.incoming_crack_note ?? "",
        }))
      : generatePieceDrafts({
          poNo,
          qty: Math.max(1, batch.received_qty || 1),
          startSr: "",
          defaultHeat: "12K26",
        });

  return {
    batch_id: batch.id,
    enabled: true,
    received_date: batch.received_date ?? todayIso(),
    ksb_batch_ref: batch.ksb_batch_ref ?? "",
    jsons_dc_no: batch.jsons_dc_no ?? "",
    jsons_dc_date: batch.jsons_dc_date ?? todayIso(),
    goods_value_inr: batch.goods_value_inr != null ? String(batch.goods_value_inr) : "",
    nature_of_processing: batch.nature_of_processing ?? "FINISH MACHINING (AFTER PROOF M/CING)",
    expected_duration_days:
      batch.expected_duration_days != null ? String(batch.expected_duration_days) : "365",
    start_sr_no: "",
    qty: pieceDrafts.length,
    default_heat: pieceDrafts[0]?.heat_no || "12K26",
    pieces: pieceDrafts,
    register_meta: mergedMeta,
  };
}

export function toInwardBatchPayload(draft: InwardBatchDraft, flowType: ProcurementFlowType) {
  return {
    received_date: draft.received_date,
    ksb_batch_ref: draft.ksb_batch_ref || null,
    jsons_dc_no: flowType === "FOUNDRY_MEDIATED" ? draft.jsons_dc_no || null : null,
    jsons_dc_date: flowType === "FOUNDRY_MEDIATED" ? draft.jsons_dc_date || null : null,
    goods_value_inr:
      flowType === "FOUNDRY_MEDIATED" && draft.goods_value_inr
        ? Number(draft.goods_value_inr)
        : null,
    nature_of_processing:
      flowType === "FOUNDRY_MEDIATED" ? draft.nature_of_processing || null : null,
    expected_duration_days:
      flowType === "FOUNDRY_MEDIATED"
        ? Number(draft.expected_duration_days) || 365
        : null,
    register_meta: draft.register_meta,
    pieces: draft.pieces.map((p) => ({
      jai_serial_no: p.jai_serial_no,
      heat_no: p.heat_no,
      po_piece_ref: p.po_piece_ref || null,
      jsons_po_seq_ref: p.jsons_po_seq_ref || null,
      incoming_crack: p.incoming_crack,
      incoming_crack_note: p.incoming_crack_note || null,
    })),
  };
}

export function toInwardBatchUpdatePayload(draft: InwardBatchDraft, flowType: ProcurementFlowType) {
  return {
    batch_id: draft.batch_id || null,
    ...toInwardBatchPayload(draft, flowType),
    pieces: draft.pieces.map((p) => ({
      id: p.id || null,
      jai_serial_no: p.jai_serial_no,
      heat_no: p.heat_no,
      po_piece_ref: p.po_piece_ref || null,
      jsons_po_seq_ref: p.jsons_po_seq_ref || null,
      incoming_crack: p.incoming_crack,
      incoming_crack_note: p.incoming_crack_note || null,
    })),
  };
}

export function InlineInwardSection({
  draft,
  onChange,
  flowType,
  poNo,
  maxQty,
  existingCount = 0,
  allowToggle = false,
  title = "Log Inward Castings & Assign Job Sr. Nos.",
  onRemoveBatch,
}: {
  draft: InwardBatchDraft;
  onChange: (next: InwardBatchDraft) => void;
  flowType: ProcurementFlowType;
  poNo: string;
  maxQty: number;
  existingCount?: number;
  allowToggle?: boolean;
  title?: string;
  onRemoveBatch?: () => void;
}) {
  const effectiveMax = Math.max(1, maxQty || 1);

  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50/30 p-3 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PackageCheck className="h-4 w-4 text-blue-700 shrink-0" />
          {allowToggle ? (
            <label className="inline-flex items-center gap-2 font-semibold text-slate-900 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => onChange({ ...draft, enabled: e.target.checked })}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
              />
              <span>{title}</span>
              <span className="text-[11px] font-normal text-slate-500">
                (Logs inward &amp; Job Sr. Nos. together with this PO)
              </span>
            </label>
          ) : (
            <div className="font-semibold text-slate-900">
              {title}
              <span className="ml-2 text-[11px] font-normal text-slate-500">
                ({draft.pieces.length} piece{draft.pieces.length === 1 ? "" : "s"})
              </span>
            </div>
          )}
        </div>
        {onRemoveBatch && (
          <button
            type="button"
            onClick={onRemoveBatch}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:text-rose-700"
          >
            <Trash2 className="h-3.5 w-3.5" /> Remove Batch
          </button>
        )}
      </div>

      {(!allowToggle || draft.enabled) && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Received Date *</label>
              <input
                required
                type="date"
                value={draft.received_date}
                onChange={(e) => onChange({ ...draft, received_date: e.target.value })}
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Received Qty (max {effectiveMax})
              </label>
              <input
                required
                type="number"
                min={1}
                max={effectiveMax}
                value={draft.qty}
                onChange={(e) => {
                  const q = Math.max(1, Math.min(effectiveMax, Number(e.target.value) || 1));
                  onChange({
                    ...draft,
                    qty: q,
                    pieces: generatePieceDrafts({
                      poNo,
                      qty: q,
                      startSr: draft.start_sr_no,
                      defaultHeat: draft.default_heat,
                      existingPieces: draft.pieces,
                      existingCount,
                      jsonsDcNo: flowType === "FOUNDRY_MEDIATED" ? draft.jsons_dc_no : "",
                    }),
                  });
                }}
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Starting Job Sr. No.
              </label>
              <input
                value={draft.start_sr_no}
                onChange={(e) => {
                  const sr = e.target.value;
                  onChange({
                    ...draft,
                    start_sr_no: sr,
                    pieces: generatePieceDrafts({
                      poNo,
                      qty: draft.pieces.length,
                      startSr: sr,
                      defaultHeat: draft.default_heat,
                      existingPieces: draft.pieces,
                      existingCount,
                      jsonsDcNo: flowType === "FOUNDRY_MEDIATED" ? draft.jsons_dc_no : "",
                      forceSerials: true,
                    }),
                  });
                }}
                placeholder="e.g. 064"
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Default Heat Code</label>
              <input
                value={draft.default_heat}
                onChange={(e) => {
                  const h = e.target.value;
                  onChange({
                    ...draft,
                    default_heat: h,
                    pieces: draft.pieces.map((p) => ({ ...p, heat_no: h })),
                  });
                }}
                placeholder="12K26"
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </div>
          </div>

          {flowType === "FOUNDRY_MEDIATED" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div>
                <label className="block font-medium text-amber-800 mb-1">
                  JSONS D.C. No. (JF/F/1506)
                </label>
                <input
                  value={draft.jsons_dc_no}
                  onChange={(e) => {
                    const dc = e.target.value;
                    onChange({
                      ...draft,
                      jsons_dc_no: dc,
                      pieces: draft.pieces.map((x, idx) => ({
                        ...x,
                        jsons_po_seq_ref: dc ? `${dc}/${10 + idx}` : x.jsons_po_seq_ref,
                      })),
                    });
                  }}
                  placeholder="26/12642"
                  className="w-full rounded border border-amber-300 bg-amber-50/40 px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-amber-800 mb-1">
                  Goods Value (Rs.)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={draft.goods_value_inr}
                  onChange={(e) => onChange({ ...draft, goods_value_inr: e.target.value })}
                  placeholder="48000"
                  className="w-full rounded border border-amber-300 bg-amber-50/40 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-medium text-amber-800 mb-1">
                  JSONS D.C. Date
                </label>
                <input
                  type="date"
                  value={draft.jsons_dc_date}
                  onChange={(e) => onChange({ ...draft, jsons_dc_date: e.target.value })}
                  className="w-full rounded border border-amber-300 bg-amber-50/40 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-medium text-amber-800 mb-1">
                  Nature of Processing
                </label>
                <input
                  value={draft.nature_of_processing}
                  onChange={(e) => onChange({ ...draft, nature_of_processing: e.target.value })}
                  className="w-full rounded border border-amber-300 bg-amber-50/40 px-2.5 py-1.5"
                />
              </div>
            </div>
          )}

          <InwardRegisterFields
            value={draft.register_meta}
            onChange={(nextMeta) => onChange({ ...draft, register_meta: nextMeta })}
          />

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-700">
                Serialized Castings ({draft.pieces.length} / {effectiveMax})
              </span>
              {draft.pieces.length < effectiveMax && (
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = draft.pieces.length;
                    const prefix = poNo.trim() || "PO";
                    const nextPieces = [
                      ...draft.pieces,
                      {
                        id: null,
                        jai_serial_no: "",
                        heat_no: draft.default_heat || "12K26",
                        po_piece_ref: `${prefix}/${existingCount + nextIdx + 1}`,
                        jsons_po_seq_ref:
                          flowType === "FOUNDRY_MEDIATED" && draft.jsons_dc_no
                            ? `${draft.jsons_dc_no}/${10 + nextIdx}`
                            : "",
                        incoming_crack: false,
                        incoming_crack_note: "",
                      },
                    ];
                    onChange({
                      ...draft,
                      qty: nextPieces.length,
                      pieces: nextPieces,
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-2 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                >
                  <Plus className="h-3 w-3" /> Add Piece Row
                </button>
              )}
            </div>
            <div className="rounded border border-slate-200 bg-white overflow-x-auto max-h-60 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-100 text-slate-700 sticky top-0 z-10">
                  <tr>
                    <th className="py-1.5 px-2">Job Sr. No. *</th>
                    <th className="py-1.5 px-2">Heat Code *</th>
                    <th className="py-1.5 px-2">KSB PO / Piece Ref</th>
                    {flowType === "FOUNDRY_MEDIATED" && (
                      <th className="py-1.5 px-2 text-amber-800">JSONS PO Seq Ref</th>
                    )}
                    <th className="py-1.5 px-2">Incoming Crack?</th>
                    <th className="py-1.5 px-2">Rejection / Crack Note</th>
                    <th className="py-1.5 px-2 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {draft.pieces.map((pd, i) => {
                    const statusLocked =
                      Boolean(pd.current_status) &&
                      pd.current_status !== "RECEIVED" &&
                      pd.current_status !== "CRACK_REJECTED";
                    return (
                      <tr key={pd.id ?? `new-${i}`}>
                        <td className="py-1 px-2">
                          <input
                            required
                            value={pd.jai_serial_no}
                            onChange={(e) => {
                              const next = draft.pieces.map((x, idx) =>
                                idx === i ? { ...x, jai_serial_no: e.target.value } : x
                              );
                              onChange({ ...draft, pieces: next });
                            }}
                            placeholder={`e.g. 0${64 + i}`}
                            className="w-24 rounded border border-slate-300 px-2 py-1 font-mono"
                          />
                        </td>
                        <td className="py-1 px-2">
                          <input
                            required
                            value={pd.heat_no}
                            onChange={(e) => {
                              const next = draft.pieces.map((x, idx) =>
                                idx === i ? { ...x, heat_no: e.target.value } : x
                              );
                              onChange({ ...draft, pieces: next });
                            }}
                            className="w-24 rounded border border-slate-300 px-2 py-1 font-mono"
                          />
                        </td>
                        <td className="py-1 px-2">
                          <input
                            value={pd.po_piece_ref}
                            onChange={(e) => {
                              const next = draft.pieces.map((x, idx) =>
                                idx === i ? { ...x, po_piece_ref: e.target.value } : x
                              );
                              onChange({ ...draft, pieces: next });
                            }}
                            className="w-32 rounded border border-slate-300 px-2 py-1 font-mono"
                          />
                        </td>
                        {flowType === "FOUNDRY_MEDIATED" && (
                          <td className="py-1 px-2">
                            <input
                              value={pd.jsons_po_seq_ref}
                              onChange={(e) => {
                                const next = draft.pieces.map((x, idx) =>
                                  idx === i ? { ...x, jsons_po_seq_ref: e.target.value } : x
                                );
                                onChange({ ...draft, pieces: next });
                              }}
                              placeholder="26/12642/10"
                              className="w-28 rounded border border-amber-300 px-2 py-1 font-mono"
                            />
                          </td>
                        )}
                        <td className="py-1 px-2">
                          {statusLocked ? (
                            <span className="inline-flex rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
                              {pd.current_status}
                            </span>
                          ) : (
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={pd.incoming_crack}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  const next = draft.pieces.map((x, idx) =>
                                    idx === i
                                      ? {
                                          ...x,
                                          incoming_crack: checked,
                                          incoming_crack_note:
                                            checked && !x.incoming_crack_note
                                              ? "Found crack at outer O.D. Hence sending back as it is."
                                              : x.incoming_crack_note,
                                        }
                                      : x
                                  );
                                  onChange({ ...draft, pieces: next });
                                }}
                              />
                              <span
                                className={
                                  pd.incoming_crack
                                    ? "text-rose-700 font-semibold"
                                    : "text-slate-600"
                                }
                              >
                                {pd.incoming_crack ? "CRACK" : "OK"}
                              </span>
                            </label>
                          )}
                        </td>
                        <td className="py-1 px-2">
                          <input
                            value={pd.incoming_crack_note}
                            onChange={(e) => {
                              const next = draft.pieces.map((x, idx) =>
                                idx === i
                                  ? { ...x, incoming_crack_note: e.target.value }
                                  : x
                              );
                              onChange({ ...draft, pieces: next });
                            }}
                            placeholder="Note if cracked..."
                            className="w-full min-w-28 rounded border border-slate-300 px-2 py-1"
                          />
                        </td>
                        <td className="py-1 px-1 text-right">
                          {draft.pieces.length > 1 && !statusLocked && (
                            <button
                              type="button"
                              onClick={() => {
                                const next = draft.pieces.filter((_, idx) => idx !== i);
                                onChange({
                                  ...draft,
                                  qty: next.length,
                                  pieces: next,
                                });
                              }}
                              title="Remove piece row"
                              className="p-1 text-slate-400 hover:text-rose-600 rounded"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
