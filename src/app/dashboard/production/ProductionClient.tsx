"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  createInspectionReportAction,
  updateInspectionReportAction,
  updatePieceStatusAction,
} from "@/lib/actions/operations";
import type {
  CastingPieceRow,
  ComponentParamRow,
  InspectionReportRow,
  LockedPoConfig,
  PoOption,
} from "@/lib/dal/operations";
import type { MasterLookupRow } from "@/lib/dal/masters";
import type { OperatorOption } from "@/lib/dal/hrms";
import type { Customer } from "@/types/erp";
import { PrintFrame } from "@/components/PrintFrame";
import { ProcessTrackBar, type CustomerTrack } from "@/components/ProcessTrackBar";
import {
  getDefaultObservationValue,
  nextDocNo,
  splitInspectionParamDescription,
} from "@/lib/utils/inspection-defaults";
import { Cog, Edit3, FileText, Printer } from "lucide-react";

const PIECE_STATUSES = [
  "RECEIVED",
  "MACHINING",
  "QC_PENDING",
  "REWORK_REQUIRED",
  "CRACK_REJECTED",
];

export function ProductionClient({
  pieces,
  inpirReports,
  customers,
  paramsByComponent,
  poOptions,
  machineOptions = [],
  operatorOptions = [],
  source,
  lockedPo,
}: {
  pieces: CastingPieceRow[];
  inpirReports: InspectionReportRow[];
  customers: Customer[];
  paramsByComponent: Record<string, ComponentParamRow[]>;
  poOptions: PoOption[];
  machineOptions?: MasterLookupRow[];
  operatorOptions?: OperatorOption[];
  source: "supabase" | "preview";
  lockedPo?: LockedPoConfig;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTrack = (searchParams.get("track") as CustomerTrack | null) ?? "ALL";
  const [track, setTrack] = useState<CustomerTrack>(
    lockedPo
      ? lockedPo.flow_type === "FOUNDRY_MEDIATED"
        ? "JSONS"
        : "KSB"
      : initialTrack === "KSB" || initialTrack === "JSONS"
        ? initialTrack
        : "ALL"
  );
  const [selectedPoId, setSelectedPoId] = useState<string>(
    lockedPo ? lockedPo.id : (searchParams.get("po") ?? "")
  );
  const [selectedPoLineId, setSelectedPoLineId] = useState<string>(
    lockedPo ? "" : (searchParams.get("poLine") ?? "")
  );
  const [challanFilter, setChallanFilter] = useState<string>(
    lockedPo ? "" : (searchParams.get("challan") ?? "")
  );
  const [isPending, startTransition] = useTransition();
  const [tab, setTab] = useState<"inpir" | "pieces">("inpir");
  const [printReport, setPrintReport] = useState<InspectionReportRow | null>(null);
  const [printBlank, setPrintBlank] = useState(false);
  const [blankLineId, setBlankLineId] = useState<string>("");
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const trackPieces = pieces.filter((p) => {
    if (track === "KSB" && p.po_line?.purchase_order?.flow_type !== "DIRECT") return false;
    if (track === "JSONS" && p.po_line?.purchase_order?.flow_type !== "FOUNDRY_MEDIATED") return false;
    if (selectedPoId && p.po_line?.purchase_order?.id !== selectedPoId) return false;
    if (selectedPoLineId && p.po_line_item_id !== selectedPoLineId) return false;
    return true;
  });

  const activePo = poOptions.find((po) => po.id === selectedPoId);
  const blankCandidates = (
    activePo
      ? activePo.lines.map((l) => ({
          ...l,
          poNo: activePo.ksb_po_no,
          customerName: activePo.end_oem_name || activePo.customer_name,
          flowType: activePo.flow_type,
        }))
      : poOptions
          .filter((po) => {
            if (track === "KSB") return po.flow_type === "DIRECT";
            if (track === "JSONS") return po.flow_type === "FOUNDRY_MEDIATED";
            return true;
          })
          .flatMap((po) =>
            po.lines.map((l) => ({
              ...l,
              poNo: po.ksb_po_no,
              customerName: po.end_oem_name || po.customer_name,
              flowType: po.flow_type,
            }))
          )
  );
  const selectedBlankLine =
    blankCandidates.find((l) => l.po_line_item_id === (blankLineId || selectedPoLineId)) ??
    blankCandidates[0] ??
    null;
  const blankParams = selectedBlankLine
    ? paramsByComponent[selectedBlankLine.component_id] ?? []
    : [];
  const activePoLineIds = new Set((activePo?.lines ?? []).map((l) => l.po_line_item_id));
  const pieceLineMap = new Map(pieces.map((p) => [p.id, p.po_line_item_id]));
  const filteredInpirReports = inpirReports.filter((r) => {
    if (selectedPoId || selectedPoLineId) {
      const obsLineIds = (r.observations ?? [])
        .map((o) => pieceLineMap.get(o.casting_piece_id))
        .filter((id): id is string => Boolean(id));
      if (selectedPoId && !obsLineIds.some((id) => activePoLineIds.has(id))) return false;
      if (selectedPoLineId && !obsLineIds.includes(selectedPoLineId)) return false;
    }
    if (challanFilter && !(r.challan_no ?? "").toLowerCase().includes(challanFilter.toLowerCase())) {
      return false;
    }
    return true;
  });

  const activePieces = trackPieces.filter(
    (p) =>
      p.current_status !== "DISPATCHED_BILLABLE" &&
      p.current_status !== "RETURNED_NON_BILLABLE"
  );

  const [selectedPieceId, setSelectedPieceId] = useState<string>(
    activePieces[0]?.id ?? ""
  );
  const selectedPiece = trackPieces.find((p) => p.id === selectedPieceId) ?? activePieces[0];
  const selectedCompId = selectedPiece?.po_line?.component?.id ?? "";
  const compParams = paramsByComponent[selectedCompId] ?? [];

  const [reportNo, setReportNo] = useState(() =>
    nextDocNo(
      lockedPo?.existingDocNos?.inpir ?? inpirReports.map((r) => r.report_no),
      (lockedPo ? lockedPo.flow_type === "FOUNDRY_MEDIATED" : track === "JSONS")
        ? "JAI/INPIR/036"
        : "JAI/INPIR/028"
    )
  );
  const [opStartDate, setOpStartDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [totalQty, setTotalQty] = useState("8");

  const [obsMap, setObsMap] = useState<
    Record<string, { obs: string; machine: string; operator: string }>
  >({});
  const [editingReportId, setEditingReportId] = useState<string | null>(null);

  function loadReportForEdit(r: InspectionReportRow) {
    setEditingReportId(r.id);
    setReportNo(r.report_no);
    setOpStartDate(r.operation_start_date ?? r.report_date);
    setTotalQty(String(r.total_qty ?? 1));
    const firstPieceId = r.observations?.[0]?.casting_piece_id;
    if (firstPieceId) setSelectedPieceId(firstPieceId);
    const nextMap: Record<string, { obs: string; machine: string; operator: string }> = {};
    for (const o of r.observations ?? []) {
      nextMap[o.param_id] = {
        obs: o.observed_text ?? (o.observed_numeric != null ? String(o.observed_numeric) : ""),
        machine: o.machine_no ?? "",
        operator: o.operator_name ?? "",
      };
    }
    setObsMap(nextMap);
    setErr(null);
    setOkMsg(null);
  }

  function handleSaveInpir(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPiece || !selectedCompId) return;
    if (compParams.length === 0) {
      setErr("No inspection parameters found for this component.");
      return;
    }
    setErr(null);
    setOkMsg(null);
    const customerId =
      selectedPiece.po_line?.purchase_order?.end_oem_id ??
      selectedPiece.po_line?.purchase_order?.customer_id ??
      customers[0]?.id ??
      "";

    const payload = {
      report_no: reportNo,
      report_kind: "INPIR" as const,
      format_code: selectedPiece.po_line?.component?.inpir_format_code || "JAI/INPIR/028",
      po_line_item_id: selectedPiece.po_line_item_id,
      component_id: selectedCompId,
      customer_id: customerId,
      inspection_date: opStartDate,
      operation_start_date: opStartDate,
      total_qty: Number(totalQty) || 1,
      overall_result: "PASS" as const,
      observations: compParams.map((cp) => ({
        casting_piece_id: selectedPiece.id,
        param_id: cp.id,
        observed_text:
          obsMap[cp.id]?.obs ?? getDefaultObservationValue(cp, "INPIR"),
        is_pass: true,
        machine_no: obsMap[cp.id]?.machine || null,
        operator_name: obsMap[cp.id]?.operator || null,
      })),
    };

    startTransition(async () => {
      const res = editingReportId
        ? await updateInspectionReportAction(editingReportId, payload)
        : await createInspectionReportAction(payload);

      if (!res.ok) {
        setErr(res.error || "Failed to save 1st Piece Inspection Report");
        return;
      }
      setOkMsg(
        editingReportId
          ? `Updated 1st Piece Inspection Report ${reportNo}.`
          : `Saved 1st Piece Inspection Report ${reportNo}.`
      );
      if (!editingReportId) {
        setReportNo((prev) => nextDocNo([prev], prev));
      }
      setEditingReportId(null);
      router.refresh();
    });
  }

  function handlePieceStatus(pieceId: string, status: string) {
    startTransition(async () => {
      await updatePieceStatusAction(pieceId, status);
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      {!lockedPo && (
        <>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Shop-Floor Machining &amp; 1st Piece Inspection (JAI/INPIR/028)
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              In-Process 1st Piece Inspection with Machine No. &amp; Operator tracking, plus piece-level status updates.
            </p>
          </div>

          <ProcessTrackBar
            track={track}
            onTrackChange={(t) => {
              setTrack(t);
              setReportNo(t === "JSONS" ? "JAI/INPIR/036" : "JAI/INPIR/028");
            }}
            activeStep={2}
            poOptions={poOptions}
            selectedPoId={selectedPoId}
            onPoChange={setSelectedPoId}
            selectedPoLineId={selectedPoLineId}
            onPoLineChange={setSelectedPoLineId}
            challanFilter={challanFilter}
            onChallanFilterChange={setChallanFilter}
          />
        </>
      )}

      {lockedPo && activePo && activePo.lines.length > 1 && (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold text-slate-700">
            Component Filter (PO {lockedPo.ksb_po_no}):
          </span>
          <select
            value={selectedPoLineId}
            onChange={(e) => setSelectedPoLineId(e.target.value)}
            className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">All PO Components ({activePo.lines.length})</option>
            {activePo.lines.map((l) => (
              <option key={l.po_line_item_id} value={l.po_line_item_id}>
                Item {l.line_item_no} · {l.component_name} ({l.size_label}) · {l.ksb_ordered_qty} Nos
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("inpir")}
          className={`rounded-md px-3 py-1.5 text-xs font-medium border ${tab === "inpir"
            ? "bg-slate-900 text-white border-slate-900"
            : "bg-white text-slate-700 border-slate-300"
            }`}
        >
          1st Piece Inspection ({track === "JSONS" ? "JAI/INPIR/036" : "JAI/INPIR/028"})
        </button>
        <button
          type="button"
          onClick={() => setTab("pieces")}
          className={`rounded-md px-3 py-1.5 text-xs font-medium border ${tab === "pieces"
            ? "bg-slate-900 text-white border-slate-900"
            : "bg-white text-slate-700 border-slate-300"
            }`}
        >
          Shop-Floor Piece Status ({trackPieces.length})
        </button>
      </div>

      {tab === "inpir" ? (
        <div className="space-y-5">
          {/* Blank Worker Copy Module (for any Component in the PO) */}
          {blankCandidates.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-wrap items-end justify-between gap-3">
              <div className="flex-1 min-w-[260px] text-xs">
                <div className="font-bold text-slate-900 mb-1">
                  Print / Download Empty 1st Piece Inspection Sheet (Worker Copy)
                </div>
                <select
                  value={selectedBlankLine?.po_line_item_id ?? ""}
                  onChange={(e) => setBlankLineId(e.target.value)}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  {blankCandidates.map((ln) => {
                    const pCount = (paramsByComponent[ln.component_id] ?? []).length;
                    return (
                      <option key={ln.po_line_item_id} value={ln.po_line_item_id}>
                        {!activePo ? `PO ${ln.poNo} · ` : ""}Item {ln.line_item_no}:{" "}
                        {ln.component_name} ({ln.size_label}) ·{" "}
                        {ln.material_grade ?? "FG260"} ({pCount} params)
                      </option>
                    );
                  })}
                </select>
              </div>
              <button
                type="button"
                onClick={() => setPrintBlank(true)}
                disabled={!selectedBlankLine || blankParams.length === 0}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / Save Blank Sheet ({blankParams.length} Params)
              </button>
            </div>
          )}

          {activePieces.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
              {source === "preview"
                ? "Connect Supabase to log 1st Piece Inspection Reports."
                : "No active castings on the shop floor. Log an inward batch in PO & Inward Ledger first."}
            </div>
          ) : (
            <form
              onSubmit={handleSaveInpir}
              className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    New 1st Piece Inspection Report (JAI/INPIR/028)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Record first-piece observations, Machine No. (e.g. VTL 1, L-4, D-1, HB-1, D-2, L-3) &amp; Operator name per dimension.
                  </p>
                </div>
              </div>

              {err && (
                <div className="rounded bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-800">
                  {err}
                </div>
              )}
              {okMsg && (
                <div className="rounded bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-800">
                  {okMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Select 1st Piece (Sr. No. / PO / Component)
                  </label>
                  <select
                    value={selectedPieceId}
                    onChange={(e) => setSelectedPieceId(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-2"
                  >
                    {activePieces.map((p) => (
                      <option key={p.id} value={p.id}>
                        Sr.No.{p.jai_serial_no} ({p.heat_no}) — PO{" "}
                        {p.po_line?.purchase_order?.ksb_po_no} ·{" "}
                        {p.po_line?.component?.name}{" "}
                        {p.po_line?.component?.size_label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Report / Format No.
                  </label>
                  <input
                    required
                    value={reportNo}
                    onChange={(e) => setReportNo(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Operation Start Date
                  </label>
                  <input
                    required
                    type="date"
                    value={opStartDate}
                    onChange={(e) => setOpStartDate(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Total Lot Qty (NOS)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={totalQty}
                    onChange={(e) => setTotalQty(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <div className="sm:col-span-3 flex items-end text-xs text-slate-600">
                  {selectedPiece && (
                    <div className="rounded bg-slate-50 border border-slate-200 px-3 py-2 w-full">
                      <strong>Drg:</strong>{" "}
                      {selectedPiece.po_line?.component?.base_drawing_no}{" "}
                      {selectedPiece.po_line?.component?.drawing_rev} ·{" "}
                      <strong>Matl:</strong>{" "}
                      {selectedPiece.po_line?.variant?.material_grade ?? "FG260"} ·{" "}
                      <strong>Flange:</strong>{" "}
                      {selectedPiece.po_line?.variant?.flange_standard ?? "ASME B16.5 CL 150 RF"}
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                      <th className="py-2 px-2.5 w-10">#</th>
                      <th className="py-2 px-2.5">Description</th>
                      <th className="py-2 px-2.5 w-20">Inst.</th>
                      <th className="py-2 px-2.5 w-36">Observation</th>
                      <th className="py-2 px-2.5 w-28">Machine No.</th>
                      <th className="py-2 px-2.5 w-36">Operator</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {compParams.map((cp) => (
                      <tr key={cp.id}>
                        <td className="py-1.5 px-2.5 font-mono text-slate-500">
                          {cp.seq_no}
                        </td>
                        <td className="py-1.5 px-2.5 font-medium text-slate-900">
                          {cp.param_name}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-slate-600">
                          {cp.instrument_code}
                        </td>
                        <td className="py-1.5 px-2.5">
                          <input
                            value={obsMap[cp.id]?.obs ?? getDefaultObservationValue(cp, "INPIR")}
                            onChange={(e) =>
                              setObsMap((prev) => ({
                                ...prev,
                                [cp.id]: {
                                  obs: e.target.value,
                                  machine: prev[cp.id]?.machine ?? "",
                                  operator: prev[cp.id]?.operator ?? "",
                                },
                              }))
                            }
                            placeholder="OK / value"
                            className="w-full rounded border border-slate-300 px-2 py-1"
                          />
                        </td>
                        <td className="py-1.5 px-2.5">
                          <select
                            value={obsMap[cp.id]?.machine ?? ""}
                            onChange={(e) => {
                              const selectedMachine = e.target.value;
                              const matchedOp = operatorOptions.find(
                                (o) => o.assigned_machine === selectedMachine
                              );
                              setObsMap((prev) => ({
                                ...prev,
                                [cp.id]: {
                                  obs:
                                    prev[cp.id]?.obs ??
                                    getDefaultObservationValue(cp, "INPIR"),
                                  machine: selectedMachine,
                                  operator:
                                    prev[cp.id]?.operator ||
                                    matchedOp?.full_name ||
                                    "",
                                },
                              }));
                            }}
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                          >
                            <option value="">Select Machine...</option>
                            {Array.from(
                              new Set([
                                ...machineOptions.map((m) => m.code),
                                ...(obsMap[cp.id]?.machine ? [obsMap[cp.id].machine] : []),
                              ])
                            ).map((mc) => (
                              <option key={mc} value={mc}>
                                {mc}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-1.5 px-2.5">
                          <select
                            value={obsMap[cp.id]?.operator ?? ""}
                            onChange={(e) =>
                              setObsMap((prev) => ({
                                ...prev,
                                [cp.id]: {
                                  obs:
                                    prev[cp.id]?.obs ??
                                    getDefaultObservationValue(cp, "INPIR"),
                                  machine: prev[cp.id]?.machine ?? "",
                                  operator: e.target.value,
                                },
                              }))
                            }
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            <option value="">Select Operator...</option>
                            {Array.from(
                              new Set([
                                ...operatorOptions.map((o) => o.full_name),
                                ...(obsMap[cp.id]?.operator ? [obsMap[cp.id].operator] : []),
                              ])
                            ).map((opName) => (
                              <option key={opName} value={opName}>
                                {opName}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2">
                {editingReportId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingReportId(null);
                      setObsMap({});
                    }}
                    className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel Edit
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {isPending
                    ? "Saving..."
                    : editingReportId
                      ? "Update 1st Piece Inspection Report"
                      : "Save 1st Piece Inspection Report"}
                </button>
              </div>
            </form>
          )}

          {/* Saved INPIR Reports */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FileText className="h-4 w-4 text-blue-600" />
              Saved 1st Piece Inspection Reports ({filteredInpirReports.length})
            </h3>
            {filteredInpirReports.length === 0 ? (
              <div className="text-xs text-slate-500">No 1st Piece reports saved for this filter.</div>
            ) : (
              <div className="space-y-2">
                {filteredInpirReports.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900">{r.report_no}</span>{" "}
                      · {r.component?.name} ({r.component?.size_label}) ·{" "}
                      {r.customer?.company_name} · Qty: {r.total_qty ?? "—"} · Date:{" "}
                      {r.operation_start_date ?? r.report_date}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => loadReportForEdit(r)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintReport(r)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Printer className="h-3.5 w-3.5" /> Print JAI/INPIR/028
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <th className="py-2.5 px-3">Job Sr. No.</th>
                <th className="py-2.5 px-3">Heat Code</th>
                <th className="py-2.5 px-3">PO / Component</th>
                <th className="py-2.5 px-3">Current Status</th>
                <th className="py-2.5 px-3 text-right">Update Stage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {trackPieces.map((p) => (
                <tr key={p.id}>
                  <td className="py-2 px-3 font-mono font-bold">Sr.No.{p.jai_serial_no}</td>
                  <td className="py-2 px-3 font-mono">{p.heat_no}</td>
                  <td className="py-2 px-3">
                    <div className="font-medium text-slate-900">
                      {p.po_line?.component?.name} ({p.po_line?.component?.size_label})
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      PO {p.po_line?.purchase_order?.ksb_po_no}
                    </div>
                  </td>
                  <td className="py-2 px-3 font-semibold">{p.current_status}</td>
                  <td className="py-2 px-3 text-right">
                    <select
                      disabled={isPending}
                      value={p.current_status}
                      onChange={(e) => handlePieceStatus(p.id, e.target.value)}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      {PIECE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                      <option value={p.current_status}>{p.current_status}</option>
                    </select>
                  </td>
                </tr>
              ))}
              {pieces.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    <Cog className="mx-auto h-6 w-6 text-slate-400 mb-1" />
                    No castings on the shop floor yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Printable JAI/INPIR/028 Modal */}
      <PrintFrame
        open={Boolean(printReport)}
        title={`1st Piece Inspection Report — ${printReport?.report_no ?? ""}`}
        onClose={() => setPrintReport(null)}
      >
        {printReport && (
          <div className="space-y-3 text-xs">
            <div className="text-center font-bold text-base uppercase tracking-wide">
              M/S JAI ENGINEERING AND REPAIRING WORKS
            </div>
            <div className="flex justify-between items-start border-b border-slate-400 pb-2">
              <div className="space-y-0.5">
                <div className="font-bold text-sm">1ST PIECE INSPECTION REPORT</div>
                <div>Customer name: {printReport.customer?.company_name}</div>
                <div>
                  Item Description: {printReport.component?.name}{" "}
                  {printReport.component?.size_label}
                </div>
                <div>
                  Drawing no: {printReport.component?.base_drawing_no}{" "}
                  {printReport.component?.drawing_rev}
                </div>
                <div>Total Qty.: {printReport.total_qty ?? "—"} NOS</div>
                <div>
                  Operation Start Date:{" "}
                  {printReport.operation_start_date ?? printReport.report_date}
                </div>
              </div>
              <div className="text-right font-mono space-y-1">
                <div className="font-bold">{printReport.format_code}</div>
                <div>MATL: FG260 / WCB / CA6NM</div>
              </div>
            </div>

            <table className="w-full border-collapse border border-slate-400 text-[11px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-2 py-1 text-left">Description</th>
                  <th className="border border-slate-400 px-2 py-1 text-center w-16">Inst.</th>
                  <th className="border border-slate-400 px-2 py-1 text-center w-28">
                    Observation
                  </th>
                  <th className="border border-slate-400 px-2 py-1 text-center w-24">
                    Machine No.
                  </th>
                  <th className="border border-slate-400 px-2 py-1 text-center w-28">
                    Operator
                  </th>
                </tr>
              </thead>
              <tbody>
                {(printReport.observations ?? [])
                  .slice()
                  .sort((a, b) => (a.param?.seq_no ?? 0) - (b.param?.seq_no ?? 0))
                  .map((obs) => (
                    <tr key={obs.id}>
                      <td className="border border-slate-400 px-2 py-1">
                        {obs.param?.param_name}
                      </td>
                      <td className="border border-slate-400 px-2 py-1 text-center font-mono">
                        {obs.param?.instrument_code}
                      </td>
                      <td className="border border-slate-400 px-2 py-1 text-center">
                        {obs.observed_text ?? obs.observed_numeric ?? "OK"}
                      </td>
                      <td className="border border-slate-400 px-2 py-1 text-center">
                        {obs.machine_no ?? ""}
                      </td>
                      <td className="border border-slate-400 px-2 py-1 text-center">
                        {obs.operator_name ?? ""}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </PrintFrame>

      {/* Blank Printable Worker Copy (A4) */}
      <PrintFrame
        open={printBlank}
        title={`Blank 1st Piece Inspection Sheet — ${selectedBlankLine?.component_name ?? ""}`}
        onClose={() => setPrintBlank(false)}
      >
        {selectedBlankLine && (
          <div className="space-y-3 text-xs">
            <div className="text-center font-bold text-base uppercase tracking-wide">
              M/S JAI ENGINEERING AND REPAIRING WORKS
            </div>
            <div className="flex justify-between items-start border-b border-slate-600 pb-2">
              <div className="space-y-0.5">
                <div className="font-bold text-sm">1ST PIECE INSPECTION REPORT</div>
                <div>Customer name: {selectedBlankLine.customerName}</div>
                <div>
                  Item Description: {selectedBlankLine.component_name}{" "}
                  {selectedBlankLine.size_label}
                </div>
                <div>
                  Drawing no: {selectedBlankLine.base_drawing_no}{" "}
                  {selectedBlankLine.drawing_rev ?? ""}
                </div>
                <div>Total Qty.: {selectedBlankLine.ksb_ordered_qty} NOS</div>
                <div>Operation Start Date: ________________</div>
              </div>
              <div className="text-right font-mono space-y-1">
                <div className="font-bold">
                  {selectedBlankLine.inpir_format_code ||
                    (selectedBlankLine.flowType === "FOUNDRY_MEDIATED"
                      ? "JAI/INPIR/036"
                      : "JAI/INPIR/028")}
                </div>
                <div>MATL.- {selectedBlankLine.material_grade ?? "FG260 / WCB / CA6NM"}</div>
              </div>
            </div>

            <table className="w-full border-collapse border border-slate-600 text-[11px]">
              <thead>
                <tr className="bg-slate-100">
                  <th colSpan={2} className="border border-slate-600 px-2 py-1 text-left">
                    Description
                  </th>
                  <th className="border border-slate-600 px-2 py-1 text-center w-16">Inst.</th>
                  <th className="border border-slate-600 px-2 py-1 text-center w-28">
                    Observation
                  </th>
                  <th className="border border-slate-600 px-2 py-1 text-center w-24">
                    Machine No.
                  </th>
                  <th className="border border-slate-600 px-2 py-1 text-center w-28">
                    Operator
                  </th>
                </tr>
              </thead>
              <tbody>
                {blankParams
                  .slice()
                  .sort((a, b) => a.seq_no - b.seq_no)
                  .map((cp) => {
                    const { name: paramLabel, value: paramValue } =
                      splitInspectionParamDescription(cp);
                    return (
                      <tr key={cp.id}>
                        <td className="border border-slate-600 px-2 py-1.5">{paramLabel}</td>
                        <td className="border border-slate-600 px-2 py-1.5 text-right font-mono whitespace-nowrap w-32">
                          {paramValue || "\u00A0"}
                        </td>
                        <td className="border border-slate-600 px-2 py-1.5 text-center font-mono">
                          {cp.instrument_code}
                        </td>
                        <td className="border border-slate-600 px-2 py-1.5">&nbsp;</td>
                        <td className="border border-slate-600 px-2 py-1.5">&nbsp;</td>
                        <td className="border border-slate-600 px-2 py-1.5">&nbsp;</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </PrintFrame>
    </div>
  );
}
