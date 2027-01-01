"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  addPoLineItemAction,
  deletePoLineItemAction,
  logInwardBatchAction,
  updateInwardBatchAction,
} from "@/lib/actions/operations";
import type {
  CastingPieceRow,
  ComponentParamRow,
  DeliveryChallanRow,
  HydroCertificateRow,
  InspectionReportRow,
  InstrumentRow,
  InwardBatchDetailRow,
  LockedPoConfig,
  LptCertificateRow,
  PoBalanceRow,
  PoLineDetailRow,
  PoOption,
  TaxInvoiceRow,
} from "@/lib/dal/operations";
import type { MasterLookupRow } from "@/lib/dal/masters";
import type { OperatorOption } from "@/lib/dal/hrms";
import type { ComponentRecord, Customer } from "@/types/erp";
import { ProductionClient } from "@/app/dashboard/production/ProductionClient";
import { QualityClient } from "@/app/dashboard/quality/QualityClient";
import { DispatchClient } from "@/app/dashboard/dispatch/DispatchClient";
import { ComponentCombobox } from "@/components/ComponentCombobox";
import {
  buildInitialRegisterMeta,
  type InwardRegisterMeta,
} from "@/components/InwardRegisterFields";
import {
  buildDefaultInwardBatchDraft,
  buildEditableInwardBatchDraft,
  generatePieceDrafts,
  InlineInwardSection,
  toInwardBatchPayload,
  toInwardBatchUpdatePayload,
  type InwardBatchDraft,
} from "@/components/InlineInwardSection";
import { CommonInwardRegisterModal } from "@/components/CommonInwardRegisterModal";
import { DismissibleBanner } from "@/components/DismissibleBanner";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  Gauge,
  PackagePlus,
  Pencil,
  Plus,
  Trash2,
  Truck,
  Wrench,
  X,
} from "lucide-react";

interface PoHeader {
  id: string;
  flow_type: "DIRECT" | "FOUNDRY_MEDIATED";
  customer_id: string;
  end_oem_id: string;
  ksb_po_no: string;
  ksb_po_date: string | null;
  foundry_po_ref: string | null;
  payment_terms: string | null;
  delivery_terms: string | null;
  buyer_contact_name: string | null;
  priority: "NORMAL" | "P1" | "P2" | "P3" | "URGENT";
  financial_year: string;
  remarks: string | null;
  customer?: { id: string; company_name: string; short_name: string } | null;
  end_oem?: { id: string; company_name: string; short_name: string } | null;
}

type EnrichedLineItem = PoLineDetailRow & {
  component?: {
    id: string;
    name: string;
    size_label: string;
    base_drawing_no: string;
    drawing_rev: string | null;
    inpir_format_code?: string | null;
  } | null;
  variant?: {
    id: string;
    material_grade: string;
    in_code: string | null;
    raw_code: string | null;
    flange_standard: string | null;
    job_work_rate_inr: number;
  } | null;
};

export function PoWorkspaceClient({
  po,
  lineItems,
  balances,
  inwardBatches,
  pieces,
  instruments = [],
  reports,
  hydroCerts,
  lptCerts,
  challans,
  invoices,
  existingDocNos,
  customers = [],
  machineOptions = [],
  operatorOptions = [],
  catalogComponents,
  paramsByComponent = {},
}: {
  po: PoHeader;
  lineItems: EnrichedLineItem[];
  balances: PoBalanceRow[];
  inwardBatches: InwardBatchDetailRow[];
  pieces: CastingPieceRow[];
  instruments?: InstrumentRow[];
  reports: InspectionReportRow[];
  hydroCerts: HydroCertificateRow[];
  lptCerts: LptCertificateRow[];
  challans: DeliveryChallanRow[];
  invoices: TaxInvoiceRow[];
  existingDocNos?: LockedPoConfig["existingDocNos"];
  customers?: Customer[];
  machineOptions?: MasterLookupRow[];
  operatorOptions?: OperatorOption[];
  catalogComponents: ComponentRecord[];
  paramsByComponent?: Record<string, ComponentParamRow[]>;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const stageParam = Number(searchParams.get("stage") ?? "1");
  const [activeStage, setActiveStage] = useState<1 | 2 | 3 | 4 | 5 | 6>(
    stageParam >= 1 && stageParam <= 6 ? (stageParam as 1 | 2 | 3 | 4 | 5 | 6) : 1
  );
  const [isPending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [registerModalOpen, setRegisterModalOpen] = useState(false);

  function switchStage(stage: 1 | 2 | 3 | 4 | 5 | 6) {
    setActiveStage(stage);
    setErr(null);
    setOkMsg(null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (stage === 1) {
        url.searchParams.delete("stage");
      } else {
        url.searchParams.set("stage", String(stage));
      }
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }

  const track = po.flow_type === "FOUNDRY_MEDIATED" ? "JSONS" : "KSB";
  const balMap = new Map(balances.map((b) => [b.po_line_item_id, b]));

  function buildNewLineRegisterMeta(fields: {
    component_id: string;
    variant_id: string;
    raw_material_code: string;
    flange_standard_override: string;
    unit_rate_inr: string;
    delivery_date: string;
  }): InwardRegisterMeta {
    const comp = catalogComponents.find((c) => c.id === fields.component_id);
    const v = comp?.variants?.find((x) => x.id === fields.variant_id) ?? comp?.variants?.[0];
    return buildInitialRegisterMeta({
      company: po.customer?.short_name,
      plant: po.end_oem?.short_name,
      rawCode: fields.raw_material_code || v?.raw_code,
      poNo: po.ksb_po_no,
      poDate: po.ksb_po_date,
      description: comp?.name,
      size: comp?.size_label,
      despatchMonth: fields.delivery_date ? fields.delivery_date.slice(0, 7) : undefined,
      flangeDetails: fields.flange_standard_override || v?.flange_standard,
      drawingNo: comp?.base_drawing_no,
      drawingRev: comp?.drawing_rev,
      subMachiningDrg: comp?.execution_drawing_no,
      executionFormulaNote: comp?.execution_formula_note,
      connectionDrilling: comp?.connection_drilling_opts,
      inCode: v?.in_code,
      material: v?.material_grade,
      taperSize: comp?.stage_taper_spec,
      noOfHoles: comp?.stage_drill_holes,
      drillDist: comp?.stage_drill_dist_mm,
      qualityClass: v?.quality_class ?? comp?.default_quality_class,
      rate: Number(fields.unit_rate_inr) || v?.job_work_rate_inr || 0,
      priority: po.priority,
      requiresWr: comp?.requires_wr,
      wrSize: comp?.wr_size_spec,
      wrInCode: comp?.wr_in_code,
      requiresThrottle: comp?.requires_throttle,
      throttleSpec: comp?.throttle_spec,
      throttleInCode: comp?.throttle_in_code,
      hgNoOfHoles: comp?.hg_no_of_holes,
      hgBoreDia: comp?.hg_bore_dia,
      deliveryDate: fields.delivery_date || undefined,
      params: paramsByComponent[fields.component_id] ?? [],
      remark: po.remarks,
    });
  }

  function buildLineRegisterMeta(line: EnrichedLineItem): InwardRegisterMeta {
    return buildInitialRegisterMeta({
      company: po.customer?.short_name,
      plant: po.end_oem?.short_name,
      rawCode: line.raw_material_code ?? line.variant?.raw_code,
      poNo: po.ksb_po_no,
      poDate: po.ksb_po_date,
      description: line.component?.name,
      size: line.component?.size_label,
      despatchMonth: line.ksb_despatch_month ?? line.ksb_required_month,
      flangeDetails: line.flange_standard_override ?? line.variant?.flange_standard,
      drawingNo: line.component?.base_drawing_no,
      drawingRev: line.component?.drawing_rev,
      subMachiningDrg: line.component?.execution_drawing_no,
      executionFormulaNote: line.component?.execution_formula_note,
      connectionDrilling: line.component?.connection_drilling_opts,
      inCode: line.variant?.in_code,
      material: line.variant?.material_grade,
      taperSize: line.component?.stage_taper_spec,
      noOfHoles: line.component?.stage_drill_holes,
      drillDist: line.component?.stage_drill_dist_mm,
      qualityClass: line.variant?.quality_class ?? line.component?.default_quality_class,
      rate: line.unit_rate_inr,
      priority: po.priority,
      requiresWr: line.component?.requires_wr,
      wrSize: line.component?.wr_size_spec,
      wrInCode: line.component?.wr_in_code,
      requiresThrottle: line.component?.requires_throttle,
      throttleSpec: line.component?.throttle_spec,
      throttleInCode: line.component?.throttle_in_code,
      hgNoOfHoles: line.component?.hg_no_of_holes,
      hgBoreDia: line.component?.hg_bore_dia,
      deliveryDate: line.delivery_date,
      params: paramsByComponent[line.component_id] ?? [],
      remark: line.remarks ?? po.remarks,
    });
  }

  // Add Component to PO modal (includes inline Log Inward section)
  const [addCompOpen, setAddCompOpen] = useState(false);
  const firstComp = catalogComponents[0];
  const firstVar = firstComp?.variants?.[0];
  const [newLine, setNewLine] = useState({
    line_item_no: String((lineItems.length + 1) * 10).padStart(5, "0"),
    component_id: firstComp?.id ?? "",
    variant_id: firstVar?.id ?? "",
    ksb_ordered_qty: "1",
    unit_rate_inr: String(firstVar?.job_work_rate_inr ?? 0),
    production_order_no: "",
    raw_material_code: firstVar?.raw_code ?? "",
    hydro_plan_ref: firstComp?.hydro_test_plan ?? "",
    flange_standard_override: firstVar?.flange_standard ?? "",
    delivery_date: "",
    product_code: "",
    jsons_po_seq_no: "",
    draw_ref_no: "",
  });
  const [newLineInwardDraft, setNewLineInwardDraft] = useState<InwardBatchDraft>(() =>
    buildDefaultInwardBatchDraft({
      qty: 1,
      poNo: po.ksb_po_no,
      enabled: true,
      registerMeta: buildInitialRegisterMeta({}),
    })
  );

  // Unified Log / Edit Inward modal for a specific PO Component
  const [inwardModal, setInwardModal] = useState<{
    mode: "create" | "edit";
    line: EnrichedLineItem;
    batch?: InwardBatchDetailRow;
    draft: InwardBatchDraft;
  } | null>(null);

  const lineStats = lineItems.map((ln) => {
    const bal = balMap.get(ln.id);
    const lineBatches = inwardBatches.filter((b) => b.po_line_item_id === ln.id);
    const linePieces = pieces.filter((p) => p.po_line_item_id === ln.id);
    const ordered = Number(ln.ksb_ordered_qty ?? 0);
    const batchRecd = lineBatches.reduce((sum, b) => sum + (b.received_qty ?? 0), 0);
    const recd =
      bal?.qty_received_total ?? (lineBatches.length > 0 ? batchRecd : linePieces.length);
    const disp = bal?.qty_dispatched_billable ?? 0;
    const nbRet = bal?.qty_returned_nb ?? 0;
    const balAtJai = bal?.bal_qty_at_jai ?? Math.max(0, recd - disp - nbRet);
    const pendingInward = Math.max(0, ordered - recd);
    const isFullyRecd = ordered > 0 && pendingInward === 0;
    const canLogInward = ordered > 0 && pendingInward > 0;
    return {
      ln,
      lineBatches,
      linePieces,
      ordered,
      recd,
      disp,
      nbRet,
      balAtJai,
      pendingInward,
      isFullyRecd,
      canLogInward,
    };
  });
  const lineStatMap = new Map(lineStats.map((s) => [s.ln.id, s]));

  function openAddComponentModal() {
    const comp = catalogComponents[0];
    const v = comp?.variants?.[0];
    const initialFields = {
      line_item_no: String((lineItems.length + 1) * 10).padStart(5, "0"),
      component_id: comp?.id ?? "",
      variant_id: v?.id ?? "",
      ksb_ordered_qty: "1",
      unit_rate_inr: String(v?.job_work_rate_inr ?? 0),
      production_order_no: "",
      raw_material_code: v?.raw_code ?? "",
      hydro_plan_ref: comp?.hydro_test_plan ?? "",
      flange_standard_override: v?.flange_standard ?? "",
      delivery_date: "",
      product_code: "",
      jsons_po_seq_no: "",
      draw_ref_no: "",
    };
    setNewLine(initialFields);
    setNewLineInwardDraft(
      buildDefaultInwardBatchDraft({
        qty: 1,
        poNo: po.ksb_po_no,
        enabled: true,
        registerMeta: buildNewLineRegisterMeta(initialFields),
      })
    );
    setErr(null);
    setAddCompOpen(true);
  }

  function openInwardForLine(line: EnrichedLineItem) {
    const stat = lineStatMap.get(line.id);
    const ordered = stat?.ordered ?? Number(line.ksb_ordered_qty ?? 0);
    const recd = stat?.recd ?? 0;
    const remaining = Math.max(0, ordered - recd);
    if (ordered <= 0) {
      setErr("Ordered Qty for this component is 0. Set Ordered Qty before logging inward.");
      return;
    }
    if (remaining <= 0) {
      setErr(`All ${ordered} ordered castings for Item ${line.line_item_no} are already received.`);
      return;
    }
    setInwardModal({
      mode: "create",
      line,
      draft: buildDefaultInwardBatchDraft({
        qty: remaining,
        poNo: po.ksb_po_no,
        enabled: true,
        existingCount: stat?.linePieces.length ?? 0,
        registerMeta: buildLineRegisterMeta(line),
      }),
    });
    setErr(null);
  }

  function openEditBatchModal(batch: InwardBatchDetailRow, line: EnrichedLineItem) {
    const batchPieces = pieces.filter((p) => p.inward_batch_id === batch.id);
    setInwardModal({
      mode: "edit",
      line,
      batch,
      draft: buildEditableInwardBatchDraft({
        batch,
        pieces: batchPieces,
        fallbackMeta: buildLineRegisterMeta(line),
        poNo: po.ksb_po_no,
      }),
    });
    setErr(null);
  }

  function handleAddLine(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const orderedQty = Math.max(0, Number(newLine.ksb_ordered_qty) || 0);
    if (newLineInwardDraft.enabled) {
      if (newLineInwardDraft.pieces.length > orderedQty) {
        setErr(
          `Inward Qty (${newLineInwardDraft.pieces.length}) cannot exceed Ordered Qty (${orderedQty}).`
        );
        return;
      }
      if (newLineInwardDraft.pieces.some((p) => !p.jai_serial_no.trim() || !p.heat_no.trim())) {
        setErr("Every logged inward piece requires both Job Sr. No. and Heat Code.");
        return;
      }
    }
    startTransition(async () => {
      const res = await addPoLineItemAction({
        purchase_order_id: po.id,
        ...newLine,
        flange_confirmed: true,
        inward_batch: newLineInwardDraft.enabled
          ? toInwardBatchPayload(newLineInwardDraft, po.flow_type)
          : null,
      });
      if (!res.ok) {
        setErr(res.error || "Failed to add component to PO.");
        return;
      }
      setAddCompOpen(false);
      setOkMsg(
        newLineInwardDraft.enabled
          ? `Component added to PO with ${newLineInwardDraft.pieces.length} inward piece(s) logged.`
          : "Component added to Purchase Order."
      );
      router.refresh();
    });
  }

  function handleDeleteLine(lineId: string) {
    setErr(null);
    startTransition(async () => {
      const res = await deletePoLineItemAction(lineId, po.id);
      if (!res.ok) {
        setErr(res.error || "Cannot remove component.");
        return;
      }
      setOkMsg("Removed component from PO.");
      router.refresh();
    });
  }

  function handleSaveInward(e: React.FormEvent) {
    e.preventDefault();
    if (!inwardModal) return;
    const { mode, line, batch, draft } = inwardModal;
    const stat = lineStatMap.get(line.id);
    if (draft.pieces.some((p) => !p.jai_serial_no.trim() || !p.heat_no.trim())) {
      setErr("Every piece requires both Job Sr. No. and Heat Code.");
      return;
    }

    if (mode === "edit" && batch) {
      const otherBatchesRecd = Math.max(0, (stat?.recd ?? 0) - Number(batch.received_qty ?? 0));
      const maxForBatch = Math.max(1, (stat?.ordered ?? Number(line.ksb_ordered_qty ?? 0)) - otherBatchesRecd);
      if (draft.pieces.length > maxForBatch) {
        setErr(
          `Batch piece count (${draft.pieces.length}) exceeds remaining PO allocation (${maxForBatch} of Ordered ${stat?.ordered ?? line.ksb_ordered_qty}).`
        );
        return;
      }
      setErr(null);
      startTransition(async () => {
        const res = await updateInwardBatchAction({
          id: batch.id,
          po_line_item_id: line.id,
          ...toInwardBatchUpdatePayload(draft, po.flow_type),
        });
        if (!res.ok) {
          setErr(res.error || "Failed to update inward batch.");
          return;
        }
        setInwardModal(null);
        setOkMsg(`Updated inward batch (${draft.pieces.length} pieces) under PO ${po.ksb_po_no}.`);
        router.refresh();
      });
      return;
    }

    const pending = stat?.pendingInward ?? 0;
    if (pending <= 0 || draft.pieces.length > pending) {
      setErr(
        `Cannot log ${draft.pieces.length} piece(s): only ${pending} pending inward against Ordered ${stat?.ordered ?? line.ksb_ordered_qty} (already Recd ${stat?.recd ?? 0}).`
      );
      return;
    }
    setErr(null);
    startTransition(async () => {
      const payload = toInwardBatchPayload(draft, po.flow_type);
      const res = await logInwardBatchAction({
        po_line_item_id: line.id,
        ...payload,
      });
      if (!res.ok) {
        setErr(res.error || "Failed to log inward batch.");
        return;
      }
      setInwardModal(null);
      setOkMsg(`Logged ${draft.pieces.length} serialized pieces under PO ${po.ksb_po_no}.`);
      router.refresh();
    });
  }

  const totalOrdered = lineStats.reduce((s, x) => s + x.ordered, 0);
  const totalRecd = lineStats.reduce((s, x) => s + x.recd, 0);
  const totalPendingInward = lineStats.reduce((s, x) => s + x.pendingInward, 0);
  const totalDisp = lineStats.reduce((s, x) => s + x.disp, 0);
  const totalBal = lineStats.reduce((s, x) => s + x.balAtJai, 0);

  const inpirReports = reports.filter((r) => r.report_kind === "INPIR");
  const pdiReports = reports.filter((r) => r.report_kind === "PDI");
  const inpirCount = inpirReports.length;
  const pdiCount = pdiReports.length;

  const lockedPo: LockedPoConfig = {
    id: po.id,
    ksb_po_no: po.ksb_po_no,
    ksb_po_date: po.ksb_po_date,
    foundry_po_ref: po.foundry_po_ref,
    flow_type: po.flow_type,
    customer_id: po.customer_id,
    end_oem_id: po.end_oem_id,
    existingDocNos,
  };

  const singlePoOptions: PoOption[] = [
    {
      id: po.id,
      ksb_po_no: po.ksb_po_no,
      ksb_po_date: po.ksb_po_date,
      flow_type: po.flow_type,
      customer_id: po.customer_id,
      customer_name: po.customer?.short_name ?? "—",
      end_oem_id: po.end_oem_id,
      end_oem_name: po.end_oem?.short_name ?? "—",
      priority: po.priority,
      lines: lineItems.map((l) => ({
        po_line_item_id: l.id,
        line_item_no: l.line_item_no,
        component_id: l.component_id,
        component_name: l.component?.name ?? "Component",
        size_label: l.component?.size_label ?? "",
        base_drawing_no: l.component?.base_drawing_no ?? "",
        drawing_rev: l.component?.drawing_rev ?? null,
        inpir_format_code: l.component?.inpir_format_code ?? null,
        in_code: l.variant?.in_code ?? null,
        material_grade: l.variant?.material_grade ?? null,
        ksb_ordered_qty: l.ksb_ordered_qty,
      })),
    },
  ];

  // Group Our Challan traceability across PDI -> Hydro -> Delivery Challan -> Tax Invoice
  const challanNumbers = Array.from(
    new Set([
      ...reports.map((r) => r.challan_no).filter((x): x is string => Boolean(x)),
      ...hydroCerts.map((h) => h.challan_no).filter((x): x is string => Boolean(x)),
      ...challans.map((c) => c.challan_no),
    ])
  );

  return (
    <div className="space-y-5">
      {/* Top Breadcrumb & PO Header */}
      <div className="mb-4">
        <Link
          href={`/dashboard/orders?track=${track}`}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 mb-1"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Purchase Orders Ledger
        </Link>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {/* <Link
            href={`/dashboard/orders?track=${track}`}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Purchase Orders Ledger
          </Link> */}
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 font-mono">
              PO {po.ksb_po_no}
            </h1>
            <span
              className={`inline-flex rounded px-2 py-0.5 text-xs font-semibold border ${po.flow_type === "DIRECT"
                ? "bg-blue-50 text-blue-800 border-blue-200"
                : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
            >
              {po.flow_type === "DIRECT" ? "KSB DIRECT" : "JSONS FOUNDRY"}
            </span>
            <span className="rounded bg-slate-100 border border-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">
              {lineItems.length} Component{lineItems.length === 1 ? "" : "s"}
            </span>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Billing: <strong>{po.customer?.company_name ?? "—"}</strong> · End OEM:{" "}
            <strong>{po.end_oem?.short_name ?? "—"}</strong> · PO Date: {po.ksb_po_date ?? "—"} ·
            FY {po.financial_year}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRegisterModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-4 w-4" /> Inward Register (Excel)
          </button>
          <button
            type="button"
            onClick={openAddComponentModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Add Component to this PO
          </button>
        </div>
      </div>

      <DismissibleBanner
        variant="error"
        message={err}
        onClose={() => setErr(null)}
      />
      <DismissibleBanner
        variant="success"
        message={okMsg}
        onClose={() => setOkMsg(null)}
      />

      {/* PO Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Ordered</div>
          <div className="text-xl font-bold text-slate-900 num">{totalOrdered}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Received</div>
          <div className="text-xl font-bold text-blue-700 num">
            {totalRecd}
            <span className="text-xs font-normal text-slate-500"> / {totalOrdered}</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {totalOrdered > 0 && totalPendingInward === 0
              ? "All ordered castings received"
              : `${totalPendingInward} pending inward`}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Dispatched</div>
          <div className="text-xl font-bold text-emerald-700 num">{totalDisp}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Bal @ Jai</div>
          <div className="text-xl font-bold text-indigo-700 num">{totalBal}</div>
        </div>
      </div>

      {/* PO-Scoped 6-Stage Flow Stepper (all stages stay strictly inside this PO) */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-800">
            PO-Scoped End-to-End Flow — PO {po.ksb_po_no} ({track === "JSONS" ? "JSONS Foundry + LPT" : "KSB Direct + Hydro"})
          </div>
          <div className="flex items-center gap-1.5 text-[11px]">
            <button
              type="button"
              disabled={activeStage <= 1}
              onClick={() => switchStage(Math.max(1, activeStage - 1) as 1 | 2 | 3 | 4 | 5 | 6)}
              className="rounded border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              Prev Stage
            </button>
            <span className="font-mono text-slate-500 px-1">Stage {activeStage}/6</span>
            <button
              type="button"
              disabled={activeStage >= 6}
              onClick={() => switchStage(Math.min(6, activeStage + 1) as 1 | 2 | 3 | 4 | 5 | 6)}
              className="rounded border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              Next Stage
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
          {(
            [
              {
                stage: 1 as const,
                title: "1. PO & Inward",
                sub: `${pieces.length} pieces logged`,
              },
              {
                stage: 2 as const,
                title: "2. 1st Piece INPIR",
                sub: `${inpirCount} report(s)`,
              },
              {
                stage: 3 as const,
                title: "3. PDI Report",
                sub: `${pdiCount} report(s)`,
              },
              {
                stage: 4 as const,
                title: track === "JSONS" ? "4. LPT Cert" : "4. Hydro Test",
                sub: `${track === "JSONS" ? lptCerts.length : hydroCerts.length} cert(s)`,
              },
              {
                stage: 5 as const,
                title: "5. Delivery Challan",
                sub: `${challans.length} challan(s)`,
              },
              {
                stage: 6 as const,
                title: "6. Tax Invoice",
                sub: `${invoices.length} invoice(s)`,
              },
            ] as const
          ).map((step) => {
            const isCurrent = activeStage === step.stage;
            return (
              <button
                key={step.stage}
                type="button"
                onClick={() => switchStage(step.stage)}
                className={`text-left rounded-lg border p-2.5 transition ${isCurrent
                  ? "border-blue-500 bg-blue-50 ring-2 ring-blue-500/20"
                  : "border-slate-200 bg-slate-50 hover:border-blue-300 hover:bg-blue-50/40"
                  }`}
              >
                <div
                  className={`font-semibold flex items-center justify-between ${isCurrent ? "text-blue-900" : "text-slate-900"
                    }`}
                >
                  <span>{step.title}</span>
                  <ArrowRight
                    className={`h-3.5 w-3.5 ${isCurrent ? "text-blue-600" : "text-slate-400"}`}
                  />
                </div>
                <div
                  className={`text-[11px] mt-0.5 ${isCurrent ? "text-blue-700 font-medium" : "text-slate-600"
                    }`}
                >
                  {step.sub}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {activeStage === 1 && (
        <>
          {/* PO Components Table */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Components in PO {po.ksb_po_no} ({lineItems.length})
              </h2>
            </div>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider">
                  <th className="py-2.5 px-3">Item</th>
                  <th className="py-2.5 px-3">Component &amp; Drawing</th>
                  <th className="py-2.5 px-3">Material / IN Code</th>
                  <th className="py-2.5 px-3 text-right">Ordered</th>
                  <th className="py-2.5 px-3 text-right">Recd</th>
                  <th className="py-2.5 px-3 text-right">Pending</th>
                  <th className="py-2.5 px-3 text-right">Disp</th>
                  <th className="py-2.5 px-3 text-right">Bal @ Jai</th>
                  <th className="py-2.5 px-3 text-right">Rate</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {lineStats.map((st) => {
                  const {
                    ln,
                    lineBatches,
                    ordered,
                    recd,
                    disp,
                    balAtJai,
                    pendingInward,
                    isFullyRecd,
                    canLogInward,
                  } = st;
                  return (
                    <tr key={ln.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-semibold">{ln.line_item_no}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">
                          {ln.component?.name} ({ln.component?.size_label})
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {ln.component?.base_drawing_no} {ln.component?.drawing_rev}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">
                        {ln.variant?.material_grade ?? "—"} · {ln.variant?.in_code ?? "—"}
                      </td>
                      <td className="py-2.5 px-3 text-right num font-semibold">{ordered}</td>
                      <td className="py-2.5 px-3 text-right num">{recd}</td>
                      <td className="py-2.5 px-3 text-right num font-semibold">
                        {pendingInward > 0 ? (
                          <span className="text-amber-700">{pendingInward}</span>
                        ) : (
                          <span className="text-emerald-700">0</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right num text-emerald-700 font-semibold">
                        {disp}
                      </td>
                      <td className="py-2.5 px-3 text-right num font-bold text-indigo-700">
                        {balAtJai}
                      </td>
                      <td className="py-2.5 px-3 text-right num">
                        ₹{Number(ln.unit_rate_inr).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canLogInward ? (
                            <button
                              type="button"
                              onClick={() => openInwardForLine(ln)}
                              className="inline-flex items-center gap-1 rounded bg-blue-50 border border-blue-200 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                              title={`Pending Inward: ${pendingInward} of ${ordered}`}
                            >
                              <PackagePlus className="h-3.5 w-3.5" /> Log Inward ({pendingInward})
                            </button>
                          ) : isFullyRecd ? (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-1 text-[11px] font-medium text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" /> All Recd ({recd}/{ordered})
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded bg-slate-100 border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600">
                              Ordered Qty: 0
                            </span>
                          )}
                          {lineBatches.length > 0 && (
                            <button
                              type="button"
                              onClick={() => openEditBatchModal(lineBatches[0], ln)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                              title={
                                lineBatches.length > 1
                                  ? "Edit first inward batch (see Logged Inward Batches below for all)"
                                  : "Edit inward batch & serialized pieces"
                              }
                            >
                              <Pencil className="h-3 w-3" /> Edit Inward
                            </button>
                          )}
                          {lineBatches.length === 0 && lineItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteLine(ln.id)}
                              disabled={isPending}
                              className="rounded border border-rose-200 bg-rose-50 p-1 text-rose-600 hover:bg-rose-100"
                              title="Remove component from PO"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Logged Inward Batches (Editable) */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <PackagePlus className="h-4 w-4 text-blue-600" />
                Logged Inward Batches ({inwardBatches.length})
              </h2>
              <span className="text-[11px] text-slate-500">
                All inward dates, register metadata, Job Sr. Nos., and heat codes are editable.
              </span>
            </div>
            {inwardBatches.length === 0 ? (
              <div className="text-xs text-slate-500">
                No inward batches logged yet for PO {po.ksb_po_no}. Click{" "}
                <strong>Log Inward</strong> on any PO Component above or log directly while adding a
                component.
              </div>
            ) : (
              <div className="overflow-x-auto rounded border border-slate-200">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider text-[11px]">
                      <th className="py-2 px-3">Received Date</th>
                      <th className="py-2 px-3">Item &amp; Component</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3">Job Sr. Nos. / Heat Codes</th>
                      <th className="py-2 px-3">Ref / Notes</th>
                      <th className="py-2 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {inwardBatches.map((b) => {
                      const line = lineItems.find((l) => l.id === b.po_line_item_id);
                      const batchPieces = pieces.filter((p) => p.inward_batch_id === b.id);
                      const heats = Array.from(
                        new Set(batchPieces.map((p) => p.heat_no).filter(Boolean))
                      );
                      return (
                        <tr key={b.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-mono">{b.received_date}</td>
                          <td className="py-2 px-3">
                            <span className="font-mono font-semibold text-slate-800">
                              {line?.line_item_no ?? "—"}
                            </span>{" "}
                            · {line?.component?.name ?? "Component"} (
                            {line?.component?.size_label ?? ""})
                          </td>
                          <td className="py-2 px-3 text-right num font-semibold">
                            {b.received_qty}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-700">
                            <div>
                              {batchPieces.map((p) => p.jai_serial_no).join(", ") || "—"}
                            </div>
                            {heats.length > 0 && (
                              <div className="text-slate-500">Heat: {heats.join(", ")}</div>
                            )}
                          </td>
                          <td className="py-2 px-3 text-[11px] text-slate-600">
                            {[b.ksb_batch_ref, b.jsons_dc_no, b.nature_of_processing]
                              .filter(Boolean)
                              .join(" · ") || "—"}
                          </td>
                          <td className="py-2 px-3 text-right">
                            {line && (
                              <button
                                type="button"
                                onClick={() => openEditBatchModal(b, line)}
                                className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                              >
                                <Pencil className="h-3 w-3" /> Edit Inward
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Our Challan No. Traceability Matrix */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Challan &amp; Lot Traceability for PO {po.ksb_po_no}
            </h2>
            {challanNumbers.length === 0 ? (
              <div className="text-xs text-slate-500">
                No Our Challan No. lots recorded yet. Create a PDI Report, Hydro Certificate, or Delivery Challan for this PO to see lot traceability here.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {challanNumbers.map((chNo) => {
                  const chReports = reports.filter((r) => r.challan_no === chNo);
                  const chHydro = hydroCerts.filter((h) => h.challan_no === chNo);
                  const chDc = challans.find((c) => c.challan_no === chNo);
                  const chInv = chDc ? invoices.find((i) => i.challan_id === chDc.id) : undefined;
                  return (
                    <div
                      key={chNo}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-slate-900">Challan {chNo}</span>
                        {chInv ? (
                          <span className="rounded bg-emerald-100 text-emerald-800 px-1.5 py-0.5 text-[10px] font-semibold">
                            Invoiced {chInv.invoice_no}
                          </span>
                        ) : chDc ? (
                          <span className="rounded bg-indigo-100 text-indigo-800 px-1.5 py-0.5 text-[10px] font-semibold">
                            DC Issued
                          </span>
                        ) : (
                          <span className="rounded bg-amber-100 text-amber-800 px-1.5 py-0.5 text-[10px] font-semibold">
                            In QC
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-600 space-y-0.5">
                        <div className="flex items-center gap-1">
                          <ClipboardCheck className="h-3 w-3 text-blue-600" />
                          PDI: {chReports.map((r) => r.report_no).join(", ") || "Pending"}
                        </div>
                        <div className="flex items-center gap-1">
                          <Gauge className="h-3 w-3 text-teal-600" />
                          Hydro: {chHydro.map((h) => h.certificate_no).join(", ") || "Pending"}
                        </div>
                        <div className="flex items-center gap-1">
                          <Truck className="h-3 w-3 text-indigo-600" />
                          DC: {chDc ? `${chDc.challan_no} (${chDc.ok_qty} OK)` : "Pending"}
                        </div>
                        <div className="flex items-center gap-1">
                          <FileText className="h-3 w-3 text-emerald-600" />
                          Invoice: {chInv ? `${chInv.invoice_no} (₹${Number(chInv.grand_total_inr).toLocaleString("en-IN")})` : "Pending"}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Serialized Pieces for this PO */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Wrench className="h-4 w-4 text-blue-600" />
                Serialized Castings in PO {po.ksb_po_no} ({pieces.length})
              </h2>
            </div>
            {pieces.length === 0 ? (
              <div className="text-xs text-slate-500">
                No inward pieces logged yet. Click <strong>Log Inward</strong> on any PO Component above.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                {pieces.map((p) => (
                  <div key={p.id} className="rounded border border-slate-200 bg-slate-50/50 p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-slate-900">Sr.No.{p.jai_serial_no}</span>
                      <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold">
                        {p.current_status}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-700 truncate">
                      {p.po_line?.component?.name} ({p.po_line?.component?.size_label})
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">Heat: {p.heat_no}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {activeStage === 2 && (
        <ProductionClient
          key={`po-${po.id}-stage-2`}
          pieces={pieces}
          inpirReports={inpirReports}
          customers={customers}
          paramsByComponent={paramsByComponent}
          poOptions={singlePoOptions}
          machineOptions={machineOptions}
          operatorOptions={operatorOptions}
          source="supabase"
          lockedPo={lockedPo}
        />
      )}

      {activeStage === 3 && (
        <QualityClient
          key={`po-${po.id}-stage-3`}
          pieces={pieces}
          pdiReports={pdiReports}
          hydroCerts={hydroCerts}
          lptCerts={lptCerts}
          instruments={instruments}
          customers={customers}
          paramsByComponent={paramsByComponent}
          poOptions={singlePoOptions}
          source="supabase"
          lockedPo={lockedPo}
          forcedTab="pdi"
        />
      )}

      {activeStage === 4 && (
        <QualityClient
          key={`po-${po.id}-stage-4-${track}`}
          pieces={pieces}
          pdiReports={pdiReports}
          hydroCerts={hydroCerts}
          lptCerts={lptCerts}
          instruments={instruments}
          customers={customers}
          paramsByComponent={paramsByComponent}
          poOptions={singlePoOptions}
          source="supabase"
          lockedPo={lockedPo}
          forcedTab={track === "JSONS" ? "lpt" : "hydro"}
        />
      )}

      {activeStage === 5 && (
        <DispatchClient
          key={`po-${po.id}-stage-5`}
          pieces={pieces}
          challans={challans}
          invoices={invoices}
          customers={customers}
          poOptions={singlePoOptions}
          source="supabase"
          lockedPo={lockedPo}
          forcedTab="challans"
        />
      )}

      {activeStage === 6 && (
        <DispatchClient
          key={`po-${po.id}-stage-6`}
          pieces={pieces}
          challans={challans}
          invoices={invoices}
          customers={customers}
          poOptions={singlePoOptions}
          source="supabase"
          lockedPo={lockedPo}
          forcedTab="invoices"
        />
      )}

      {/* Add Component to PO Modal */}
      {addCompOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-hidden">
          <form
            onSubmit={handleAddLine}
            className="w-full max-w-5xl rounded-xl bg-white shadow-xl flex flex-col max-h-[90vh] overflow-hidden text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 shrink-0">
              <h3 className="text-sm font-bold text-slate-900">
                Add Component &amp; Log Inward — PO {po.ksb_po_no}
              </h3>
              <button type="button" onClick={() => setAddCompOpen(false)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Item No.</label>
                <input
                  value={newLine.line_item_no}
                  onChange={(e) => setNewLine((p) => ({ ...p, line_item_no: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Component *</label>
                <ComponentCombobox
                  components={catalogComponents}
                  value={newLine.component_id}
                  onChange={(compId) => {
                    const comp = catalogComponents.find((c) => c.id === compId);
                    const v = comp?.variants?.[0];
                    const updated = {
                      ...newLine,
                      component_id: compId,
                      variant_id: v?.id ?? "",
                      unit_rate_inr: String(v?.job_work_rate_inr ?? newLine.unit_rate_inr),
                      raw_material_code: v?.raw_code ?? "",
                      hydro_plan_ref: comp?.hydro_test_plan ?? "",
                      flange_standard_override: v?.flange_standard ?? "",
                    };
                    setNewLine(updated);
                    setNewLineInwardDraft((prev) => ({
                      ...prev,
                      register_meta: buildNewLineRegisterMeta(updated),
                    }));
                  }}
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Material / IN Variant</label>
                <select
                  value={newLine.variant_id}
                  onChange={(e) => {
                    const comp = catalogComponents.find((c) => c.id === newLine.component_id);
                    const v = comp?.variants?.find((x) => x.id === e.target.value);
                    const updated = {
                      ...newLine,
                      variant_id: e.target.value,
                      unit_rate_inr: String(v?.job_work_rate_inr ?? newLine.unit_rate_inr),
                      raw_material_code: v?.raw_code ?? "",
                      flange_standard_override: v?.flange_standard ?? "",
                    };
                    setNewLine(updated);
                    setNewLineInwardDraft((prev) => ({
                      ...prev,
                      register_meta: buildNewLineRegisterMeta(updated),
                    }));
                  }}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                >
                  {(
                    catalogComponents.find((c) => c.id === newLine.component_id)?.variants ?? []
                  ).map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.material_grade} · {v.in_code ?? "No IN"}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Ordered Qty *</label>
                <input
                  required
                  type="number"
                  min={1}
                  value={newLine.ksb_ordered_qty}
                  onChange={(e) => {
                    const q = Math.max(1, Number(e.target.value) || 1);
                    setNewLine((p) => ({ ...p, ksb_ordered_qty: e.target.value }));
                    setNewLineInwardDraft((prev) => {
                      const nextQty = Math.min(prev.qty, q);
                      return {
                        ...prev,
                        qty: nextQty,
                        pieces: generatePieceDrafts({
                          poNo: po.ksb_po_no,
                          qty: nextQty,
                          startSr: prev.start_sr_no,
                          defaultHeat: prev.default_heat,
                          existingPieces: prev.pieces,
                          jsonsDcNo: prev.jsons_dc_no,
                        }),
                      };
                    });
                  }}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Rate (INR)</label>
                <input
                  type="number"
                  step="0.01"
                  value={newLine.unit_rate_inr}
                  onChange={(e) => {
                    const updated = { ...newLine, unit_rate_inr: e.target.value };
                    setNewLine(updated);
                    setNewLineInwardDraft((prev) => ({
                      ...prev,
                      register_meta: {
                        ...prev.register_meta,
                        rate: e.target.value,
                      },
                    }));
                  }}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Delivery Date</label>
                <input
                  type="date"
                  value={newLine.delivery_date}
                  onChange={(e) => {
                    const updated = { ...newLine, delivery_date: e.target.value };
                    setNewLine(updated);
                    setNewLineInwardDraft((prev) => ({
                      ...prev,
                      register_meta: {
                        ...prev.register_meta,
                        delivery_date: e.target.value,
                        ksb_despatch_month: e.target.value
                          ? e.target.value.slice(0, 7)
                          : prev.register_meta.ksb_despatch_month,
                      },
                    }));
                  }}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Raw Material Code</label>
                <input
                  value={newLine.raw_material_code}
                  onChange={(e) => {
                    const updated = { ...newLine, raw_material_code: e.target.value };
                    setNewLine(updated);
                    setNewLineInwardDraft((prev) => ({
                      ...prev,
                      register_meta: { ...prev.register_meta, raw_code: e.target.value },
                    }));
                  }}
                  placeholder="Auto from variant"
                  className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
            </div>

            <InlineInwardSection
              draft={newLineInwardDraft}
              onChange={setNewLineInwardDraft}
              flowType={po.flow_type}
              poNo={po.ksb_po_no}
              maxQty={Math.max(1, Number(newLine.ksb_ordered_qty) || 1)}
              allowToggle
              title="Log Inward & Assign Job Sr. Nos. (Same Activity)"
            />
            </div>

            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50/70 shrink-0">
              <button
                type="button"
                onClick={() => setAddCompOpen(false)}
                className="rounded border border-slate-300 px-3.5 py-2"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {isPending
                  ? "Saving..."
                  : newLineInwardDraft.enabled
                  ? "Add Component & Log Inward"
                  : "Add Component"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Log / Edit Inward Modal */}
      {inwardModal && (() => {
        const inwardStat = lineStatMap.get(inwardModal.line.id);
        const batchOtherRecd =
          inwardModal.mode === "edit" && inwardModal.batch
            ? Math.max(0, (inwardStat?.recd ?? 0) - Number(inwardModal.batch.received_qty ?? 0))
            : inwardStat?.recd ?? 0;
        const maxAllowedQty = Math.max(
          1,
          (inwardStat?.ordered ?? Number(inwardModal.line.ksb_ordered_qty ?? 1)) - batchOtherRecd
        );
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-hidden">
            <form
              onSubmit={handleSaveInward}
              className="w-full max-w-5xl rounded-xl bg-white shadow-xl flex flex-col max-h-[90vh] overflow-hidden text-xs"
            >
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 shrink-0">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {inwardModal.mode === "edit" ? "Edit Inward Batch" : "Log Inward"} —{" "}
                    {inwardModal.line.component?.name} ({inwardModal.line.component?.size_label})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    PO {po.ksb_po_no} · Item {inwardModal.line.line_item_no} · Ordered:{" "}
                    <strong>{inwardStat?.ordered ?? inwardModal.line.ksb_ordered_qty}</strong> · Recd:{" "}
                    <strong>{inwardStat?.recd ?? 0}</strong> ·{" "}
                    {inwardModal.mode === "edit" ? (
                      <>
                        Batch Max: <strong className="text-blue-700">{maxAllowedQty}</strong>
                      </>
                    ) : (
                      <>
                        Pending: <strong className="text-blue-700">{inwardStat?.pendingInward ?? 0}</strong>
                      </>
                    )}
                  </p>
                </div>
                <button type="button" onClick={() => setInwardModal(null)}>
                  <X className="h-4 w-4 text-slate-500" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              <InlineInwardSection
                draft={inwardModal.draft}
                onChange={(next) =>
                  setInwardModal((prev) => (prev ? { ...prev, draft: next } : null))
                }
                flowType={po.flow_type}
                poNo={po.ksb_po_no}
                maxQty={maxAllowedQty}
                existingCount={inwardStat?.linePieces.length ?? 0}
                allowToggle={false}
                title={
                  inwardModal.mode === "edit"
                    ? "Edit Inward Batch, Common Register Fields & Castings"
                    : "Log Inward & Assign Job Sr. Nos."
                }
              />
              </div>

              <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50/70 shrink-0">
                <button
                  type="button"
                  onClick={() => setInwardModal(null)}
                  className="rounded border border-slate-300 px-3.5 py-2"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {isPending
                    ? "Saving..."
                    : inwardModal.mode === "edit"
                    ? "Save Inward Changes"
                    : "Save Inward Batch & Pieces"}
                </button>
              </div>
            </form>
          </div>
        );
      })()}
      {registerModalOpen && (
        <CommonInwardRegisterModal
          open={registerModalOpen}
          onClose={() => setRegisterModalOpen(false)}
          poId={po.id}
          poNo={po.ksb_po_no}
          initialTrack={track}
        />
      )}
    </div>
  );
}
