"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  createHydroCertificateAction,
  createInspectionReportAction,
  createLptCertificateAction,
} from "@/lib/actions/operations";
import type {
  CastingPieceRow,
  ComponentParamRow,
  HydroCertificateRow,
  InspectionReportRow,
  InstrumentRow,
  LptCertificateRow,
} from "@/lib/dal/operations";
import type { Customer } from "@/types/erp";
import { PrintFrame } from "@/components/PrintFrame";
import { CompanyStamp } from "@/components/CompanyStamp";
import { ProcessTrackBar, type CustomerTrack } from "@/components/ProcessTrackBar";
import { FileCheck2, Gauge, Printer, ShieldCheck } from "lucide-react";

export function QualityClient({
  pieces,
  pdiReports,
  hydroCerts,
  lptCerts,
  instruments,
  customers,
  paramsByComponent,
  source,
}: {
  pieces: CastingPieceRow[];
  pdiReports: InspectionReportRow[];
  hydroCerts: HydroCertificateRow[];
  lptCerts: LptCertificateRow[];
  instruments: InstrumentRow[];
  customers: Customer[];
  paramsByComponent: Record<string, ComponentParamRow[]>;
  source: "supabase" | "preview";
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTrack = (searchParams.get("track") as CustomerTrack | null) ?? "ALL";
  const [track, setTrack] = useState<CustomerTrack>(
    initialTrack === "KSB" || initialTrack === "JSONS" ? initialTrack : "ALL"
  );
  const [isPending, startTransition] = useTransition();
  const [tab, setTab] = useState<"pdi" | "hydro" | "lpt" | "cal">("pdi");
  const [printPdi, setPrintPdi] = useState<InspectionReportRow | null>(null);
  const [printHydro, setPrintHydro] = useState<HydroCertificateRow | null>(null);
  const [printLpt, setPrintLpt] = useState<LptCertificateRow | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const trackPieces = pieces.filter((p) => {
    if (track === "KSB") return p.po_line?.purchase_order?.flow_type === "DIRECT";
    if (track === "JSONS") return p.po_line?.purchase_order?.flow_type === "FOUNDRY_MEDIATED";
    return true;
  });

  const activePieces = trackPieces.filter(
    (p) =>
      p.current_status !== "DISPATCHED_BILLABLE" &&
      p.current_status !== "RETURNED_NON_BILLABLE"
  );

  // PDI State (4-piece lot matching JAI/IR/019)
  const [pdiPieceIds, setPdiPieceIds] = useState<string[]>(() =>
    activePieces.slice(0, 4).map((p) => p.id)
  );
  const [pdiForm, setPdiForm] = useState({
    report_no: track === "JSONS" ? "2026-27/582" : "2026-27/701",
    format_code: track === "JSONS" ? "JAI/IR/023" : "JAI/IR/019",
    challan_no: track === "JSONS" ? "26/533" : "26/645",
    inspection_date: new Date().toISOString().slice(0, 10),
    hydro_note:
      track === "JSONS"
        ? "Note:- Hydro test not done."
        : "Note:- Hydro test done at 25.5 kg/cm2",
    crack_remarks: "",
  });
  const [pdiObs, setPdiObs] = useState<Record<string, Record<string, string>>>({});
  const [visualStatus, setVisualStatus] = useState<Record<string, "OK" | "CRACK">>({});

  const selectedPdiPieces = activePieces.filter((p) => pdiPieceIds.includes(p.id)).slice(0, 4);
  const pdiCompId = selectedPdiPieces[0]?.po_line?.component?.id ?? "";
  const pdiParams = paramsByComponent[pdiCompId] ?? [];

  // Hydro State (JAI/HT/001)
  const pressureGauges = instruments.filter((i) => i.category_prefix === "JAI/PRE");
  const [hydroPieceIds, setHydroPieceIds] = useState<string[]>(() =>
    activePieces.slice(0, 4).map((p) => p.id)
  );
  const [hydroForm, setHydroForm] = useState({
    certificate_no: "JAI/HYD/2026-27/246",
    test_date: new Date().toISOString().slice(0, 10),
    witness_date: new Date().toISOString().slice(0, 10),
    test_plan_ref: "QN 10439 & IT 02176 C REV. 4",
    test_pressure_kgcm2: "25.5",
    holding_minutes: "30",
    pressure_gauge_id: pressureGauges[0]?.id ?? instruments[0]?.id ?? "",
    challan_no: "26/645",
    po_no: selectedPdiPieces[0]?.po_line?.purchase_order?.ksb_po_no ?? "",
    temperature: "Ambient",
    test_medium: "Water",
    remarks: "NO LEAKAGE & PRESSURE DROP OBSERVED IN TEST DURATION",
  });

  const [lptPieceIds, setLptPieceIds] = useState<string[]>(() =>
    activePieces.slice(0, 3).map((p) => p.id)
  );
  const [lptForm, setLptForm] = useState({
    certificate_no: "JAI/LPT/2026-27/330",
    po_sequence_no: "26/12642/10,11,12",
    ksb_po_no: "",
    our_challan_no: "26/531",
    test_date: new Date().toISOString().slice(0, 10),
    procedure_ref: "QN 1110005",
    cleaner_batch: "OX-05-53643",
    penetrant_batch: "OX-17-42906",
    developer_batch: "OX-05-49037",
    ndt_level2_cert_ref: "SVTECPL/NDT/01115",
  });

  function toggleLptPiece(id: string) {
    setLptPieceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function handleSaveLpt(e: React.FormEvent) {
    e.preventDefault();
    const chosen = activePieces.filter((p) => lptPieceIds.includes(p.id));
    if (chosen.length === 0) {
      setErr("Select at least one piece for Liquid Penetrant Test.");
      return;
    }
    setErr(null);
    setOkMsg(null);
    const first = chosen[0];
    const clientId =
      first.po_line?.purchase_order?.customer_id ?? customers[0]?.id ?? "";

    startTransition(async () => {
      const res = await createLptCertificateAction({
        ...lptForm,
        client_customer_id: clientId,
        ksb_po_no: lptForm.ksb_po_no || first.po_line?.purchase_order?.ksb_po_no || "",
        total_qty: chosen.length,
        pieces_json: chosen.map((p) => ({
          part_name: `${p.po_line?.component?.name ?? ""} ${p.po_line?.component?.size_label ?? ""} (${p.jsons_po_seq_ref ?? p.po_piece_ref ?? ""})`,
          material_grade: `A743 GR ${p.po_line?.variant?.material_grade ?? "CA6NM"}`,
          qty: "1 NO",
          heat_no: p.heat_no,
          exam_date: lptForm.test_date,
          result: "OK",
        })),
      });
      if (!res.ok) {
        setErr(res.error || "Failed to save LPT Certificate");
        return;
      }
      setOkMsg(`Saved LPT Certificate ${lptForm.certificate_no}.`);
      router.refresh();
    });
  }

  function togglePdiPiece(id: string) {
    setPdiPieceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 4 ? [...prev, id] : prev
    );
  }

  function toggleHydroPiece(id: string) {
    setHydroPieceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function handleSavePdi(e: React.FormEvent) {
    e.preventDefault();
    if (selectedPdiPieces.length === 0 || pdiParams.length === 0) {
      setErr("Select up to 4 serialized pieces with inspection parameters.");
      return;
    }
    setErr(null);
    setOkMsg(null);
    const first = selectedPdiPieces[0];
    const customerId =
      first.po_line?.purchase_order?.end_oem_id ??
      first.po_line?.purchase_order?.customer_id ??
      customers[0]?.id ??
      "";

    const anyCrack = selectedPdiPieces.some((p) => (visualStatus[p.id] ?? "OK") === "CRACK");

    const observations = selectedPdiPieces.flatMap((piece) =>
      pdiParams.map((param) => {
        const isVisual = param.param_name.toLowerCase().includes("visual");
        const val = isVisual
          ? visualStatus[piece.id] ?? "OK"
          : pdiObs[param.id]?.[piece.id] || "Gauge OK";
        return {
          casting_piece_id: piece.id,
          param_id: param.id,
          observed_text: val,
          is_pass: isVisual ? (visualStatus[piece.id] ?? "OK") === "OK" : true,
        };
      })
    );

    startTransition(async () => {
      const res = await createInspectionReportAction({
        report_no: pdiForm.report_no,
        report_kind: "PDI",
        format_code:
          pdiForm.format_code ||
          first.po_line?.component?.pdi_format_code ||
          "JAI/IR/019",
        po_line_item_id: first.po_line_item_id,
        component_id: pdiCompId,
        customer_id: customerId,
        inspection_date: pdiForm.inspection_date,
        challan_no: pdiForm.challan_no || null,
        total_qty: selectedPdiPieces.length,
        hydro_note: pdiForm.hydro_note || null,
        crack_remarks: pdiForm.crack_remarks || null,
        overall_result: anyCrack ? "HOLD" : "PASS",
        observations,
      });

      if (!res.ok) {
        setErr(res.error || "Failed to save PDI Report");
        return;
      }
      setOkMsg(`Saved PDI Report ${pdiForm.report_no} (${selectedPdiPieces.length} pieces).`);
      router.refresh();
    });
  }

  function handleSaveHydro(e: React.FormEvent) {
    e.preventDefault();
    const chosen = activePieces.filter((p) => hydroPieceIds.includes(p.id));
    if (chosen.length === 0) {
      setErr("Select at least one casting piece for Hydro Test.");
      return;
    }
    setErr(null);
    setOkMsg(null);
    const first = chosen[0];
    const clientId =
      first.po_line?.purchase_order?.end_oem_id ??
      first.po_line?.purchase_order?.customer_id ??
      customers[0]?.id ??
      "";

    startTransition(async () => {
      const res = await createHydroCertificateAction({
        ...hydroForm,
        client_customer_id: clientId,
        po_no: hydroForm.po_no || first.po_line?.purchase_order?.ksb_po_no || null,
        po_qty: chosen.length,
        piece_ids: chosen.map((p) => p.id),
      });

      if (!res.ok) {
        setErr(res.error || "Failed to save Hydro Certificate");
        return;
      }
      setOkMsg(`Saved Hydro Test Certificate ${hydroForm.certificate_no}.`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Quality Control: PDI Reports (JAI/IR/019) &amp; Hydro Certificates (JAI/HT/001)
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          4-Piece Lot PDI Reports with Heat Code / Sr. No. headers, Hydro Test Certificates &amp; NABL Calibration Gates.
        </p>
      </div>

      <ProcessTrackBar
        track={track}
        onTrackChange={(t) => {
          setTrack(t);
          if (t === "JSONS") {
            setPdiForm((p) => ({
              ...p,
              format_code: "JAI/IR/023",
              hydro_note: "Note:- Hydro test not done.",
            }));
          } else if (t === "KSB") {
            setPdiForm((p) => ({
              ...p,
              format_code: "JAI/IR/019",
              hydro_note: "Note:- Hydro test done at 25.5 kg/cm2",
            }));
          }
        }}
        activeStep={tab === "hydro" || tab === "lpt" ? 4 : 3}
      />

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "pdi", label: `Pre-Delivery Inspection (${pdiReports.length})` },
            { id: "hydro", label: `Hydro Test (KSB — JAI/HT/001) (${hydroCerts.length})` },
            { id: "lpt", label: `LPT Cert (JSONS — JAI/DP/001) (${lptCerts.length})` },
            { id: "cal", label: `Calibration Gauges (${instruments.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setErr(null);
              setOkMsg(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium border ${
              tab === t.id
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-300"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {err && (
        <div className="rounded bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
          {err}
        </div>
      )}
      {okMsg && (
        <div className="rounded bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
          {okMsg}
        </div>
      )}

      {tab === "pdi" && (
        <div className="space-y-5">
          {activePieces.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
              {source === "preview"
                ? "Connect Supabase to generate PDI Reports."
                : "No active castings available for PDI. Log an inward batch in Orders first."}
            </div>
          ) : (
            <form
              onSubmit={handleSavePdi}
              className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">PDI Format *</label>
                  <select
                    value={pdiForm.format_code}
                    onChange={(e) => {
                      const fc = e.target.value;
                      setPdiForm((p) => ({
                        ...p,
                        format_code: fc,
                        hydro_note:
                          fc === "JAI/IR/023"
                            ? "Note:- Hydro test not done."
                            : "Note:- Hydro test done at 25.5 kg/cm2",
                      }));
                    }}
                    className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                  >
                    <option value="JAI/IR/019">JAI/IR/019 (KSB + Hydro)</option>
                    <option value="JAI/IR/023">JAI/IR/023 (JSONS + LPT)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Inspection Report No. *
                  </label>
                  <input
                    required
                    value={pdiForm.report_no}
                    onChange={(e) => setPdiForm((p) => ({ ...p, report_no: e.target.value }))}
                    placeholder="2026-27/701"
                    className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Challan No.</label>
                  <input
                    value={pdiForm.challan_no}
                    onChange={(e) => setPdiForm((p) => ({ ...p, challan_no: e.target.value }))}
                    placeholder="26/645"
                    className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Report Date *</label>
                  <input
                    required
                    type="date"
                    value={pdiForm.inspection_date}
                    onChange={(e) =>
                      setPdiForm((p) => ({ ...p, inspection_date: e.target.value }))
                    }
                    className="w-full rounded border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Hydro Test Note</label>
                  <input
                    value={pdiForm.hydro_note}
                    onChange={(e) => setPdiForm((p) => ({ ...p, hydro_note: e.target.value }))}
                    className="w-full rounded border border-slate-300 px-2.5 py-2"
                  />
                </div>
              </div>

              <div className="text-xs">
                <div className="font-medium text-slate-700 mb-1.5">
                  Select up to 4 Serialized Pieces for this PDI Lot:
                </div>
                <div className="flex flex-wrap gap-2">
                  {activePieces.map((p) => {
                    const checked = pdiPieceIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => togglePdiPiece(p.id)}
                        className={`rounded border px-2.5 py-1.5 font-mono text-xs ${
                          checked
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-white text-slate-700 border-slate-300"
                        }`}
                      >
                        Sr.No.{p.jai_serial_no} ({p.heat_no})
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedPdiPieces.length > 0 && (
                <div className="rounded border border-slate-200 overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th className="py-2 px-2.5">Description</th>
                        <th className="py-2 px-2.5 w-16">Inst.</th>
                        {selectedPdiPieces.map((piece) => (
                          <th key={piece.id} className="py-2 px-2.5 text-center font-mono">
                            <div>{piece.po_line?.variant?.in_code ?? "IN—"}</div>
                            <div className="text-[11px] text-slate-600">{piece.heat_no}</div>
                            <div className="text-[10px] text-slate-500">
                              {piece.po_piece_ref ?? piece.po_line?.purchase_order?.ksb_po_no}
                            </div>
                            <div className="font-bold text-blue-700">
                              Sr.No.{piece.jai_serial_no}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pdiParams.map((param) => {
                        const isVisual = param.param_name.toLowerCase().includes("visual");
                        return (
                          <tr key={param.id}>
                            <td className="py-1.5 px-2.5 font-medium">{param.param_name}</td>
                            <td className="py-1.5 px-2.5 font-mono text-slate-500">
                              {param.instrument_code}
                            </td>
                            {selectedPdiPieces.map((piece) => (
                              <td key={piece.id} className="py-1 px-2">
                                {isVisual ? (
                                  <select
                                    value={visualStatus[piece.id] ?? "OK"}
                                    onChange={(e) =>
                                      setVisualStatus((prev) => ({
                                        ...prev,
                                        [piece.id]: e.target.value as "OK" | "CRACK",
                                      }))
                                    }
                                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                  >
                                    <option value="OK">OK</option>
                                    <option value="CRACK">CRACK</option>
                                  </select>
                                ) : (
                                  <input
                                    value={pdiObs[param.id]?.[piece.id] ?? ""}
                                    onChange={(e) =>
                                      setPdiObs((prev) => ({
                                        ...prev,
                                        [param.id]: {
                                          ...(prev[param.id] ?? {}),
                                          [piece.id]: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder="Gauge OK / val"
                                    className="w-full rounded border border-slate-300 px-2 py-1 text-center"
                                  />
                                )}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="text-xs">
                <label className="block font-medium text-slate-700 mb-1">
                  Crack / Visual Remarks (if any)
                </label>
                <input
                  value={pdiForm.crack_remarks}
                  onChange={(e) => setPdiForm((p) => ({ ...p, crack_remarks: e.target.value }))}
                  placeholder="e.g. Sr. No.- 071- Feet Bottom Crack."
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {isPending ? "Saving..." : "Save Customer PDI Report"}
                </button>
              </div>
            </form>
          )}

          {/* Saved PDI Reports */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-teal-600" />
              Saved Pre-Delivery Inspection Reports ({pdiReports.length})
            </h3>
            <div className="space-y-2">
              {pdiReports.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-bold text-slate-900">{r.report_no}</span> ·{" "}
                    Challan {r.challan_no ?? "—"} · {r.component?.name} (
                    {r.component?.size_label}) · {r.overall_result}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPrintPdi(r)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print Customer PDI
                  </button>
                </div>
              ))}
              {pdiReports.length === 0 && (
                <div className="text-xs text-slate-500">No PDI reports saved yet.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "hydro" && (
        <div className="space-y-5">
          <form
            onSubmit={handleSaveHydro}
            className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
          >
            <h2 className="text-sm font-bold text-slate-900">
              Generate Hydro Test Certificate (JAI/HT/001)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Certificate No. *</label>
                <input
                  required
                  value={hydroForm.certificate_no}
                  onChange={(e) =>
                    setHydroForm((p) => ({ ...p, certificate_no: e.target.value }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Our Challan No.</label>
                <input
                  value={hydroForm.challan_no}
                  onChange={(e) => setHydroForm((p) => ({ ...p, challan_no: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">P.O. Sequence No.</label>
                <input
                  value={hydroForm.po_no}
                  onChange={(e) => setHydroForm((p) => ({ ...p, po_no: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Date of Test *</label>
                <input
                  required
                  type="date"
                  value={hydroForm.test_date}
                  onChange={(e) => setHydroForm((p) => ({ ...p, test_date: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Test Pressure (KG/CM²)
                </label>
                <input
                  required
                  type="number"
                  step="0.1"
                  value={hydroForm.test_pressure_kgcm2}
                  onChange={(e) =>
                    setHydroForm((p) => ({ ...p, test_pressure_kgcm2: e.target.value }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Duration (Min)</label>
                <input
                  required
                  type="number"
                  value={hydroForm.holding_minutes}
                  onChange={(e) =>
                    setHydroForm((p) => ({ ...p, holding_minutes: e.target.value }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">
                  Pressure Gauge (Calibration Gate) *
                </label>
                <select
                  required
                  value={hydroForm.pressure_gauge_id}
                  onChange={(e) =>
                    setHydroForm((p) => ({ ...p, pressure_gauge_id: e.target.value }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                >
                  {(pressureGauges.length > 0 ? pressureGauges : instruments).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.ident_no} ({g.measuring_range}) — {g.status} (Due {g.cal_due_date})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="text-xs">
              <div className="font-medium text-slate-700 mb-1.5">Select Tested Castings:</div>
              <div className="flex flex-wrap gap-2">
                {activePieces.map((p) => {
                  const checked = hydroPieceIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleHydroPiece(p.id)}
                      className={`rounded border px-2.5 py-1.5 font-mono text-xs ${
                        checked
                          ? "bg-teal-600 text-white border-teal-600"
                          : "bg-white text-slate-700 border-slate-300"
                      }`}
                    >
                      Sr.No.{p.jai_serial_no} ({p.heat_no})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isPending}
                className="rounded-md bg-teal-600 px-4 py-2 text-xs font-medium text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {isPending ? "Saving..." : "Issue Hydro Test Certificate"}
              </button>
            </div>
          </form>

          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Gauge className="h-4 w-4 text-teal-600" />
              Issued Hydro Test Certificates ({hydroCerts.length})
            </h3>
            <div className="space-y-2">
              {hydroCerts.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-bold text-slate-900">{c.certificate_no}</span>{" "}
                    · Ch. {c.challan_no ?? "—"} · PO {c.po_no ?? "—"} · {c.test_pressure_kgcm2}{" "}
                    KG/CM² · Gauge {c.gauge?.ident_no}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPrintHydro(c)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print JAI/HT/001
                  </button>
                </div>
              ))}
              {hydroCerts.length === 0 && (
                <div className="text-xs text-slate-500">No Hydro Certificates issued yet.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "lpt" && (
        <div className="space-y-5">
          <form
            onSubmit={handleSaveLpt}
            className="rounded-lg border border-amber-200 bg-white p-5 space-y-4"
          >
            <div className="border-b border-slate-200 pb-2">
              <h2 className="text-sm font-bold text-slate-900">
                Liquid Penetrant Test Certificate (FORMATE NO :- JAI/DP/001 — JSONS)
              </h2>
              <p className="text-xs text-slate-500">
                Required for JSONS Foundry dispatches (Procedure QN 1110005, Level II SVTECPL/NDT/01115).
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Certificate No. *</label>
                <input
                  required
                  value={lptForm.certificate_no}
                  onChange={(e) => setLptForm((p) => ({ ...p, certificate_no: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">JSONS PO Sequence No.</label>
                <input
                  value={lptForm.po_sequence_no}
                  onChange={(e) => setLptForm((p) => ({ ...p, po_sequence_no: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">KSB PO No.</label>
                <input
                  value={lptForm.ksb_po_no}
                  onChange={(e) => setLptForm((p) => ({ ...p, ksb_po_no: e.target.value }))}
                  placeholder="4508086803/10"
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Our Ch. No. / Date</label>
                <div className="flex gap-1.5">
                  <input
                    value={lptForm.our_challan_no}
                    onChange={(e) => setLptForm((p) => ({ ...p, our_challan_no: e.target.value }))}
                    className="w-1/2 rounded border border-slate-300 px-2 py-2 font-mono"
                  />
                  <input
                    type="date"
                    value={lptForm.test_date}
                    onChange={(e) => setLptForm((p) => ({ ...p, test_date: e.target.value }))}
                    className="w-1/2 rounded border border-slate-300 px-2 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Cleaner Batch</label>
                <input
                  value={lptForm.cleaner_batch}
                  onChange={(e) => setLptForm((p) => ({ ...p, cleaner_batch: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Penetrant Batch</label>
                <input
                  value={lptForm.penetrant_batch}
                  onChange={(e) => setLptForm((p) => ({ ...p, penetrant_batch: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Developer Batch</label>
                <input
                  value={lptForm.developer_batch}
                  onChange={(e) => setLptForm((p) => ({ ...p, developer_batch: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Level II Cert No.</label>
                <input
                  value={lptForm.ndt_level2_cert_ref}
                  onChange={(e) =>
                    setLptForm((p) => ({ ...p, ndt_level2_cert_ref: e.target.value }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
            </div>

            <div className="text-xs">
              <div className="font-medium text-slate-700 mb-1.5">
                Select Pieces for LPT Certificate:
              </div>
              <div className="flex flex-wrap gap-2">
                {activePieces.map((p) => {
                  const checked = lptPieceIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleLptPiece(p.id)}
                      className={`rounded border px-2.5 py-1 font-mono ${
                        checked
                          ? "bg-amber-50 border-amber-500 text-amber-900 font-semibold"
                          : "bg-white border-slate-300 text-slate-700"
                      }`}
                    >
                      Sr.No.{p.jai_serial_no} · {p.heat_no}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isPending}
                className="rounded-md bg-amber-600 px-4 py-2 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {isPending ? "Saving..." : "Issue LPT Certificate (JAI/DP/001)"}
              </button>
            </div>
          </form>

          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
            <h3 className="text-sm font-bold text-slate-900">
              Issued LPT Certificates ({lptCerts.length})
            </h3>
            {lptCerts.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-slate-900">{c.certificate_no}</span> ·
                  PO Seq {c.po_sequence_no ?? "—"} · KSB PO {c.ksb_po_no ?? "—"} · Qty{" "}
                  {c.total_qty ?? c.pieces_json?.length ?? 0}
                </div>
                <button
                  type="button"
                  onClick={() => setPrintLpt(c)}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" /> Print JAI/DP/001
                </button>
              </div>
            ))}
            {lptCerts.length === 0 && (
              <div className="text-xs text-slate-500">No LPT Certificates issued yet.</div>
            )}
          </div>
        </div>
      )}

      {tab === "cal" && (
        <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
                <th className="py-2.5 px-3">Ident No.</th>
                <th className="py-2.5 px-3">Description</th>
                <th className="py-2.5 px-3">Range</th>
                <th className="py-2.5 px-3">Last Cal</th>
                <th className="py-2.5 px-3">Due Date</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {instruments.map((inst) => (
                <tr key={inst.id}>
                  <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                    {inst.ident_no}
                  </td>
                  <td className="py-2.5 px-3">{inst.description}</td>
                  <td className="py-2.5 px-3 font-mono">{inst.measuring_range}</td>
                  <td className="py-2.5 px-3 num">{inst.last_cal_date}</td>
                  <td className="py-2.5 px-3 num">{inst.cal_due_date}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold border ${
                        inst.status === "CALIBRATED"
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : "bg-rose-50 text-rose-800 border-rose-200"
                      }`}
                    >
                      <ShieldCheck className="h-3 w-3" />
                      {inst.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Printable Computerised Customer PDI Report (JAI/IR/019) */}
      <PrintFrame
        open={Boolean(printPdi)}
        title={`Pre-Delivery Inspection Report — ${printPdi?.report_no ?? ""}`}
        onClose={() => setPrintPdi(null)}
      >
        {printPdi && (() => {
          const obsList = printPdi.observations ?? [];
          const uniquePieces = Array.from(
            new Map(obsList.map((o) => [o.casting_piece_id, o.piece])).entries()
          );
          const uniqueParams = Array.from(
            new Map(obsList.map((o) => [o.param_id, o.param])).entries()
          ).sort((a, b) => (a[1]?.seq_no ?? 0) - (b[1]?.seq_no ?? 0));

          return (
            <div className="space-y-3 text-xs">
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-bold text-sm uppercase">
                    M/S JAI ENGINEERING AND REPAIRING WORKS
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Gat No. 505, Palshi, Shirwal, Tal - Khandala, Dist - Satara - 412801
                  </div>
                </div>
                <div className="text-[11px] font-mono font-semibold">
                  FORMATE NO :- {printPdi.format_code}
                </div>
              </div>
              <div className="text-center font-bold text-sm border-y border-slate-400 py-1">
                PRE DELIVERY INSPECTION REPORT
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="space-y-0.5">
                  <div>Inspection Report No: <strong>{printPdi.report_no}</strong></div>
                  <div>Customer name: <strong>{printPdi.customer?.company_name}</strong></div>
                  <div>
                    Item Description: {printPdi.component?.name}{" "}
                    {printPdi.component?.size_label}
                  </div>
                  <div>
                    Drawing no: {printPdi.component?.base_drawing_no}{" "}
                    {printPdi.component?.drawing_rev}
                  </div>
                  <div>Total Qty.: {printPdi.total_qty ?? uniquePieces.length} Nos.</div>
                </div>
                <div className="text-right space-y-0.5">
                  <div>Challan no.- {printPdi.challan_no ?? "—"}</div>
                  <div>Date:- {printPdi.inspection_date}</div>
                </div>
              </div>

              <table className="w-full border-collapse border border-slate-400 text-[11px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-400 px-2 py-1 text-left">Description</th>
                    <th className="border border-slate-400 px-2 py-1 text-center w-14">Inst.</th>
                    {uniquePieces.map(([pid, piece]) => (
                      <th key={pid} className="border border-slate-400 px-2 py-1 text-center font-mono">
                        <div>{piece?.heat_no ?? "—"}</div>
                        {piece?.jsons_po_seq_ref && (
                          <div className="text-[10px]">{piece.jsons_po_seq_ref}</div>
                        )}
                        <div className="text-[10px]">{piece?.po_piece_ref ?? ""}</div>
                        <div className="font-bold">Sr.No.{piece?.jai_serial_no}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {uniqueParams.map(([paramId, param]) => (
                    <tr key={paramId}>
                      <td className="border border-slate-400 px-2 py-0.5">{param?.param_name}</td>
                      <td className="border border-slate-400 px-2 py-0.5 text-center font-mono">
                        {param?.instrument_code}
                      </td>
                      {uniquePieces.map(([pid]) => {
                        const match = obsList.find(
                          (o) => o.param_id === paramId && o.casting_piece_id === pid
                        );
                        return (
                          <td key={pid} className="border border-slate-400 px-2 py-0.5 text-center">
                            {match?.observed_text ?? match?.observed_numeric ?? "Gauge OK"}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex justify-between items-end pt-2">
                <div className="space-y-1 text-[11px]">
                  {printPdi.hydro_note && <div>{printPdi.hydro_note}</div>}
                  {printPdi.crack_remarks && (
                    <div className="font-semibold">{printPdi.crack_remarks}</div>
                  )}
                </div>
                <CompanyStamp label="Inspected by:" />
              </div>
            </div>
          );
        })()}
      </PrintFrame>

      {/* Printable Hydro Test Certificate (JAI/HT/001) */}
      <PrintFrame
        open={Boolean(printHydro)}
        title={`Hydro Test Certificate — ${printHydro?.certificate_no ?? ""}`}
        onClose={() => setPrintHydro(null)}
      >
        {printHydro && (
          <div className="space-y-3 text-xs border border-slate-500 p-4">
            <div className="flex justify-between items-start border-b border-slate-400 pb-2">
              <div>
                <div className="font-bold text-sm uppercase">
                  M/S JAI ENGINEERING AND REPAIRING WORKS
                </div>
                <div className="text-[11px]">
                  Gat No. 505, A/Post Palshi, Shirwal, Tal - Khandala, Dist - Satara - 412801
                </div>
              </div>
              <div className="font-mono text-[11px]">FORMATE NO :- JAI/HT/001</div>
            </div>
            <div className="text-center font-bold text-sm underline">HYDRO TEST CERTIFICATE</div>
            <div className="grid grid-cols-2 border border-slate-400 text-[11px]">
              <div className="p-2 border-r border-slate-400 space-y-1">
                <div>
                  Certificate No.: <strong className="font-mono">{printHydro.certificate_no}</strong>
                </div>
                <div>
                  CLIENT: <strong>{printHydro.client?.company_name}</strong>
                </div>
                <div className="text-[10px]">
                  {printHydro.client?.address_line1} {printHydro.client?.city}{" "}
                  {printHydro.client?.pincode}
                </div>
              </div>
              <div className="p-2 space-y-1">
                <div>P.O. Sequence No.: <strong className="font-mono">{printHydro.po_no ?? "—"}</strong></div>
                <div>P.O. QTY.: <strong>{printHydro.po_qty ?? "—"} NOS</strong></div>
                <div>Our Ch. No.: <strong className="font-mono">{printHydro.challan_no ?? "—"}</strong></div>
                <div>Date of Test: <strong>{printHydro.test_date}</strong></div>
              </div>
            </div>

            <div className="font-semibold text-[11px]">
              Hydrostatic Test Plan : {printHydro.test_plan_ref}
            </div>

            <table className="w-full border-collapse border border-slate-400 text-[11px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 p-1.5 text-left">Description</th>
                  <th className="border border-slate-400 p-1.5 text-center">HEAT CODE</th>
                  <th className="border border-slate-400 p-1.5 text-center">Qty</th>
                  <th className="border border-slate-400 p-1.5 text-center">
                    Test Pressure in KG/CM²
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-400 p-2 space-y-0.5">
                    <div className="font-semibold">
                      {printHydro.pieces?.[0]?.piece?.po_line?.component?.name}{" "}
                      {printHydro.pieces?.[0]?.piece?.po_line?.component?.size_label}
                    </div>
                    <div>
                      {printHydro.pieces?.[0]?.piece?.po_line?.component?.base_drawing_no}{" "}
                      {printHydro.pieces?.[0]?.piece?.po_line?.component?.drawing_rev}
                    </div>
                    <div>
                      Material:{" "}
                      {printHydro.pieces?.[0]?.piece?.po_line?.variant?.material_grade ?? "FG260"}
                    </div>
                    <div>
                      SR. NO.:{" "}
                      {(printHydro.pieces ?? [])
                        .map((x) => `JAI/${x.piece?.jai_serial_no}`)
                        .join(", ")}
                    </div>
                  </td>
                  <td className="border border-slate-400 p-2 text-center font-mono">
                    {(printHydro.pieces ?? []).map((x, idx) => (
                      <div key={idx}>{x.piece?.heat_no}</div>
                    ))}
                  </td>
                  <td className="border border-slate-400 p-2 text-center">
                    {printHydro.pieces?.length ?? printHydro.ok_qty}
                  </td>
                  <td className="border border-slate-400 p-2 text-center font-semibold">
                    {printHydro.test_pressure_kgcm2}
                  </td>
                </tr>
              </tbody>
            </table>

            <table className="w-full border-collapse border border-slate-400 text-[11px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 p-1">Pressure Gauge Range</th>
                  <th className="border border-slate-400 p-1">Gauge Ident No.</th>
                  <th className="border border-slate-400 p-1">Calibration Date</th>
                  <th className="border border-slate-400 p-1">Calibration Due Date</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-400 p-1 text-center">
                    {printHydro.gauge?.measuring_range ?? "0 - 100 KG / CM²"}
                  </td>
                  <td className="border border-slate-400 p-1 text-center font-mono">
                    {printHydro.gauge?.ident_no}
                  </td>
                  <td className="border border-slate-400 p-1 text-center">
                    {printHydro.gauge_cal_date_snap}
                  </td>
                  <td className="border border-slate-400 p-1 text-center">
                    {printHydro.gauge_due_date_snap}
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="flex justify-between text-[11px]">
              <span>Temperature: {printHydro.temperature}</span>
              <span>Duration: {printHydro.holding_minutes} Minutes</span>
              <span>Test Medium: {printHydro.test_medium}</span>
            </div>
            <div className="text-[11px] font-semibold">Remarks : {printHydro.remarks}</div>
            <div className="grid grid-cols-2 border border-slate-400 p-2 text-[11px] font-semibold">
              <div>Hydro Test OK Qty. : {printHydro.ok_qty ?? printHydro.pieces?.length} NOS.</div>
              <div>Leakage in Hydro Test Qty. - NIL</div>
            </div>
            <div className="flex justify-between items-end pt-2 text-[11px]">
              <div>
                <div className="font-semibold">JAI ENGINEERING &amp; REPAIRING WORKS Q.A.</div>
                <div className="mt-1">Date: {printHydro.witness_date ?? printHydro.test_date}</div>
              </div>
              <CompanyStamp label="Q.A. PASSED" />
              <div className="text-right font-semibold">K.S.B. Witness</div>
            </div>
          </div>
        )}
      </PrintFrame>

      {/* Printable Liquid Penetrant Test Certificate (JAI/DP/001) */}
      <PrintFrame
        open={Boolean(printLpt)}
        title={`LPT Certificate — ${printLpt?.certificate_no ?? ""}`}
        onClose={() => setPrintLpt(null)}
      >
        {printLpt && (
          <div className="space-y-3 text-xs border border-slate-500 p-4">
            <div className="flex justify-between items-start border-b border-slate-400 pb-2">
              <div>
                <div className="font-bold text-sm uppercase">
                  M/S JAI ENGINEERING AND REPAIRING WORKS
                </div>
                <div className="text-[11px]">
                  Gat No. 505, A/Post Palshi, Shirwal, Tal - Khandala, Dist - Satara - 412801
                </div>
              </div>
              <div className="font-mono text-[11px]">FORMATE NO :- {printLpt.format_code}</div>
            </div>
            <div className="text-center font-bold text-sm underline">
              LIQUID PENETRANT TEST CERTIFICATE
            </div>
            <div className="grid grid-cols-2 border border-slate-400 text-[11px]">
              <div className="p-2 border-r border-slate-400 space-y-1">
                <div>
                  Certificate No.:- <strong className="font-mono">{printLpt.certificate_no}</strong>
                </div>
                <div className="font-semibold">Client :- M/s :- {printLpt.client?.company_name}</div>
                <div>
                  {[printLpt.client?.address_line1, printLpt.client?.address_line2, printLpt.client?.city, printLpt.client?.pincode]
                    .filter(Boolean)
                    .join(", ")}
                </div>
              </div>
              <div className="p-2 space-y-1">
                <div>
                  P.O. Sequence No.: <strong className="font-mono">{printLpt.po_sequence_no ?? "—"}</strong>
                </div>
                <div>
                  KSB PO NO: <strong className="font-mono">{printLpt.ksb_po_no ?? "—"}</strong>
                </div>
                <div>Total Qty.: {printLpt.total_qty ?? printLpt.pieces_json?.length} NOS</div>
                <div>Our Ch. No.: {printLpt.our_challan_no ?? "—"} · Date: {printLpt.test_date}</div>
              </div>
            </div>

            <div className="text-[11px] font-semibold">
              Liquid Penetrant Test Procedure :- {printLpt.procedure_ref}
            </div>

            <table className="w-full border-collapse border border-slate-400 text-[11px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 p-1 text-left">Description</th>
                  <th className="border border-slate-400 p-1">Make</th>
                  <th className="border border-slate-400 p-1">Batch No</th>
                  <th className="border border-slate-400 p-1">Mfg. date</th>
                  <th className="border border-slate-400 p-1">Expiry date</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-400 p-1">Cleaner</td>
                  <td className="border border-slate-400 p-1 text-center">{printLpt.cleaner_make}</td>
                  <td className="border border-slate-400 p-1 text-center font-mono">{printLpt.cleaner_batch}</td>
                  <td className="border border-slate-400 p-1 text-center">{printLpt.cleaner_mfg}</td>
                  <td className="border border-slate-400 p-1 text-center">{printLpt.cleaner_expiry}</td>
                </tr>
                <tr>
                  <td className="border border-slate-400 p-1">Penetrant (Visible Solvent Removable)</td>
                  <td className="border border-slate-400 p-1 text-center">{printLpt.penetrant_make}</td>
                  <td className="border border-slate-400 p-1 text-center font-mono">{printLpt.penetrant_batch}</td>
                  <td className="border border-slate-400 p-1 text-center">{printLpt.penetrant_mfg}</td>
                  <td className="border border-slate-400 p-1 text-center">{printLpt.penetrant_expiry}</td>
                </tr>
                <tr>
                  <td className="border border-slate-400 p-1">Developer</td>
                  <td className="border border-slate-400 p-1 text-center">{printLpt.developer_make}</td>
                  <td className="border border-slate-400 p-1 text-center font-mono">{printLpt.developer_batch}</td>
                  <td className="border border-slate-400 p-1 text-center">{printLpt.developer_mfg}</td>
                  <td className="border border-slate-400 p-1 text-center">{printLpt.developer_expiry}</td>
                </tr>
              </tbody>
            </table>

            <div className="grid grid-cols-2 gap-1 text-[11px]">
              <div>Penetration Time: {printLpt.penetration_time}</div>
              <div>Acceptance Standard: {printLpt.acceptance_standard}</div>
              <div>Penetrant Bleed Out Time: {printLpt.bleed_out_time}</div>
              <div>Status Of Components: {printLpt.component_status}</div>
              <div>Temperature: {printLpt.temperature}</div>
              <div>Examination Area: {printLpt.examination_area}</div>
            </div>

            <table className="w-full border-collapse border border-slate-400 text-[11px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 p-1 text-left">Part Name</th>
                  <th className="border border-slate-400 p-1">Material Grade</th>
                  <th className="border border-slate-400 p-1">Qty.</th>
                  <th className="border border-slate-400 p-1">Heat No.</th>
                  <th className="border border-slate-400 p-1">Exam Date</th>
                  <th className="border border-slate-400 p-1">Result</th>
                </tr>
              </thead>
              <tbody>
                {(printLpt.pieces_json ?? []).map((row, i) => (
                  <tr key={i}>
                    <td className="border border-slate-400 p-1">{row.part_name}</td>
                    <td className="border border-slate-400 p-1 text-center">{row.material_grade}</td>
                    <td className="border border-slate-400 p-1 text-center">{row.qty}</td>
                    <td className="border border-slate-400 p-1 text-center font-mono">{row.heat_no}</td>
                    <td className="border border-slate-400 p-1 text-center">{row.exam_date}</td>
                    <td className="border border-slate-400 p-1 text-center font-bold">{row.result}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-between items-end pt-2 text-[11px]">
              <div>
                <div className="font-semibold">JAI ENGINEERING &amp; REPAIRING WORKS</div>
                <div className="mt-2 font-mono text-[10px]">
                  Level II- Certificate No. {printLpt.ndt_level2_cert_ref}
                </div>
              </div>
              <CompanyStamp label="NDT LEVEL II" />
              <div className="text-right font-semibold">K.S.B. PUMPS LTD</div>
            </div>
          </div>
        )}
      </PrintFrame>
    </div>
  );
}
