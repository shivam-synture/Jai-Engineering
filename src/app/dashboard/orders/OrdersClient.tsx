"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  createPurchaseOrderAction,
  deletePurchaseOrderAction,
  logInwardBatchAction,
  updatePurchaseOrderAction,
} from "@/lib/actions/operations";
import type {
  CastingPieceRow,
  ComponentParamRow,
  InwardBatchDetailRow,
  PoBalanceRow,
  PoLineDetailRow,
} from "@/lib/dal/operations";
import type { ComponentRecord, Customer, ProcurementFlowType } from "@/types/erp";
import { ProcessTrackBar, type CustomerTrack } from "@/components/ProcessTrackBar";
import { ComponentCombobox } from "@/components/ComponentCombobox";
import { buildInitialRegisterMeta } from "@/components/InwardRegisterFields";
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
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Edit3,
  FileSpreadsheet,
  PackagePlus,
  Plus,
  Trash2,
  X,
} from "lucide-react";

interface PoLineDraft {
  line_item_no: string;
  component_id: string;
  variant_id: string;
  ksb_ordered_qty: string;
  unit_rate_inr: string;
  delivery_date: string;
  production_order_no: string;
  raw_material_code: string;
  inspection_info: string;
  flange_drg_no: string;
  hydro_plan_ref: string;
  material_wt_kg: string;
  product_code: string;
  jsons_po_seq_no: string;
  draw_ref_no: string;
  flange_standard_override: string;
  inward: InwardBatchDraft;
}

const STATUS_STYLE: Record<string, string> = {
  RECEIVED: "bg-slate-100 text-slate-800 border-slate-300",
  MACHINING: "bg-blue-50 text-blue-800 border-blue-200",
  QC_PENDING: "bg-indigo-50 text-indigo-800 border-indigo-200",
  HYDRO_OK: "bg-teal-50 text-teal-800 border-teal-200",
  PDI_OK: "bg-cyan-50 text-cyan-800 border-cyan-200",
  REWORK_REQUIRED: "bg-amber-50 text-amber-800 border-amber-200",
  CRACK_REJECTED: "bg-rose-50 text-rose-800 border-rose-200",
  DISPATCHED_BILLABLE: "bg-emerald-50 text-emerald-800 border-emerald-200",
  RETURNED_NON_BILLABLE: "bg-orange-50 text-orange-800 border-orange-200",
};

export function OrdersClient({
  rows,
  poLineDetails,
  inwardBatches = [],
  pieces,
  customers,
  components,
  paramsByComponent = {},
  source,
}: {
  rows: PoBalanceRow[];
  poLineDetails: PoLineDetailRow[];
  inwardBatches?: InwardBatchDetailRow[];
  pieces: CastingPieceRow[];
  customers: Customer[];
  components: ComponentRecord[];
  paramsByComponent?: Record<string, ComponentParamRow[]>;
  source: "supabase" | "preview";
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTrack = (searchParams.get("track") as CustomerTrack | null) ?? "ALL";
  const [isPending, startTransition] = useTransition();
  const [track, setTrack] = useState<CustomerTrack>(
    initialTrack === "KSB" || initialTrack === "JSONS" ? initialTrack : "ALL"
  );
  const [expandedPoLine, setExpandedPoLine] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPo, setEditingPo] = useState<{
    poLineItemId: string;
    purchaseOrderId: string;
  } | null>(null);
  const [confirmDeletePo, setConfirmDeletePo] = useState(false);
  const [inwardTarget, setInwardTarget] = useState<PoBalanceRow | null>(null);
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [inwardErr, setInwardErr] = useState<string | null>(null);

  const defaultCustomerId = customers[1]?.id ?? customers[0]?.id ?? "";

  const [form, setForm] = useState({
    flow_type: "DIRECT" as ProcurementFlowType,
    customer_id: defaultCustomerId,
    end_oem_id: defaultCustomerId,
    ksb_po_no: "",
    ksb_po_date: "",
    foundry_po_ref: "",
    payment_terms: "I01 within 7 days Due net",
    delivery_terms: "Z02 FREE DELIVERY AT KSB",
    buyer_contact_name: "Abhijeet Shinde",
    priority: "NORMAL" as "NORMAL" | "P1" | "P2" | "P3" | "URGENT",
    line_item_no: "00010",
    component_id: components[0]?.id ?? "",
    variant_id: components[0]?.variants?.[0]?.id ?? "",
    ksb_ordered_qty: "1",
    unit_rate_inr: "4285",
    ksb_required_month: "",
    delivery_date: "",
    production_order_no: "",
    raw_material_code: "",
    inspection_info: "",
    flange_drg_no: "",
    hydro_plan_ref: "",
    material_wt_kg: "",
    product_code: "",
    jsons_po_seq_no: "",
    draw_ref_no: "",
    ksb_despatch_month: "",
    flange_confirmed: true,
    flange_standard_override: "",
    remarks: "",
  });

  function resolveRegisterMetaForLine({
    customerId,
    endOemId,
    poNo,
    poDate,
    componentId,
    variantId,
    rate,
    rawCode,
    deliveryDate,
    despatchMonth,
    flangeOverride,
    remarks,
  }: {
    customerId: string;
    endOemId: string;
    poNo: string;
    poDate: string;
    componentId: string;
    variantId: string;
    rate: string | number;
    rawCode: string;
    deliveryDate: string;
    despatchMonth?: string;
    flangeOverride?: string;
    remarks?: string;
  }) {
    const comp = components.find((c) => c.id === componentId);
    const variant = comp?.variants?.find((v) => v.id === variantId) ?? comp?.variants?.[0];
    const cust = customers.find((c) => c.id === customerId);
    const oem = customers.find((c) => c.id === endOemId);
    return buildInitialRegisterMeta({
      company: cust?.short_name ?? cust?.company_name,
      plant: oem?.short_name ?? oem?.company_name,
      rawCode: rawCode || variant?.raw_code,
      poNo,
      poDate,
      description: comp?.name,
      size: comp?.size_label,
      despatchMonth,
      flangeDetails: flangeOverride ?? variant?.flange_standard,
      drawingNo: comp?.base_drawing_no,
      drawingRev: comp?.drawing_rev,
      subMachiningDrg: comp?.execution_drawing_no,
      executionFormulaNote: comp?.execution_formula_note,
      connectionDrilling: comp?.connection_drilling_opts,
      inCode: variant?.in_code,
      material: variant?.material_grade,
      taperSize: comp?.stage_taper_spec,
      noOfHoles: comp?.stage_drill_holes,
      drillDist: comp?.stage_drill_dist_mm,
      qualityClass: variant?.quality_class ?? comp?.default_quality_class,
      rate: Number(rate || variant?.job_work_rate_inr || 0),
      requiresWr: comp?.requires_wr,
      wrSize: comp?.wr_size_spec,
      wrInCode: comp?.wr_in_code,
      requiresThrottle: comp?.requires_throttle,
      throttleSpec: comp?.throttle_spec,
      throttleInCode: comp?.throttle_in_code,
      hgNoOfHoles: comp?.hg_no_of_holes,
      hgBoreDia: comp?.hg_bore_dia,
      deliveryDate,
      params: componentId ? paramsByComponent[componentId] : [],
      remark: remarks,
    });
  }

  const makeDefaultLineDraft = (
    idx = 0,
    hdr?: {
      customerId?: string;
      endOemId?: string;
      poNo?: string;
      poDate?: string;
      remarks?: string;
    }
  ): PoLineDraft => {
    const comp = components[0];
    const variant = comp?.variants?.[0];
    const rateStr = String(variant?.job_work_rate_inr ?? 4285);
    const rawStr = variant?.raw_code ?? "";
    const flangeStr = variant?.flange_standard ?? "";
    const cid = hdr?.customerId ?? defaultCustomerId;
    const oid = hdr?.endOemId ?? defaultCustomerId;
    const poNo = hdr?.poNo ?? "";
    const poDate = hdr?.poDate ?? "";
    const meta = resolveRegisterMetaForLine({
      customerId: cid,
      endOemId: oid,
      poNo,
      poDate,
      componentId: comp?.id ?? "",
      variantId: variant?.id ?? "",
      rate: rateStr,
      rawCode: rawStr,
      deliveryDate: "",
      flangeOverride: flangeStr,
      remarks: hdr?.remarks ?? "",
    });
    return {
      line_item_no: idx === 0 ? "0000" : String(idx * 10).padStart(4, "0"),
      component_id: comp?.id ?? "",
      variant_id: variant?.id ?? "",
      ksb_ordered_qty: "1",
      unit_rate_inr: rateStr,
      delivery_date: "",
      production_order_no: "",
      raw_material_code: rawStr,
      inspection_info: "",
      flange_drg_no: "",
      hydro_plan_ref: comp?.hydro_test_plan ?? "",
      material_wt_kg: "",
      product_code: "",
      jsons_po_seq_no: "",
      draw_ref_no: "",
      flange_standard_override: flangeStr,
      inward: buildDefaultInwardBatchDraft({
        qty: 1,
        poNo,
        enabled: true,
        registerMeta: meta,
      }),
    };
  };

  const [poLinesDraft, setPoLinesDraft] = useState<PoLineDraft[]>(() => [makeDefaultLineDraft(0)]);
  const [editInwardBatches, setEditInwardBatches] = useState<InwardBatchDraft[]>([]);
  const [inwardModalDraft, setInwardModalDraft] = useState<InwardBatchDraft>(() =>
    buildDefaultInwardBatchDraft({ qty: 1 })
  );

  const filtered = rows.filter((r) => {
    if (track === "KSB") return r.flow_type === "DIRECT";
    if (track === "JSONS") return r.flow_type === "FOUNDRY_MEDIATED";
    return true;
  });

  function syncCreateHeaderToLines(nextHeader: {
    customer_id: string;
    end_oem_id: string;
    ksb_po_no: string;
    ksb_po_date: string;
    remarks: string;
  }) {
    const cust = customers.find((c) => c.id === nextHeader.customer_id);
    const oem = customers.find((c) => c.id === nextHeader.end_oem_id);
    const company = cust?.short_name ?? cust?.company_name ?? "";
    const plant = oem?.short_name ?? oem?.company_name ?? "";
    const poNo = nextHeader.ksb_po_no;
    const prefix = poNo.trim() || "PO";

    setPoLinesDraft((prev) =>
      prev.map((ln) => ({
        ...ln,
        inward: {
          ...ln.inward,
          register_meta: {
            ...ln.inward.register_meta,
            company,
            plant,
            po_no: poNo,
            po_date: nextHeader.ksb_po_date,
            remark: ln.inward.register_meta.remark || nextHeader.remarks,
          },
          pieces: ln.inward.pieces.map((p, idx) => ({
            ...p,
            po_piece_ref: `${prefix}/${idx + 1}`,
          })),
        },
      }))
    );
  }

  function openInwardModal(row: PoBalanceRow) {
    const existingPieces = pieces.filter((p) => p.po_line_item_id === row.po_line_item_id);
    const ordered = Number(row.ksb_ordered_qty ?? 0);
    const recd = Number(row.qty_received_total ?? 0);
    const pending = Math.max(0, ordered - recd);
    if (ordered <= 0 || pending <= 0) return;
    const defaultQty = pending;
    const detail = poLineDetails.find((d) => d.id === row.po_line_item_id);
    const catalogComp = components.find((c) => c.id === detail?.component_id);
    const comp = detail?.component ?? catalogComp;
    setInwardTarget(row);
    setInwardErr(null);
    const meta = buildInitialRegisterMeta({
      company: row.customer_name,
      plant: row.end_oem_name,
      rawCode: detail?.raw_material_code ?? detail?.variant?.raw_code,
      poNo: row.ksb_po_no,
      poDate: detail?.purchase_order?.ksb_po_date,
      description: row.component_name,
      size: row.size_label,
      despatchMonth: detail?.ksb_despatch_month ?? row.ksb_required_month,
      flangeDetails:
        detail?.flange_standard_override ??
        detail?.variant?.flange_standard ??
        row.flange_standard,
      drawingNo: row.base_drawing_no,
      drawingRev: comp?.drawing_rev,
      subMachiningDrg: comp?.execution_drawing_no,
      executionFormulaNote: comp?.execution_formula_note,
      connectionDrilling: comp?.connection_drilling_opts,
      inCode: row.in_code ?? detail?.variant?.in_code,
      material: row.material_grade ?? detail?.variant?.material_grade,
      taperSize: comp?.stage_taper_spec,
      noOfHoles: comp?.stage_drill_holes,
      drillDist: comp?.stage_drill_dist_mm,
      qualityClass: detail?.variant?.quality_class ?? comp?.default_quality_class,
      rate: row.unit_rate_inr,
      priority: detail?.purchase_order?.priority,
      requiresWr: comp?.requires_wr,
      wrSize: comp?.wr_size_spec,
      wrInCode: comp?.wr_in_code,
      requiresThrottle: comp?.requires_throttle,
      throttleSpec: comp?.throttle_spec,
      throttleInCode: comp?.throttle_in_code,
      hgNoOfHoles: comp?.hg_no_of_holes,
      hgBoreDia: comp?.hg_bore_dia,
      deliveryDate: detail?.delivery_date,
      params: detail?.component_id ? paramsByComponent[detail.component_id] : [],
      remark: detail?.remarks ?? detail?.purchase_order?.remarks,
    });
    setInwardModalDraft(
      buildDefaultInwardBatchDraft({
        qty: defaultQty,
        poNo: row.ksb_po_no,
        existingCount: existingPieces.length,
        registerMeta: meta,
      })
    );
  }

  function openNewPoModal() {
    setEditingPo(null);
    setConfirmDeletePo(false);
    setErr(null);
    const defaultCustomer = customers[1]?.id ?? customers[0]?.id ?? "";
    const initHeader = {
      flow_type: (track === "JSONS" ? "FOUNDRY_MEDIATED" : "DIRECT") as ProcurementFlowType,
      customer_id: defaultCustomer,
      end_oem_id: defaultCustomer,
      ksb_po_no: "",
      ksb_po_date: new Date().toISOString().slice(0, 10),
      foundry_po_ref: "",
      payment_terms: "I01 within 7 days Due net",
      delivery_terms: "Z02 FREE DELIVERY AT KSB",
      buyer_contact_name: "Abhijeet Shinde",
      priority: "NORMAL" as const,
      line_item_no: "0000",
      component_id: components[0]?.id ?? "",
      variant_id: components[0]?.variants?.[0]?.id ?? "",
      ksb_ordered_qty: "1",
      unit_rate_inr: "4285",
      ksb_required_month: "",
      delivery_date: "",
      production_order_no: "",
      raw_material_code: "",
      inspection_info: "",
      flange_drg_no: "",
      hydro_plan_ref: "",
      material_wt_kg: "",
      product_code: "",
      jsons_po_seq_no: "",
      draw_ref_no: "",
      ksb_despatch_month: "",
      flange_confirmed: true,
      flange_standard_override: "",
      remarks: "",
    };
    setForm(initHeader);
    setPoLinesDraft([
      makeDefaultLineDraft(0, {
        customerId: initHeader.customer_id,
        endOemId: initHeader.end_oem_id,
        poNo: initHeader.ksb_po_no,
        poDate: initHeader.ksb_po_date,
        remarks: initHeader.remarks,
      }),
    ]);
    setEditInwardBatches([]);
    setModalOpen(true);
  }

  function openEditPoModal(row: PoBalanceRow) {
    const detail = poLineDetails.find((d) => d.id === row.po_line_item_id);
    if (!detail || !detail.purchase_order) {
      setErr("Unable to load Purchase Order details for editing.");
      return;
    }
    const po = detail.purchase_order;
    setEditingPo({
      poLineItemId: detail.id,
      purchaseOrderId: detail.purchase_order_id,
    });
    setConfirmDeletePo(false);
    setErr(null);
    setForm({
      flow_type: po.flow_type,
      customer_id: po.customer_id,
      end_oem_id: po.end_oem_id,
      ksb_po_no: po.ksb_po_no,
      ksb_po_date: po.ksb_po_date ?? "",
      foundry_po_ref: po.foundry_po_ref ?? "",
      payment_terms: po.payment_terms ?? "",
      delivery_terms: po.delivery_terms ?? "",
      buyer_contact_name: po.buyer_contact_name ?? "",
      priority: po.priority ?? "NORMAL",
      line_item_no: detail.line_item_no,
      component_id: detail.component_id,
      variant_id: detail.variant_id ?? "",
      ksb_ordered_qty: String(detail.ksb_ordered_qty),
      unit_rate_inr: String(detail.unit_rate_inr),
      ksb_required_month: detail.ksb_required_month ?? "",
      delivery_date: detail.delivery_date ?? "",
      production_order_no: detail.production_order_no ?? "",
      raw_material_code: detail.raw_material_code ?? "",
      inspection_info: detail.inspection_info ?? "",
      flange_drg_no: detail.flange_drg_no ?? "",
      hydro_plan_ref: detail.hydro_plan_ref ?? "",
      material_wt_kg: detail.material_wt_kg != null ? String(detail.material_wt_kg) : "",
      product_code: detail.product_code ?? "",
      jsons_po_seq_no: detail.jsons_po_seq_no ?? "",
      draw_ref_no: detail.draw_ref_no ?? "",
      ksb_despatch_month: detail.ksb_despatch_month ?? "",
      flange_confirmed: detail.flange_confirmed,
      flange_standard_override: detail.flange_standard_override ?? "",
      remarks: detail.remarks ?? po.remarks ?? "",
    });

    const lineBatches = inwardBatches.filter((b) => b.po_line_item_id === detail.id);
    const linePieces = pieces.filter((p) => p.po_line_item_id === detail.id);
    const fallbackMeta = resolveRegisterMetaForLine({
      customerId: po.customer_id,
      endOemId: po.end_oem_id,
      poNo: po.ksb_po_no,
      poDate: po.ksb_po_date ?? "",
      componentId: detail.component_id,
      variantId: detail.variant_id ?? "",
      rate: detail.unit_rate_inr,
      rawCode: detail.raw_material_code ?? "",
      deliveryDate: detail.delivery_date ?? "",
      despatchMonth: detail.ksb_despatch_month ?? detail.ksb_required_month ?? "",
      flangeOverride: detail.flange_standard_override ?? undefined,
      remarks: detail.remarks ?? po.remarks ?? "",
    });

    setEditInwardBatches(
      lineBatches.map((batch) =>
        buildEditableInwardBatchDraft({
          batch,
          pieces: linePieces.filter((p) => p.inward_batch_id === batch.id),
          fallbackMeta,
          poNo: po.ksb_po_no,
        })
      )
    );
    setModalOpen(true);
  }

  function handleDeletePO() {
    if (!editingPo) return;
    setErr(null);
    startTransition(async () => {
      const res = await deletePurchaseOrderAction(editingPo.purchaseOrderId);
      if (!res.ok) {
        setErr(res.error || "Could not delete Purchase Order");
        setConfirmDeletePo(false);
        return;
      }
      setConfirmDeletePo(false);
      setModalOpen(false);
      setEditingPo(null);
      router.refresh();
    });
  }

  function handleSavePO(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    startTransition(async () => {
      if (editingPo) {
        const payload = {
          ...form,
          material_wt_kg: form.material_wt_kg ? Number(form.material_wt_kg) : null,
          purchase_order_id: editingPo.purchaseOrderId,
          po_line_item_id: editingPo.poLineItemId,
          inward_batches: editInwardBatches
            .filter((b) => b.enabled)
            .map((b) => toInwardBatchUpdatePayload(b, form.flow_type)),
        };
        const res = await updatePurchaseOrderAction(payload);
        if (!res.ok) {
          setErr(res.error || "Could not update Purchase Order");
          return;
        }
      } else {
        const payload = {
          flow_type: form.flow_type,
          customer_id: form.customer_id,
          end_oem_id: form.end_oem_id,
          ksb_po_no: form.ksb_po_no,
          ksb_po_date: form.ksb_po_date || null,
          foundry_po_ref: form.foundry_po_ref || null,
          payment_terms: form.payment_terms || null,
          delivery_terms: form.delivery_terms || null,
          buyer_contact_name: form.buyer_contact_name || null,
          priority: form.priority,
          financial_year: "2026-27",
          remarks: form.remarks || null,
          lines: poLinesDraft.map((ln) => ({
            ...ln,
            material_wt_kg: ln.material_wt_kg ? Number(ln.material_wt_kg) : null,
            flange_confirmed: true,
            inward_batch: ln.inward.enabled
              ? toInwardBatchPayload(ln.inward, form.flow_type)
              : null,
          })),
        };
        const res = await createPurchaseOrderAction(payload);
        if (!res.ok) {
          setErr(res.error || "Could not create Purchase Order");
          return;
        }
      }
      setModalOpen(false);
      setEditingPo(null);
      router.refresh();
    });
  }

  function handleLogInward(e: React.FormEvent) {
    e.preventDefault();
    if (!inwardTarget) return;
    const pending = Math.max(
      0,
      Number(inwardTarget.ksb_ordered_qty ?? 0) - Number(inwardTarget.qty_received_total ?? 0)
    );
    if (pending <= 0 || inwardModalDraft.pieces.length > pending) {
      setInwardErr(
        `Cannot log ${inwardModalDraft.pieces.length} piece(s): only ${pending} pending inward against Ordered ${inwardTarget.ksb_ordered_qty} (already Recd ${inwardTarget.qty_received_total}).`
      );
      return;
    }
    setInwardErr(null);
    startTransition(async () => {
      const res = await logInwardBatchAction({
        po_line_item_id: inwardTarget.po_line_item_id,
        ...toInwardBatchPayload(inwardModalDraft, inwardTarget.flow_type),
      });
      if (!res.ok) {
        setInwardErr(res.error || "Failed to log inward batch");
        return;
      }
      setInwardTarget(null);
      router.refresh();
    });
  }

  const selectedComp = components.find((c) => c.id === form.component_id);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Purchase Orders &amp; Serialized Inward Ledger
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            KSB PO Entry (Vendor 5789006), Dual-Balance Tracking &amp; Casting Serialization (Job Sr. No. &amp; Heat Code).
          </p>
        </div>
        <div className="flex flex-wrap gap-2 justify-end">
          <button
            type="button"
            onClick={() => setRegisterModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-4 w-4" /> Common Inward Register (Excel)
          </button>
          <button
            type="button"
            onClick={openNewPoModal}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> New Purchase Order
          </button>
        </div>
      </div>

      <ProcessTrackBar track={track} onTrackChange={setTrack} activeStep={1} />

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center">
          <ClipboardList className="mx-auto h-8 w-8 text-slate-400" />
          <div className="mt-2 text-sm font-semibold text-slate-800">
            {source === "preview"
              ? "Connect Supabase to log Purchase Orders & Inward Castings"
              : "No Purchase Orders logged yet"}
          </div>
          <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
            Click <strong>New Purchase Order</strong> to enter a KSB PO (e.g. 4508297874) and log inward castings, Job Sr. Nos. &amp; Heat Codes in a single activity.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase tracking-wider">
                <th className="py-2.5 px-3 font-semibold">PO &amp; Item</th>
                <th className="py-2.5 px-3 font-semibold">Flow / Customer</th>
                <th className="py-2.5 px-3 font-semibold">Component &amp; IN Code</th>
                <th className="py-2.5 px-3 font-semibold text-right">Ordered</th>
                <th className="py-2.5 px-3 font-semibold text-right">Recd</th>
                <th className="py-2.5 px-3 font-semibold text-right">Disp</th>
                <th className="py-2.5 px-3 font-semibold text-right">NB Ret</th>
                <th className="py-2.5 px-3 font-semibold text-right">Bal @ Jai</th>
                <th className="py-2.5 px-3 font-semibold text-right">Bal Foundry</th>
                <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((r) => {
                const linePieces = pieces.filter((p) => p.po_line_item_id === r.po_line_item_id);
                const isExpanded = expandedPoLine === r.po_line_item_id;
                const poId = poLineDetails.find((d) => d.id === r.po_line_item_id)?.purchase_order_id;
                return (
                  <FragmentRow key={r.po_line_item_id}>
                    <tr className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                        <div>
                          {poId ? (
                            <Link
                              href={`/dashboard/orders/${poId}`}
                              className="text-blue-700 hover:underline"
                            >
                              {r.ksb_po_no}
                            </Link>
                          ) : (
                            r.ksb_po_no
                          )}
                        </div>
                        <div className="text-[11px] font-normal text-slate-500">
                          Item {r.line_item_no} · ₹{Number(r.unit_rate_inr).toLocaleString("en-IN")}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-semibold border ${r.flow_type === "DIRECT"
                            ? "bg-blue-50 text-blue-800 border-blue-200"
                            : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                        >
                          {r.flow_type === "DIRECT" ? "DIRECT" : "FOUNDRY"}
                        </span>
                        <div className="mt-0.5 text-slate-800 font-medium">{r.customer_name}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">
                          {r.component_name} ({r.size_label})
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {r.base_drawing_no} · {r.in_code ?? "—"} · {r.material_grade ?? "—"}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right num font-semibold">{r.ksb_ordered_qty}</td>
                      <td className="py-2.5 px-3 text-right num">{r.qty_received_total}</td>
                      <td className="py-2.5 px-3 text-right num text-emerald-700 font-semibold">
                        {r.qty_dispatched_billable}
                      </td>
                      <td className="py-2.5 px-3 text-right num text-orange-700">
                        {r.qty_returned_nb}
                      </td>
                      <td className="py-2.5 px-3 text-right num font-bold text-indigo-700">
                        {r.bal_qty_at_jai}
                      </td>
                      <td className="py-2.5 px-3 text-right num font-bold text-amber-700">
                        {r.bal_qty_from_foundry}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {poId && (
                            <Link
                              href={`/dashboard/orders/${poId}`}
                              className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
                            >
                              PO Flow <ArrowRight className="h-3 w-3" />
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditPoModal(r)}
                            title="Edit Purchase Order"
                            aria-label={`Edit Purchase Order ${r.ksb_po_no}`}
                            className="rounded p-1.5 text-slate-500 border border-slate-200 bg-white hover:bg-slate-100 hover:text-blue-700"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedPoLine(isExpanded ? null : r.po_line_item_id)
                            }
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Sr.Nos ({linePieces.length})
                            {isExpanded ? (
                              <ChevronUp className="h-3 w-3" />
                            ) : (
                              <ChevronDown className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-slate-50/70">
                        <td colSpan={10} className="p-3">
                          {linePieces.length === 0 ? (
                            <div className="text-xs text-slate-500">
                              No serialized castings logged yet. Click <strong>Log Inward</strong> to assign Job Sr. Nos. &amp; Heat Codes.
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                              {linePieces.map((p) => (
                                <div
                                  key={p.id}
                                  className="rounded border border-slate-200 bg-white p-2.5 text-xs space-y-1"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="font-mono font-bold text-slate-900">
                                      Sr.No.{p.jai_serial_no}
                                    </span>
                                    <span
                                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${STATUS_STYLE[p.current_status] ?? "bg-slate-100"
                                        }`}
                                    >
                                      {p.current_status}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-600 font-mono">
                                    Heat: <strong className="text-slate-900">{p.heat_no}</strong>
                                    {p.po_piece_ref ? ` · ${p.po_piece_ref}` : ""}
                                  </div>
                                  {p.incoming_crack_note && (
                                    <div className="text-[11px] text-rose-700">
                                      {p.incoming_crack_note}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </FragmentRow>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* New / Edit Purchase Order Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-hidden">
          <form
            onSubmit={handleSavePO}
            className="w-full max-w-5xl rounded-xl bg-white border border-slate-200 shadow-xl flex flex-col max-h-[90vh] overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 shrink-0">
              <h2 className="text-base font-bold text-slate-900">
                {editingPo
                  ? "Edit Purchase Order & Log Inward (KSB / Foundry Format)"
                  : "Create Purchase Order & Log Inward (KSB / Foundry Format)"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingPo(null);
                }}
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              {err && (
                <div className="rounded bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-800">
                  {err}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Procurement Flow</label>
                  <select
                    value={form.flow_type}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, flow_type: e.target.value as ProcurementFlowType }))
                    }
                    className="w-full rounded border border-slate-300 px-2.5 py-2"
                  >
                    <option value="DIRECT">DIRECT (KSB → Jai)</option>
                    <option value="FOUNDRY_MEDIATED">FOUNDRY_MEDIATED (3-Party)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Billing Customer / Foundry
                  </label>
                  <select
                    value={form.customer_id}
                    onChange={(e) => {
                      const nextCustId = e.target.value;
                      setForm((p) => ({ ...p, customer_id: nextCustId }));
                      if (!editingPo) {
                        syncCreateHeaderToLines({
                          customer_id: nextCustId,
                          end_oem_id: form.end_oem_id,
                          ksb_po_no: form.ksb_po_no,
                          ksb_po_date: form.ksb_po_date,
                          remarks: form.remarks,
                        });
                      }
                    }}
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
                  <label className="block font-medium text-slate-700 mb-1">End OEM Plant</label>
                  <select
                    value={form.end_oem_id}
                    onChange={(e) => {
                      const nextOemId = e.target.value;
                      setForm((p) => ({ ...p, end_oem_id: nextOemId }));
                      if (!editingPo) {
                        syncCreateHeaderToLines({
                          customer_id: form.customer_id,
                          end_oem_id: nextOemId,
                          ksb_po_no: form.ksb_po_no,
                          ksb_po_date: form.ksb_po_date,
                          remarks: form.remarks,
                        });
                      }
                    }}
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
                  <label className="block font-medium text-slate-700 mb-1">PO Number *</label>
                  <input
                    required
                    value={form.ksb_po_no}
                    onChange={(e) => {
                      const nextPoNo = e.target.value;
                      setForm((p) => ({ ...p, ksb_po_no: nextPoNo }));
                      if (!editingPo) {
                        syncCreateHeaderToLines({
                          customer_id: form.customer_id,
                          end_oem_id: form.end_oem_id,
                          ksb_po_no: nextPoNo,
                          ksb_po_date: form.ksb_po_date,
                          remarks: form.remarks,
                        });
                      }
                    }}
                    placeholder="4508297874"
                    className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">PO Date</label>
                  <input
                    type="date"
                    value={form.ksb_po_date}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setForm((p) => ({ ...p, ksb_po_date: nextDate }));
                      if (!editingPo) {
                        syncCreateHeaderToLines({
                          customer_id: form.customer_id,
                          end_oem_id: form.end_oem_id,
                          ksb_po_no: form.ksb_po_no,
                          ksb_po_date: nextDate,
                          remarks: form.remarks,
                        });
                      }
                    }}
                    className="w-full rounded border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">PO Delivery Date</label>
                  <input
                    type="date"
                    value={form.delivery_date}
                    onChange={(e) => setForm((p) => ({ ...p, delivery_date: e.target.value }))}
                    className="w-full rounded border border-slate-300 px-2.5 py-2"
                  />
                </div>

              </div>

              {editingPo ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-200">
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-slate-700 mb-1">Component *</label>
                    <ComponentCombobox
                      components={components}
                      value={form.component_id}
                      onChange={(compId) => {
                        const comp = components.find((c) => c.id === compId);
                        const v = comp?.variants?.[0];
                        setForm((p) => ({
                          ...p,
                          component_id: compId,
                          variant_id: v?.id ?? "",
                          unit_rate_inr: String(v?.job_work_rate_inr ?? p.unit_rate_inr),
                          raw_material_code: v?.raw_code ?? "",
                          hydro_plan_ref: comp?.hydro_test_plan ?? "",
                          flange_standard_override: v?.flange_standard ?? "",
                        }));
                      }}
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Material / IN Variant</label>
                    <select
                      value={form.variant_id}
                      onChange={(e) => {
                        const v = selectedComp?.variants?.find((x) => x.id === e.target.value);
                        setForm((p) => ({
                          ...p,
                          variant_id: e.target.value,
                          unit_rate_inr: String(v?.job_work_rate_inr ?? p.unit_rate_inr),
                          raw_material_code: v?.raw_code ?? "",
                          flange_standard_override: v?.flange_standard ?? "",
                        }));
                      }}
                      className="w-full rounded border border-slate-300 px-2.5 py-2"
                    >
                      {(selectedComp?.variants ?? []).map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.material_grade} · {v.in_code ?? "No IN"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Item No.</label>
                    <input
                      value={form.line_item_no}
                      onChange={(e) => setForm((p) => ({ ...p, line_item_no: e.target.value }))}
                      placeholder="00010"
                      className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Ordered Qty (PC) *</label>
                    <input
                      required
                      type="number"
                      min={1}
                      value={form.ksb_ordered_qty}
                      onChange={(e) => setForm((p) => ({ ...p, ksb_ordered_qty: e.target.value }))}
                      className="w-full rounded border border-slate-300 px-2.5 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Unit Rate (INR)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={form.unit_rate_inr}
                      onChange={(e) => setForm((p) => ({ ...p, unit_rate_inr: e.target.value }))}
                      className="w-full rounded border border-slate-300 px-2.5 py-2"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Production Order No.</label>
                    <input
                      value={form.production_order_no}
                      onChange={(e) => setForm((p) => ({ ...p, production_order_no: e.target.value }))}
                      placeholder="001210273338"
                      className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Raw Material Code</label>
                    <input
                      value={form.raw_material_code}
                      onChange={(e) => setForm((p) => ({ ...p, raw_material_code: e.target.value }))}
                      placeholder="IN070618"
                      className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Flange Drg No.</label>
                    <input
                      value={form.flange_drg_no}
                      onChange={(e) => setForm((p) => ({ ...p, flange_drg_no: e.target.value }))}
                      placeholder="IP17101C"
                      className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Inspection Info</label>
                    <input
                      value={form.inspection_info}
                      onChange={(e) => setForm((p) => ({ ...p, inspection_info: e.target.value }))}
                      placeholder="QN1270137/CL3"
                      className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Hydro Test Plan</label>
                    <input
                      value={form.hydro_plan_ref}
                      onChange={(e) => setForm((p) => ({ ...p, hydro_plan_ref: e.target.value }))}
                      className="w-full rounded border border-slate-300 px-2.5 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Material Wt. (kg)</label>
                    <input
                      type="number"
                      step="0.001"
                      value={form.material_wt_kg}
                      onChange={(e) => setForm((p) => ({ ...p, material_wt_kg: e.target.value }))}
                      placeholder="35.000"
                      className="w-full rounded border border-slate-300 px-2.5 py-2"
                    />
                  </div>
                  {form.flow_type === "FOUNDRY_MEDIATED" && (
                    <>
                      <div>
                        <label className="block font-medium text-amber-800 mb-1">
                          JSONS Product Code (PC)
                        </label>
                        <input
                          value={form.product_code}
                          onChange={(e) => setForm((p) => ({ ...p, product_code: e.target.value }))}
                          placeholder="LO0100 / LO0085A"
                          className="w-full rounded border border-amber-300 bg-amber-50/40 px-2.5 py-2 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-amber-800 mb-1">
                          JSONS PO Sequence No.
                        </label>
                        <input
                          value={form.jsons_po_seq_no}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, jsons_po_seq_no: e.target.value }))
                          }
                          placeholder="26/12642/10"
                          className="w-full rounded border border-amber-300 bg-amber-50/40 px-2.5 py-2 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-amber-800 mb-1">
                          Casting Draw Ref (R-No.)
                        </label>
                        <input
                          value={form.draw_ref_no}
                          onChange={(e) => setForm((p) => ({ ...p, draw_ref_no: e.target.value }))}
                          placeholder="R33846-00"
                          className="w-full rounded border border-amber-300 bg-amber-50/40 px-2.5 py-2 font-mono"
                        />
                      </div>
                    </>
                  )}

                  <div className="sm:col-span-3 space-y-3 pt-2 border-t border-slate-200">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-slate-900">
                        Logged Inward Batches &amp; Pieces ({editInwardBatches.reduce((s, b) => s + b.pieces.length, 0)} / {Number(form.ksb_ordered_qty) || 0} ordered)
                      </div>
                      {(() => {
                        const ordered = Math.max(1, Number(form.ksb_ordered_qty) || 1);
                        const loggedCount = editInwardBatches.reduce((s, b) => s + b.pieces.length, 0);
                        const remaining = Math.max(0, ordered - loggedCount);
                        if (remaining <= 0) return null;
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              const fallbackMeta = resolveRegisterMetaForLine({
                                customerId: form.customer_id,
                                endOemId: form.end_oem_id,
                                poNo: form.ksb_po_no,
                                poDate: form.ksb_po_date,
                                componentId: form.component_id,
                                variantId: form.variant_id,
                                rate: form.unit_rate_inr,
                                rawCode: form.raw_material_code,
                                deliveryDate: form.delivery_date,
                                despatchMonth: form.ksb_despatch_month || form.ksb_required_month,
                                flangeOverride: form.flange_standard_override,
                                remarks: form.remarks,
                              });
                              setEditInwardBatches((prev) => [
                                ...prev,
                                buildDefaultInwardBatchDraft({
                                  qty: remaining,
                                  poNo: form.ksb_po_no,
                                  enabled: true,
                                  existingCount: loggedCount,
                                  registerMeta: fallbackMeta,
                                }),
                              ]);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                          >
                            <Plus className="h-3.5 w-3.5" /> Add Inward Batch ({remaining} pending)
                          </button>
                        );
                      })()}
                    </div>

                    {editInwardBatches.length === 0 ? (
                      <div className="rounded border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-500">
                        No inward batches logged on this PO component yet. Click <strong>Add Inward Batch</strong> above to log inward castings &amp; Job Sr. Nos.
                      </div>
                    ) : (
                      editInwardBatches.map((batchDraft, bIdx) => {
                        const ordered = Math.max(1, Number(form.ksb_ordered_qty) || 1);
                        const otherCount = editInwardBatches.reduce(
                          (s, b, idx) => (idx === bIdx ? s : s + b.pieces.length),
                          0
                        );
                        const maxForBatch = Math.max(1, ordered - otherCount);
                        return (
                          <InlineInwardSection
                            key={batchDraft.batch_id ?? `new-batch-${bIdx}`}
                            draft={batchDraft}
                            onChange={(nextBatch) =>
                              setEditInwardBatches((prev) =>
                                prev.map((item, idx) => (idx === bIdx ? nextBatch : item))
                              )
                            }
                            flowType={form.flow_type}
                            poNo={form.ksb_po_no}
                            maxQty={maxForBatch}
                            existingCount={otherCount}
                            allowToggle={false}
                            title={
                              batchDraft.batch_id
                                ? `Inward Batch #${bIdx + 1} (Editable)`
                                : `New Inward Batch #${bIdx + 1}`
                            }
                            onRemoveBatch={
                              !batchDraft.batch_id
                                ? () =>
                                  setEditInwardBatches((prev) =>
                                    prev.filter((_, idx) => idx !== bIdx)
                                  )
                                : undefined
                            }
                          />
                        );
                      })
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-3 border-t border-slate-200 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="font-semibold text-slate-900">
                      PO Components &amp; Inward Castings ({poLinesDraft.length})
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPoLinesDraft((prev) => [
                          ...prev,
                          makeDefaultLineDraft(prev.length, {
                            customerId: form.customer_id,
                            endOemId: form.end_oem_id,
                            poNo: form.ksb_po_no,
                            poDate: form.ksb_po_date,
                            remarks: form.remarks,
                          }),
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Component to PO
                    </button>
                  </div>

                  <div className="space-y-4">
                    {poLinesDraft.map((ln, idx) => {
                      const rowComp = components.find((c) => c.id === ln.component_id);
                      const updateLine = (patch: Partial<PoLineDraft>) =>
                        setPoLinesDraft((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
                        );
                      return (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-semibold text-slate-700">
                              Component #{idx + 1} (Item {ln.line_item_no})
                            </span>
                            {poLinesDraft.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPoLinesDraft((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:text-rose-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Remove
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                            <div className="sm:col-span-1">
                              <label className="block font-medium text-slate-700 mb-1 whitespace-nowrap">
                                Item No.
                              </label>
                              <input
                                value={ln.line_item_no}
                                onChange={(e) => updateLine({ line_item_no: e.target.value })}
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
                              />
                            </div>
                            <div className="sm:col-span-4">
                              <label className="block font-medium text-slate-700 mb-1 whitespace-nowrap">
                                Component *
                              </label>
                              <ComponentCombobox
                                components={components}
                                value={ln.component_id}
                                onChange={(compId) => {
                                  const comp = components.find((c) => c.id === compId);
                                  const v = comp?.variants?.[0];
                                  const nextRate = String(v?.job_work_rate_inr ?? ln.unit_rate_inr);
                                  const nextRaw = v?.raw_code ?? "";
                                  const nextFlange = v?.flange_standard ?? "";
                                  const nextMeta = resolveRegisterMetaForLine({
                                    customerId: form.customer_id,
                                    endOemId: form.end_oem_id,
                                    poNo: form.ksb_po_no,
                                    poDate: form.ksb_po_date,
                                    componentId: compId,
                                    variantId: v?.id ?? "",
                                    rate: nextRate,
                                    rawCode: nextRaw,
                                    deliveryDate: ln.delivery_date,
                                    flangeOverride: nextFlange,
                                    remarks: form.remarks,
                                  });
                                  updateLine({
                                    component_id: compId,
                                    variant_id: v?.id ?? "",
                                    unit_rate_inr: nextRate,
                                    raw_material_code: nextRaw,
                                    hydro_plan_ref: comp?.hydro_test_plan ?? "",
                                    flange_standard_override: nextFlange,
                                    inward: {
                                      ...ln.inward,
                                      register_meta: nextMeta,
                                    },
                                  });
                                }}
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block font-medium text-slate-700 mb-1 whitespace-nowrap">
                                Material / IN Variant
                              </label>
                              <select
                                value={ln.variant_id}
                                onChange={(e) => {
                                  const v = rowComp?.variants?.find((x) => x.id === e.target.value);
                                  const nextRate = String(v?.job_work_rate_inr ?? ln.unit_rate_inr);
                                  const nextRaw = v?.raw_code ?? "";
                                  const nextFlange = v?.flange_standard ?? "";
                                  const nextMeta = resolveRegisterMetaForLine({
                                    customerId: form.customer_id,
                                    endOemId: form.end_oem_id,
                                    poNo: form.ksb_po_no,
                                    poDate: form.ksb_po_date,
                                    componentId: ln.component_id,
                                    variantId: e.target.value,
                                    rate: nextRate,
                                    rawCode: nextRaw,
                                    deliveryDate: ln.delivery_date,
                                    flangeOverride: nextFlange,
                                    remarks: form.remarks,
                                  });
                                  updateLine({
                                    variant_id: e.target.value,
                                    unit_rate_inr: nextRate,
                                    raw_material_code: nextRaw,
                                    flange_standard_override: nextFlange,
                                    inward: {
                                      ...ln.inward,
                                      register_meta: nextMeta,
                                    },
                                  });
                                }}
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                              >
                                {(rowComp?.variants ?? []).map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {v.material_grade} · {v.in_code ?? "No IN"}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block font-medium text-slate-700 mb-1 whitespace-nowrap">
                                Ordered Qty *
                              </label>
                              <input
                                required
                                type="number"
                                min={1}
                                value={ln.ksb_ordered_qty}
                                onChange={(e) => {
                                  const nextOrderedStr = e.target.value;
                                  const nextOrdered = Math.max(1, Number(nextOrderedStr) || 1);
                                  updateLine({
                                    ksb_ordered_qty: nextOrderedStr,
                                    inward: {
                                      ...ln.inward,
                                      qty: nextOrdered,
                                      pieces: generatePieceDrafts({
                                        poNo: form.ksb_po_no,
                                        qty: nextOrdered,
                                        startSr: ln.inward.start_sr_no,
                                        defaultHeat: ln.inward.default_heat,
                                        existingPieces: ln.inward.pieces,
                                        jsonsDcNo:
                                          form.flow_type === "FOUNDRY_MEDIATED"
                                            ? ln.inward.jsons_dc_no
                                            : "",
                                      }),
                                    },
                                  });
                                }}
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block font-medium text-slate-700 mb-1 whitespace-nowrap">
                                Rate (INR)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                value={ln.unit_rate_inr}
                                onChange={(e) => {
                                  const nextRate = e.target.value;
                                  updateLine({
                                    unit_rate_inr: nextRate,
                                    inward: {
                                      ...ln.inward,
                                      register_meta: {
                                        ...ln.inward.register_meta,
                                        rate: nextRate,
                                      },
                                    },
                                  });
                                }}
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                            <div>
                              <label className="block font-medium text-slate-700 mb-1">
                                Production Order No.
                              </label>
                              <input
                                value={ln.production_order_no}
                                onChange={(e) =>
                                  updateLine({ production_order_no: e.target.value })
                                }
                                placeholder="001210273338"
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700 mb-1">
                                Raw Material Code
                              </label>
                              <input
                                value={ln.raw_material_code}
                                onChange={(e) => {
                                  const nextRaw = e.target.value;
                                  updateLine({
                                    raw_material_code: nextRaw,
                                    inward: {
                                      ...ln.inward,
                                      register_meta: {
                                        ...ln.inward.register_meta,
                                        raw_code: nextRaw,
                                      },
                                    },
                                  });
                                }}
                                placeholder="IN070618"
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700 mb-1">
                                Hydro Test Plan
                              </label>
                              <input
                                value={ln.hydro_plan_ref}
                                onChange={(e) => updateLine({ hydro_plan_ref: e.target.value })}
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700 mb-1">
                                Delivery Date
                              </label>
                              <input
                                type="date"
                                value={ln.delivery_date}
                                onChange={(e) => {
                                  const nextDel = e.target.value;
                                  updateLine({
                                    delivery_date: nextDel,
                                    inward: {
                                      ...ln.inward,
                                      register_meta: {
                                        ...ln.inward.register_meta,
                                        ksb_despatch_month:
                                          nextDel
                                            ? nextDel.slice(0, 7)
                                            : ln.inward.register_meta.ksb_despatch_month,
                                      },
                                    },
                                  });
                                }}
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                              />
                            </div>
                          </div>

                          {form.flow_type === "FOUNDRY_MEDIATED" && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div>
                                <label className="block font-medium text-amber-800 mb-1">
                                  JSONS Product Code (PC)
                                </label>
                                <input
                                  value={ln.product_code}
                                  onChange={(e) => updateLine({ product_code: e.target.value })}
                                  placeholder="LO0100"
                                  className="w-full rounded border border-amber-300 bg-amber-50/40 px-2 py-1.5 font-mono"
                                />
                              </div>
                              <div>
                                <label className="block font-medium text-amber-800 mb-1">
                                  JSONS PO Seq No.
                                </label>
                                <input
                                  value={ln.jsons_po_seq_no}
                                  onChange={(e) => updateLine({ jsons_po_seq_no: e.target.value })}
                                  placeholder="26/12642/10"
                                  className="w-full rounded border border-amber-300 bg-amber-50/40 px-2 py-1.5 font-mono"
                                />
                              </div>
                              <div>
                                <label className="block font-medium text-amber-800 mb-1">
                                  Casting Draw Ref
                                </label>
                                <input
                                  value={ln.draw_ref_no}
                                  onChange={(e) => updateLine({ draw_ref_no: e.target.value })}
                                  placeholder="R33846-00"
                                  className="w-full rounded border border-amber-300 bg-amber-50/40 px-2 py-1.5 font-mono"
                                />
                              </div>
                            </div>
                          )}

                          <InlineInwardSection
                            draft={ln.inward}
                            onChange={(nextInward) => updateLine({ inward: nextInward })}
                            flowType={form.flow_type}
                            poNo={form.ksb_po_no}
                            maxQty={Math.max(1, Number(ln.ksb_ordered_qty) || 1)}
                            allowToggle
                            title={`Log Inward & Assign Job Sr. Nos. (Component #${idx + 1})`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 shrink-0">
              <div>
                {editingPo &&
                  (!confirmDeletePo ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setConfirmDeletePo(true)}
                      className="inline-flex items-center gap-1.5 rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete PO Completely
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-2 rounded border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs">
                      <span className="font-semibold text-rose-800">
                        Delete PO {form.ksb_po_no} &amp; all linked records?
                      </span>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={handleDeletePO}
                        className="rounded bg-rose-600 px-2.5 py-1 font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                      >
                        {isPending ? "Deleting..." : "Confirm Delete"}
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => setConfirmDeletePo(false)}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-700 hover:bg-slate-50"
                      >
                        No
                      </button>
                    </div>
                  ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeletePo(false);
                    setModalOpen(false);
                    setEditingPo(null);
                  }}
                  className="rounded border border-slate-300 px-4 py-2 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {isPending
                    ? "Saving..."
                    : editingPo
                      ? "Update PO & Inward Details"
                      : poLinesDraft.some((ln) => ln.inward.enabled)
                        ? "Save Purchase Order & Log Inward"
                        : "Save Purchase Order"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Inward Material Receipt & Piece Serialization Modal */}
      {inwardTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-hidden">
          <form
            onSubmit={handleLogInward}
            className="w-full max-w-5xl rounded-xl bg-white border border-slate-200 shadow-xl flex flex-col max-h-[90vh] overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 shrink-0">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Log Inward Castings &amp; Assign Job Sr. Nos.
                </h2>
                <div className="text-xs text-slate-500">
                  PO {inwardTarget.ksb_po_no} · {inwardTarget.component_name} ({inwardTarget.size_label}) ·
                  Ordered: <strong>{inwardTarget.ksb_ordered_qty}</strong> · Recd:{" "}
                  <strong>{inwardTarget.qty_received_total}</strong> · Pending:{" "}
                  <strong className="text-blue-700">
                    {Math.max(
                      0,
                      Number(inwardTarget.ksb_ordered_qty ?? 0) -
                      Number(inwardTarget.qty_received_total ?? 0)
                    )}
                  </strong>
                </div>
              </div>
              <button type="button" onClick={() => setInwardTarget(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {inwardErr && (
                <div className="rounded bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-800">
                  {inwardErr}
                </div>
              )}

              <InlineInwardSection
                draft={inwardModalDraft}
                onChange={setInwardModalDraft}
                flowType={inwardTarget.flow_type}
                poNo={inwardTarget.ksb_po_no}
                maxQty={Math.max(
                  1,
                  Number(inwardTarget.ksb_ordered_qty ?? 0) -
                  Number(inwardTarget.qty_received_total ?? 0)
                )}
                existingCount={
                  pieces.filter((p) => p.po_line_item_id === inwardTarget.po_line_item_id).length
                }
                allowToggle={false}
              />
            </div>

            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50/70 shrink-0">
              <button
                type="button"
                onClick={() => setInwardTarget(null)}
                className="rounded border border-slate-300 px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="rounded bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {isPending ? "Saving..." : "Save Inward Batch & Pieces"}
              </button>
            </div>
          </form>
        </div>
      )}
      {registerModalOpen && (
        <CommonInwardRegisterModal
          open={registerModalOpen}
          onClose={() => setRegisterModalOpen(false)}
          initialTrack={track}
        />
      )}
    </div>
  );
}

function FragmentRow({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
