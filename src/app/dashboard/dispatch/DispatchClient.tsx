"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  createDeliveryChallanAction,
  createTaxInvoiceAction,
} from "@/lib/actions/operations";
import type {
  CastingPieceRow,
  DeliveryChallanRow,
  LockedPoConfig,
  PoOption,
  TaxInvoiceRow,
} from "@/lib/dal/operations";
import type { Customer } from "@/types/erp";
import { PrintFrame } from "@/components/PrintFrame";
import { CompanyStamp } from "@/components/CompanyStamp";
import { ProcessTrackBar, type CustomerTrack } from "@/components/ProcessTrackBar";
import { nextDocNo } from "@/lib/utils/inspection-defaults";
import { FileText, Printer, Receipt, Truck } from "lucide-react";

export function DispatchClient({
  pieces,
  challans,
  invoices,
  customers,
  poOptions,
  source,
  lockedPo,
  forcedTab,
}: {
  pieces: CastingPieceRow[];
  challans: DeliveryChallanRow[];
  invoices: TaxInvoiceRow[];
  customers: Customer[];
  poOptions: PoOption[];
  source: "supabase" | "preview";
  lockedPo?: LockedPoConfig;
  forcedTab?: "challans" | "invoices";
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTrack = (searchParams.get("track") as CustomerTrack | null) ?? "ALL";
  const initialTab = forcedTab ?? searchParams.get("tab");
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
  const [tab, setTab] = useState<"challans" | "invoices">(
    initialTab === "invoice" || initialTab === "invoices" ? "invoices" : "challans"
  );
  const [printChallan, setPrintChallan] = useState<DeliveryChallanRow | null>(null);
  const [printInvoice, setPrintInvoice] = useState<TaxInvoiceRow | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const activePo = poOptions.find((po) => po.id === selectedPoId);

  const dispatchablePieces = pieces.filter((p) => {
    const active =
      p.current_status !== "DISPATCHED_BILLABLE" &&
      p.current_status !== "RETURNED_NON_BILLABLE";
    if (!active) return false;
    if (track === "KSB" && p.po_line?.purchase_order?.flow_type !== "DIRECT") return false;
    if (track === "JSONS" && p.po_line?.purchase_order?.flow_type !== "FOUNDRY_MEDIATED") return false;
    if (selectedPoId && p.po_line?.purchase_order?.id !== selectedPoId) return false;
    if (selectedPoLineId && p.po_line_item_id !== selectedPoLineId) return false;
    return true;
  });

  const [selectedPieceIds, setSelectedPieceIds] = useState<string[]>([]);
  const [chForm, setChForm] = useState(() => ({
    challan_no: nextDocNo(
      lockedPo?.existingDocNos?.challan ?? challans.map((c) => c.challan_no),
      "26/645"
    ),
    challan_kind: "JOB_WORK_REGULAR" as "JOB_WORK_REGULAR" | "NON_BILLABLE_RETURN",
    challan_date: new Date().toISOString().slice(0, 10),
    consignee_id: lockedPo?.customer_id ?? customers[1]?.id ?? customers[0]?.id ?? "",
    po_no: lockedPo?.ksb_po_no ?? "",
    po_date: lockedPo?.ksb_po_date ?? "",
    jsons_po_no:
      lockedPo?.foundry_po_ref ??
      dispatchablePieces[0]?.jsons_po_seq_ref ??
      dispatchablePieces[0]?.po_line?.jsons_po_seq_no ??
      "",
    product_code: dispatchablePieces[0]?.po_line?.product_code ?? "",
    draw_ref_no: dispatchablePieces[0]?.po_line?.draw_ref_no ?? "",
    vehicle_no: "",
    ok_qty: 0,
    crack_qty: 0,
    raw_code_ref:
      dispatchablePieces[0]?.po_line?.raw_material_code ??
      dispatchablePieces[0]?.po_line?.variant?.raw_code ??
      "",
    remarks: "",
  }));

  const poPieceIds = new Set(
    pieces
      .filter((p) => !activePo || p.po_line?.purchase_order?.id === activePo.id)
      .map((p) => p.id)
  );
  const filteredChallans = challans.filter((c) => {
    if (activePo) {
      const matchedByPiece = (c.pieces ?? []).some(
        (cp) => cp.piece?.id && poPieceIds.has(cp.piece.id)
      );
      const matchedByPo =
        Boolean(c.po_no) &&
        (c.po_no === activePo.ksb_po_no || c.po_no!.startsWith(`${activePo.ksb_po_no}/`));
      if (!matchedByPiece && !matchedByPo) return false;
    }
    if (challanFilter && !c.challan_no.toLowerCase().includes(challanFilter.toLowerCase())) {
      return false;
    }
    return true;
  });
  const poChallanIds = new Set(filteredChallans.map((c) => c.id));
  const filteredInvoices = invoices.filter((inv) => {
    if (activePo) {
      const matchesPo =
        inv.po_no === activePo.ksb_po_no ||
        inv.ksb_po_no === activePo.ksb_po_no ||
        poChallanIds.has(inv.challan_id);
      if (!matchesPo) return false;
    }
    return true;
  });
  const billableChallans = filteredChallans.filter(
    (c) => c.challan_kind === "JOB_WORK_REGULAR"
  );

  function buildInvoiceFieldsFromChallan(ch: DeliveryChallanRow, fallbackRate: number) {
    const firstPiece = ch.pieces?.[0]?.piece;
    const comp = firstPiece?.po_line?.component;
    const varnt = firstPiece?.po_line?.variant;
    const qty = (ch.ok_qty ?? 0) + (ch.crack_qty ?? 0) || ch.pieces?.length || 1;
    const desc = comp
      ? `${comp.name.toUpperCase()} ${comp.size_label} (${varnt?.material_grade ?? "FG260"})\nDRG NO - ${comp.base_drawing_no} ${comp.drawing_rev ?? ""}\n(${varnt?.in_code ?? ""})${ch.draw_ref_no ? `\n${ch.draw_ref_no}` : ""}${ch.product_code ? `\nPC-${ch.product_code}` : ""}`
      : "JOB WORK MACHINING";
    return {
      challan_id: ch.id,
      customer_id: ch.consignee_id,
      po_no: ch.jsons_po_no || ch.po_no || lockedPo?.ksb_po_no || "",
      ksb_po_no: ch.jsons_po_no ? (ch.po_no ?? lockedPo?.ksb_po_no ?? "") : "",
      po_date: ch.po_date ?? lockedPo?.ksb_po_date ?? "",
      product_code: ch.product_code ?? "",
      draw_ref_no: ch.draw_ref_no ?? "",
      material_description: desc.trim(),
      quantity: qty,
      rate_inr: Number(firstPiece?.po_line?.unit_rate_inr ?? fallbackRate),
    };
  }

  const [invForm, setInvForm] = useState(() => {
    const firstCh = billableChallans[0];
    const base = {
      invoice_no: nextDocNo(
        lockedPo?.existingDocNos?.invoice ?? invoices.map((i) => i.invoice_no),
        "26-27/645"
      ),
      invoice_date: new Date().toISOString().slice(0, 10),
      challan_id: firstCh?.id ?? "",
      customer_id:
        firstCh?.consignee_id ?? lockedPo?.customer_id ?? customers[1]?.id ?? customers[0]?.id ?? "",
      po_no: firstCh?.po_no ?? lockedPo?.ksb_po_no ?? "",
      po_date: firstCh?.po_date ?? lockedPo?.ksb_po_date ?? "",
      ksb_po_no: "",
      product_code: "",
      draw_ref_no: "",
      hsn_code: "",
      material_description: "",
      quantity: 4,
      rate_inr: 4285,
      sgst_rate: 9,
      cgst_rate: 9,
      igst_rate: 0,
    };
    return firstCh ? { ...base, ...buildInvoiceFieldsFromChallan(firstCh, base.rate_inr) } : base;
  });

  function togglePiece(id: string) {
    const next = selectedPieceIds.includes(id)
      ? selectedPieceIds.filter((x) => x !== id)
      : [...selectedPieceIds, id];
    setSelectedPieceIds(next);
    const chosen = dispatchablePieces.filter((p) => next.includes(p.id));
    const cracks = chosen.filter((p) => p.current_status === "CRACK_REJECTED").length;
    const oks = chosen.length - cracks;
    const first = chosen[0];
    setChForm((prev) => ({
      ...prev,
      ok_qty: oks,
      crack_qty: cracks,
      po_no: prev.po_no || first?.po_line?.purchase_order?.ksb_po_no || "",
      po_date: prev.po_date || first?.po_line?.purchase_order?.ksb_po_date || "",
      raw_code_ref:
        prev.raw_code_ref ||
        first?.po_line?.raw_material_code ||
        first?.po_line?.variant?.raw_code ||
        "",
      jsons_po_no:
        prev.jsons_po_no || first?.jsons_po_seq_ref || first?.po_line?.jsons_po_seq_no || "",
      product_code: prev.product_code || first?.po_line?.product_code || "",
      draw_ref_no: prev.draw_ref_no || first?.po_line?.draw_ref_no || "",
    }));
  }

  function handleSelectChallanForInvoice(challanId: string) {
    const ch = billableChallans.find((c) => c.id === challanId);
    if (!ch) {
      setInvForm((p) => ({ ...p, challan_id: challanId }));
      return;
    }
    setInvForm((p) => ({
      ...p,
      ...buildInvoiceFieldsFromChallan(ch, p.rate_inr),
    }));
  }

  function handleCreateChallan(e: React.FormEvent) {
    e.preventDefault();
    if (selectedPieceIds.length === 0) {
      setErr("Select at least one casting piece to dispatch.");
      return;
    }
    setErr(null);
    setOkMsg(null);
    startTransition(async () => {
      const res = await createDeliveryChallanAction({
        ...chForm,
        piece_ids: selectedPieceIds,
      });
      if (!res.ok) {
        setErr(res.error || "Failed to create Delivery Challan");
        return;
      }
      setOkMsg(`Delivery Challan ${chForm.challan_no} created.`);
      setChForm((prev) => ({
        ...prev,
        challan_no: nextDocNo([prev.challan_no], prev.challan_no),
      }));
      setSelectedPieceIds([]);
      router.refresh();
    });
  }

  function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setOkMsg(null);
    startTransition(async () => {
      const res = await createTaxInvoiceAction(invForm);
      if (!res.ok) {
        setErr(res.error || "Failed to create Tax Invoice");
        return;
      }
      setOkMsg(`Tax Invoice ${invForm.invoice_no} generated.`);
      setInvForm((prev) => ({
        ...prev,
        invoice_no: nextDocNo([prev.invoice_no], prev.invoice_no),
      }));
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      {!lockedPo && (
        <>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Delivery Challans (26/NNN &amp; NB-26/NNN) &amp; Tax Invoices
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Generate Billable &amp; Non-Billable Delivery Challans and GST Tax Invoices matching Jai Engineering&apos;s printed formats.
            </p>
          </div>

          <ProcessTrackBar
            track={track}
            onTrackChange={setTrack}
            activeStep={tab === "invoices" ? 6 : 5}
            poOptions={poOptions}
            selectedPoId={selectedPoId}
            onPoChange={(poId) => {
              setSelectedPoId(poId);
              setSelectedPieceIds([]);
            }}
            selectedPoLineId={selectedPoLineId}
            onPoLineChange={(lineId) => {
              setSelectedPoLineId(lineId);
              setSelectedPieceIds([]);
            }}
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
            onChange={(e) => {
              setSelectedPoLineId(e.target.value);
              setSelectedPieceIds([]);
            }}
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

      {!forcedTab && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setTab("challans");
              setErr(null);
              setOkMsg(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium border ${
              tab === "challans"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-300"
            }`}
          >
            Delivery Challans ({filteredChallans.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("invoices");
              setErr(null);
              setOkMsg(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium border ${
              tab === "invoices"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-300"
            }`}
          >
            Tax Invoices ({filteredInvoices.length})
          </button>
        </div>
      )}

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

      {tab === "challans" ? (
        <div className="space-y-5">
          <form
            onSubmit={handleCreateChallan}
            className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
          >
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Truck className="h-4 w-4 text-emerald-600" />
              New Delivery Challan
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Challan Kind</label>
                <select
                  value={chForm.challan_kind}
                  onChange={(e) => {
                    const kind = e.target.value as
                      | "JOB_WORK_REGULAR"
                      | "NON_BILLABLE_RETURN";
                    setChForm((p) => ({
                      ...p,
                      challan_kind: kind,
                      challan_no: nextDocNo(
                        challans.map((c) => c.challan_no),
                        kind === "NON_BILLABLE_RETURN" ? "NB-26/35" : "26/645"
                      ),
                    }));
                  }}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                >
                  <option value="JOB_WORK_REGULAR">Billable (26/NNN)</option>
                  <option value="NON_BILLABLE_RETURN">Non-Billable Return (NB-26/NNN)</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Challan No. *</label>
                <input
                  required
                  value={chForm.challan_no}
                  onChange={(e) => setChForm((p) => ({ ...p, challan_no: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Challan Date *</label>
                <input
                  required
                  type="date"
                  value={chForm.challan_date}
                  onChange={(e) => setChForm((p) => ({ ...p, challan_date: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Consignee *</label>
                <select
                  value={chForm.consignee_id}
                  onChange={(e) => setChForm((p) => ({ ...p, consignee_id: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.company_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">P.O. No.</label>
                <input
                  value={chForm.po_no}
                  onChange={(e) => setChForm((p) => ({ ...p, po_no: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">P.O. Date</label>
                <input
                  type="date"
                  value={chForm.po_date}
                  onChange={(e) => setChForm((p) => ({ ...p, po_date: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">OK Qty</label>
                <input
                  type="number"
                  min={0}
                  value={chForm.ok_qty}
                  onChange={(e) => setChForm((p) => ({ ...p, ok_qty: Number(e.target.value) }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Blow Holes Qty</label>
                <input
                  type="number"
                  min={0}
                  value={chForm.crack_qty}
                  onChange={(e) =>
                    setChForm((p) => ({ ...p, crack_qty: Number(e.target.value) }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Vehicle No. (Optional)
                </label>
                <input
                  value={chForm.vehicle_no}
                  onChange={(e) =>
                    setChForm((p) => ({ ...p, vehicle_no: e.target.value.toUpperCase() }))
                  }
                  placeholder="e.g. MH-11-AB-1234"
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono uppercase"
                />
              </div>
              {chForm.challan_kind === "NON_BILLABLE_RETURN" && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Raw Code</label>
                  <input
                    value={chForm.raw_code_ref}
                    onChange={(e) =>
                      setChForm((p) => ({ ...p, raw_code_ref: e.target.value }))
                    }
                    placeholder="IN070618"
                    className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                  />
                </div>
              )}
              <div className="sm:col-span-3">
                <label className="block font-medium text-slate-700 mb-1">
                  Challan Note / Remarks
                </label>
                <input
                  value={chForm.remarks}
                  onChange={(e) => setChForm((p) => ({ ...p, remarks: e.target.value }))}
                  placeholder="e.g. Found crack at outer O.D. Hence sending back as it is."
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
            </div>

            <div className="text-xs">
              <div className="font-medium text-slate-700 mb-1.5">
                Select Serialized Pieces for Challan ({dispatchablePieces.length} available):
              </div>
              {dispatchablePieces.length === 0 ? (
                <div className="text-slate-500">
                  {source === "preview"
                    ? "Connect Supabase to dispatch castings."
                    : "No pending castings available for dispatch."}
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {dispatchablePieces.map((p) => {
                    const checked = selectedPieceIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => togglePiece(p.id)}
                        className={`rounded border px-2.5 py-1.5 font-mono text-xs ${
                          checked
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-white text-slate-700 border-slate-300"
                        }`}
                      >
                        Sr.No.{p.jai_serial_no} ({p.heat_no}) · {p.current_status}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isPending}
                className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {isPending ? "Saving..." : "Issue Delivery Challan"}
              </button>
            </div>
          </form>

          {/* Challans List */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FileText className="h-4 w-4 text-emerald-600" />
              Issued Delivery Challans ({challans.length})
            </h3>
            <div className="space-y-2">
              {filteredChallans.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-bold text-slate-900">{c.challan_no}</span>{" "}
                    <span
                      className={`ml-1 rounded px-1.5 py-0.5 text-[10px] font-semibold border ${
                        c.challan_kind === "NON_BILLABLE_RETURN"
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : "bg-emerald-50 text-emerald-800 border-emerald-200"
                      }`}
                    >
                      {c.challan_kind === "NON_BILLABLE_RETURN" ? "NON-BILLABLE" : "BILLABLE"}
                    </span>{" "}
                    · {c.consignee?.company_name} · PO {c.po_no ?? "—"} · Date {c.challan_date}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPrintChallan(c)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print Challan
                  </button>
                </div>
              ))}
              {challans.length === 0 && (
                <div className="text-xs text-slate-500">No Delivery Challans issued yet.</div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <form
            onSubmit={handleCreateInvoice}
            className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
          >
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Receipt className="h-4 w-4 text-blue-600" />
              Generate Tax Invoice (from Billable Delivery Challan)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Billable Challan *
                </label>
                <select
                  required
                  value={invForm.challan_id}
                  onChange={(e) => handleSelectChallanForInvoice(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                >
                  <option value="">Select Challan...</option>
                  {billableChallans.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.challan_no} ({c.challan_date}) — {c.consignee?.company_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Invoice No. *</label>
                <input
                  required
                  value={invForm.invoice_no}
                  onChange={(e) => setInvForm((p) => ({ ...p, invoice_no: e.target.value }))}
                  placeholder="26-27/645"
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Invoice Date *</label>
                <input
                  required
                  type="date"
                  value={invForm.invoice_date}
                  onChange={(e) => setInvForm((p) => ({ ...p, invoice_date: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">HSN Code (Optional)</label>
                <input
                  value={invForm.hsn_code}
                  onChange={(e) => setInvForm((p) => ({ ...p, hsn_code: e.target.value }))}
                  placeholder="Optional (e.g. 9988)"
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">
                  Material Description *
                </label>
                <textarea
                  required
                  rows={2}
                  value={invForm.material_description}
                  onChange={(e) =>
                    setInvForm((p) => ({ ...p, material_description: e.target.value }))
                  }
                  placeholder="SUCTION CASING H D A 50 (FG260)&#10;DRG NO - P25948-00 REV-15 (IN071744)"
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Quantity *</label>
                <input
                  required
                  type="number"
                  min={1}
                  value={invForm.quantity}
                  onChange={(e) =>
                    setInvForm((p) => ({ ...p, quantity: Number(e.target.value) }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Rate (INR) *</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={invForm.rate_inr}
                  onChange={(e) =>
                    setInvForm((p) => ({ ...p, rate_inr: Number(e.target.value) }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">SGST %</label>
                <input
                  type="number"
                  step="0.01"
                  value={invForm.sgst_rate}
                  onChange={(e) =>
                    setInvForm((p) => ({ ...p, sgst_rate: Number(e.target.value) }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">CGST %</label>
                <input
                  type="number"
                  step="0.01"
                  value={invForm.cgst_rate}
                  onChange={(e) =>
                    setInvForm((p) => ({ ...p, cgst_rate: Number(e.target.value) }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">IGST %</label>
                <input
                  type="number"
                  step="0.01"
                  value={invForm.igst_rate}
                  onChange={(e) =>
                    setInvForm((p) => ({ ...p, igst_rate: Number(e.target.value) }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isPending}
                className="rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {isPending ? "Generating..." : "Create Tax Invoice"}
              </button>
            </div>
          </form>

          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Generated Tax Invoices ({filteredInvoices.length})
            </h3>
            <div className="space-y-2">
              {filteredInvoices.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-bold text-slate-900">{inv.invoice_no}</span> ·{" "}
                    Challan {inv.challan?.challan_no} · {inv.customer?.company_name} · Qty{" "}
                    {inv.quantity} · Grand Total{" "}
                    <strong className="num">
                      ₹{Number(inv.grand_total_inr).toLocaleString("en-IN")}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPrintInvoice(inv)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print Tax Invoice
                  </button>
                </div>
              ))}
              {filteredInvoices.length === 0 && (
                <div className="text-xs text-slate-500">No Tax Invoices generated yet.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Printable Delivery Challan */}
      <PrintFrame
        open={Boolean(printChallan)}
        title={`Delivery Challan — ${printChallan?.challan_no ?? ""}`}
        onClose={() => setPrintChallan(null)}
      >
        {printChallan && (() => {
          const first = printChallan.pieces?.[0]?.piece;
          const comp = first?.po_line?.component;
          const varnt = first?.po_line?.variant;
          const totalQty =
            (printChallan.ok_qty ?? 0) + (printChallan.crack_qty ?? 0) ||
            printChallan.pieces?.length ||
            0;
          return (
            <div className="min-h-[272mm] flex flex-col justify-between text-xs border-2 border-slate-700 p-4">
              <div className="space-y-3">
              <div className="text-center border-b border-slate-600 pb-2">
                <div className="text-lg font-bold uppercase tracking-wide">
                  JAI ENGINEERING &amp; REPAIRING WORKS
                </div>
                <div className="text-[11px]">
                  Works Add : Gat No.505, A/p : Palashi, Tal. Khandala, Dist. Satara - 412 801
                </div>
                <div className="text-[11px]">
                  Email : jaiengineering123@rediffmail.com &nbsp;·&nbsp; Mob.: 9082965176 / 9226784256
                </div>
              </div>

              <div className="grid grid-cols-2 border border-slate-600 text-[11px]">
                <div className="p-2.5 border-r border-slate-600 space-y-0.5">
                  <div className="font-semibold">To, M/s. {printChallan.consignee?.company_name}</div>
                  <div>{printChallan.consignee?.address_line1}</div>
                  <div>
                    {printChallan.consignee?.city} {printChallan.consignee?.pincode}
                  </div>
                </div>
                <div className="p-2.5 space-y-1">
                  <div className="font-bold text-sm text-center border-b border-slate-400 pb-1">
                    Delivery Challan{" "}
                    {printChallan.challan_kind === "NON_BILLABLE_RETURN"
                      ? "(NON-BILLABLE)"
                      : ""}
                  </div>
                  <div className="flex justify-between">
                    <span>Challan No.: <strong className="font-mono">{printChallan.challan_no}</strong></span>
                    <span>Date: <strong>{printChallan.challan_date}</strong></span>
                  </div>
                  <div className="flex justify-between">
                    <span>P.O.No.: <strong className="font-mono">{printChallan.po_no ?? "—"}</strong></span>
                    <span>Date: <strong>{printChallan.po_date ?? "—"}</strong></span>
                  </div>
                  {printChallan.vehicle_no && (
                    <div>
                      Vehicle No.: <strong className="font-mono">{printChallan.vehicle_no}</strong>
                    </div>
                  )}
                </div>
              </div>

              <table className="w-full border-collapse border border-slate-600 text-xs">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-600 p-2 w-14">Sr. No.</th>
                    <th className="border border-slate-600 p-2 text-left">Description</th>
                    <th className="border border-slate-600 p-2 w-28 text-center">Quantity</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="h-[155mm]">
                    <td className="border border-slate-600 p-2.5 text-center align-top">1</td>
                    <td className="border border-slate-600 p-3 space-y-2 align-top">
                      <div className="font-semibold text-sm">
                        {comp?.name} {comp?.size_label} ({varnt?.material_grade ?? "FG260"})
                      </div>
                      <div className="font-mono">
                        {comp?.base_drawing_no} {comp?.drawing_rev}
                      </div>
                      <div className="font-mono">
                        [{varnt?.in_code ?? "—"}]
                        {printChallan.draw_ref_no ? ` ${printChallan.draw_ref_no}` : ""}
                        {printChallan.raw_code_ref ? ` Raw Code - ${printChallan.raw_code_ref}` : ""}
                      </div>
                      {printChallan.product_code && (
                        <div className="font-mono">PC - {printChallan.product_code}</div>
                      )}
                      {printChallan.jsons_po_no && (
                        <div className="font-mono text-[11px] space-y-0.5">
                          <div>KSB P.O. - {printChallan.po_no ?? "—"}</div>
                          <div>Jsons P.O. - {printChallan.jsons_po_no}</div>
                        </div>
                      )}
                      {printChallan.pieces && printChallan.pieces.length > 0 && printChallan.jsons_po_no && (
                        <div className="font-mono text-[11px] pt-1">
                          Heat NO. -{" "}
                          {printChallan.pieces
                            .map((x) => `${x.piece?.heat_no ?? ""} (1 Nos)`)
                            .join(", ")}
                        </div>
                      )}
                      {printChallan.challan_kind === "JOB_WORK_REGULAR" ? (
                        <div className="pt-3 space-y-0.5 font-mono">
                          <div>OK - {printChallan.ok_qty ?? totalQty} NOS</div>
                          {(printChallan.crack_qty ?? 0) > 0 && (
                            <div>Crack - {printChallan.crack_qty} NOS</div>
                          )}
                        </div>
                      ) : null}
                      {printChallan.remarks && (
                        <div className="pt-2 font-medium">Note: {printChallan.remarks}</div>
                      )}
                    </td>
                    <td className="border border-slate-600 p-2.5 text-center align-top font-bold">
                      {totalQty} NOS
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={2} className="border border-slate-600 p-2 font-bold text-left">
                      <div className="flex justify-between items-center">
                        <span>GST No.: 27AAPFJ7138K1ZQ</span>
                        <span>TOTAL</span>
                      </div>
                    </td>
                    <td className="border border-slate-600 p-2 text-center font-bold">
                      {totalQty} NOS
                    </td>
                  </tr>
                </tbody>
              </table>
              </div>

              <div className="flex justify-between pt-8 text-[11px] font-semibold">
                <div>Receiver&apos;s Signature</div>
                <div>For JAI ENGINEERING &amp; REPAIRING WORKS — Authorised Signature</div>
              </div>
            </div>
          );
        })()}
      </PrintFrame>

      {/* Printable Tax Invoice (INVOICE.pdf) */}
      <PrintFrame
        open={Boolean(printInvoice)}
        title={`Tax Invoice — ${printInvoice?.invoice_no ?? ""}`}
        onClose={() => setPrintInvoice(null)}
      >
        {printInvoice && (
          <div className="min-h-[272mm] flex flex-col space-y-3 text-xs">
            <div className="text-center pb-2">
              <div className="text-lg font-bold uppercase tracking-wide">
                JAI ENGINEERING &amp; REPAIRING WORKS
              </div>
              <div className="text-[11px]">
                Gat No.505, A/P - Palshi, Shirwal, Tal. Khandala, Dist. Satara - 412801.
              </div>
              <div className="text-[11px]">
                jaiengineering123@rediffmail.com &nbsp;·&nbsp; 9226784256 / 9082965176
              </div>
              <div className="text-[11px] font-semibold">GST No.: 27AAPFJ7138K1ZQ</div>
            </div>

            <div className="flex-1 flex flex-col border border-slate-600">
              <div className="text-center font-bold border-b border-slate-600 py-1 bg-slate-100">
                TAX INVOICE
              </div>
              <div className="grid grid-cols-2 border-b border-slate-600 text-[11px]">
                <div className="p-2 border-r border-slate-600 font-semibold">
                  GST NO:- 27AAPFJ7138K1ZQ
                </div>
                <div className="p-2 font-semibold">PAN NO:- AAPFJ7138K</div>
              </div>
              <div className="grid grid-cols-2 border-b border-slate-600 text-[11px]">
                <div className="p-2.5 border-r border-slate-600 space-y-0.5">
                  <div className="font-bold">SOLD TO PARTY</div>
                  <div className="font-semibold">M/s :- {printInvoice.customer?.company_name}</div>
                  <div>{printInvoice.customer?.address_line1}</div>
                  <div>
                    {printInvoice.customer?.city} {printInvoice.customer?.pincode}
                  </div>
                  <div>GST NO:- {printInvoice.customer?.gstin ?? "—"}</div>
                </div>
                <div className="p-2.5 space-y-1">
                  <div className="flex justify-between">
                    <span>INVOICE NO :- <strong className="font-mono">{printInvoice.invoice_no}</strong></span>
                    <span>DATE :- {printInvoice.invoice_date}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>CHALLAN NO :- <strong className="font-mono">{printInvoice.challan?.challan_no}</strong></span>
                    <span>DATE :- {printInvoice.challan?.challan_date}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>PO NO :- <strong className="font-mono">{printInvoice.po_no ?? "—"}</strong></span>
                    <span>DATE :- {printInvoice.po_date ?? "—"}</span>
                  </div>
                  {printInvoice.ksb_po_no && (
                    <div>
                      KSB PO :- <strong className="font-mono">{printInvoice.ksb_po_no}</strong>
                    </div>
                  )}
                </div>
              </div>

              <table className="w-full border-collapse text-[11px] flex-1">
                <thead>
                  <tr className="border-b border-slate-600 bg-slate-50">
                    <th className="p-1.5 border-r border-slate-600 w-12">SR. NO</th>
                    <th className="p-1.5 border-r border-slate-600 text-left">
                      MATERIAL DISCRIPTION
                    </th>
                    <th className="p-1.5 border-r border-slate-600 w-20">HSN CODE</th>
                    <th className="p-1.5 border-r border-slate-600 w-20 text-right">QUANTITY</th>
                    <th className="p-1.5 border-r border-slate-600 w-24 text-right">RATE</th>
                    <th className="p-1.5 w-28 text-right">AMOUNT</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-slate-600 h-[125mm]">
                    <td className="p-2.5 border-r border-slate-600 text-center align-top">1</td>
                    <td className="p-2.5 border-r border-slate-600 whitespace-pre-line align-top">
                      {printInvoice.material_description}
                    </td>
                    <td className="p-2.5 border-r border-slate-600 text-center align-top font-mono">
                      {printInvoice.hsn_code || ""}
                    </td>
                    <td className="p-2.5 border-r border-slate-600 text-right align-top num">
                      {printInvoice.quantity}
                    </td>
                    <td className="p-2.5 border-r border-slate-600 text-right align-top num">
                      {Number(printInvoice.rate_inr).toFixed(2)}
                    </td>
                    <td className="p-2.5 text-right align-top num font-semibold">
                      {Number(printInvoice.taxable_amount_inr).toFixed(2)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="grid grid-cols-2 text-[11px]">
                <div className="p-2 border-r border-slate-500 flex flex-col justify-between">
                  <div>
                    <div className="font-bold">TOTAL AMOUNT IN WORDS RUPEES:-</div>
                    <div className="mt-1 font-semibold">{printInvoice.amount_in_words}</div>
                  </div>
                  <div className="pt-8 font-semibold">RECEIVERS SIGNATURE</div>
                </div>
                <div>
                  <div className="grid grid-cols-2 border-b border-slate-400 px-2 py-1">
                    <span className="font-semibold">TOTAL</span>
                    <span className="text-right num">
                      {Number(printInvoice.taxable_amount_inr).toFixed(2)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 border-b border-slate-400 px-2 py-1">
                    <span>ADD: SGST {printInvoice.sgst_rate}%</span>
                    <span className="text-right num">
                      {Number(printInvoice.sgst_amount_inr).toFixed(2)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 border-b border-slate-400 px-2 py-1">
                    <span>ADD: CGST {printInvoice.cgst_rate}%</span>
                    <span className="text-right num">
                      {Number(printInvoice.cgst_amount_inr).toFixed(2)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 border-b border-slate-400 px-2 py-1">
                    <span>ADD: IGST {printInvoice.igst_rate > 0 ? `${printInvoice.igst_rate}%` : ""}</span>
                    <span className="text-right num">
                      {printInvoice.igst_amount_inr > 0
                        ? Number(printInvoice.igst_amount_inr).toFixed(2)
                        : ""}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 border-b border-slate-500 px-2 py-1.5 font-bold bg-slate-50">
                    <span>GRAND TOTAL</span>
                    <span className="text-right num">
                      {Math.round(Number(printInvoice.grand_total_inr))}
                    </span>
                  </div>
                  <div className="p-2 text-right space-y-1">
                    <div className="font-semibold">For JAI ENGINEERING &amp; REPAIRING WORK</div>
                    <CompanyStamp label="Authorised" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </PrintFrame>
    </div>
  );
}
