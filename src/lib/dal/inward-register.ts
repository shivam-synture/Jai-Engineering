import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  cleanPriorityValue,
  cleanRegisterValue,
  detectComponentFamily,
  formatDisplayDate,
  type CommonInwardRegisterRow,
} from "@/lib/utils/inward-register-export";

export interface InwardRegisterFilter {
  poId?: string;
  track?: "ALL" | "KSB" | "JSONS";
  status?: "ALL" | "PENDING" | "DISP";
  fromDate?: string;
  toDate?: string;
  batchIds?: string[];
}

interface RawChallanInfo {
  challan_no: string;
  challan_date: string;
  challan_kind: string;
}

interface RawChallanLink {
  challan?: RawChallanInfo | RawChallanInfo[] | null;
}

interface RawPieceRow {
  id: string;
  inward_batch_id: string;
  jai_serial_no: string;
  heat_no: string;
  rt_no: string | null;
  raw_code_actual: string | null;
  flange_standard_actual: string | null;
  flange_confirmed: boolean | null;
  wr_available: boolean | null;
  throttle_available: boolean | null;
  current_status: string;
  challans?: RawChallanLink | RawChallanLink[] | null;
}

interface RawBatchRow {
  id: string;
  po_line_item_id: string;
  inward_challan_no: string | null;
  inward_challan_date: string | null;
  received_date: string;
  received_qty: number;
  ksb_batch_ref: string | null;
  jsons_dc_no: string | null;
  register_meta: Record<string, string | null | undefined> | null;
  po_line?: {
    id: string;
    purchase_order_id: string;
    line_item_no: string;
    unit_rate_inr: number;
    production_order_no: string | null;
    raw_material_code: string | null;
    jsons_po_seq_no: string | null;
    delivery_date: string | null;
    ksb_required_month: string | null;
    ksb_despatch_month: string | null;
    flange_standard_override: string | null;
    remarks: string | null;
    purchase_order?: {
      id: string;
      flow_type: "DIRECT" | "FOUNDRY_MEDIATED";
      ksb_po_no: string;
      ksb_po_date: string | null;
      foundry_po_ref: string | null;
      priority: string | null;
      remarks: string | null;
      customer?: { short_name: string } | null;
      end_oem?: { short_name: string } | null;
    } | null;
    component?: {
      id: string;
      name: string;
      size_label: string;
      base_drawing_no: string;
      drawing_rev: string | null;
      execution_drawing_no: string | null;
      execution_formula_note: string | null;
      connection_drilling_opts: string[] | null;
      stage_taper_spec: string | null;
      stage_drill_holes: number | null;
      stage_drill_dist_mm: number | null;
      default_quality_class: string | null;
      requires_wr: boolean;
      wr_size_spec: string | null;
      wr_in_code: string | null;
      requires_throttle: boolean;
      throttle_spec: string | null;
      throttle_in_code: string | null;
      hg_no_of_holes: number | null;
      hg_bore_dia: string | null;
    } | null;
    variant?: {
      id: string;
      material_grade: string;
      quality_class: string | null;
      in_code: string | null;
      raw_code: string | null;
      flange_standard: string | null;
    } | null;
  } | null;
}

export async function getCommonInwardRegisterRows(
  filter: InwardRegisterFilter = {}
): Promise<CommonInwardRegisterRow[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  let batchQuery = supabase
    .from("inward_batches")
    .select(
      `
      id, po_line_item_id, inward_challan_no, inward_challan_date, received_date,
      received_qty, ksb_batch_ref, jsons_dc_no, register_meta,
      po_line:po_line_items(
        id, purchase_order_id, line_item_no, unit_rate_inr, production_order_no,
        raw_material_code, jsons_po_seq_no, delivery_date, ksb_required_month,
        ksb_despatch_month, flange_standard_override, remarks,
        purchase_order:purchase_orders(
          id, flow_type, ksb_po_no, ksb_po_date, foundry_po_ref, priority, remarks,
          customer:customers!purchase_orders_customer_id_fkey(short_name),
          end_oem:customers!purchase_orders_end_oem_id_fkey(short_name)
        ),
        component:components(
          id, name, size_label, base_drawing_no, drawing_rev, execution_drawing_no,
          execution_formula_note, connection_drilling_opts, stage_taper_spec, stage_drill_holes, stage_drill_dist_mm,
          default_quality_class, requires_wr, wr_size_spec, wr_in_code,
          requires_throttle, throttle_spec, throttle_in_code, hg_no_of_holes, hg_bore_dia
        ),
        variant:component_variants(
          id, material_grade, quality_class, in_code, raw_code, flange_standard
        )
      )
    `
    )
    .order("received_date", { ascending: true })
    .order("created_at", { ascending: true });

  if (filter.fromDate) batchQuery = batchQuery.gte("received_date", filter.fromDate);
  if (filter.toDate) batchQuery = batchQuery.lte("received_date", filter.toDate);

  const { data: batchesData } = await batchQuery;
  const rawBatches = (batchesData ?? []) as unknown as RawBatchRow[];

  const scopedBatches = rawBatches.filter((b) => {
    const po = b.po_line?.purchase_order;
    if (!po) return false;
    if (filter.poId && po.id !== filter.poId) return false;
    if (filter.track === "KSB" && po.flow_type !== "DIRECT") return false;
    if (filter.track === "JSONS" && po.flow_type !== "FOUNDRY_MEDIATED") return false;
    return true;
  });

  if (scopedBatches.length === 0) return [];

  const batchIds = scopedBatches.map((b) => b.id);
  const { data: piecesData } = await supabase
    .from("casting_pieces")
    .select(
      `
      id, inward_batch_id, jai_serial_no, heat_no, rt_no, raw_code_actual,
      flange_standard_actual, flange_confirmed, wr_available, throttle_available,
      current_status,
      challans:delivery_challan_pieces(
        challan:delivery_challans(challan_no, challan_date, challan_kind)
      )
    `
    )
    .in("inward_batch_id", batchIds)
    .order("created_at", { ascending: true })
    .order("jai_serial_no", { ascending: true });

  const piecesByBatch = new Map<string, RawPieceRow[]>();
  for (const p of (piecesData ?? []) as unknown as RawPieceRow[]) {
    const list = piecesByBatch.get(p.inward_batch_id) ?? [];
    list.push(p);
    piecesByBatch.set(p.inward_batch_id, list);
  }

  const rows: CommonInwardRegisterRow[] = [];

  for (const batch of scopedBatches) {
    const line = batch.po_line;
    const po = line?.purchase_order;
    if (!line || !po) continue;

    const meta = (batch.register_meta ?? {}) as Record<string, string | null | undefined>;
    const batchPieces = piecesByBatch.get(batch.id) ?? [];

    const description =
      cleanRegisterValue(meta.description) ??
      cleanRegisterValue(line.component?.name);
    const { isVolute, isStage, isHg } = detectComponentFamily(description);

    // Company & Plant parsing (supports "KSB Shirwal" / "KSB Chinchwad" / "JSONS")
    const rawCompany =
      cleanRegisterValue(meta.company) ?? cleanRegisterValue(po.customer?.short_name);
    let company = rawCompany;
    let plant = cleanRegisterValue(meta.plant);
    if (!plant && rawCompany) {
      const upper = rawCompany.toUpperCase();
      if (upper.includes("SHIRWAL")) {
        company = upper.includes("KSB") ? "KSB" : rawCompany;
        plant = "SHIRWAL";
      } else if (upper.includes("CHINCHWAD")) {
        company = upper.includes("KSB") ? "KSB" : rawCompany;
        plant = "CHINCHWAD";
      }
    }
    if (!plant) {
      const oem = cleanRegisterValue(po.end_oem?.short_name)?.toUpperCase() ?? "";
      if (oem.includes("SHIRWAL")) plant = "SHIRWAL";
      else if (oem.includes("CHINCHWAD")) plant = "CHINCHWAD";
    }
    if (company?.toUpperCase().startsWith("KSB ")) {
      company = "KSB";
    }
    if (plant?.toUpperCase().startsWith("KSB ")) {
      plant = plant.slice(4).trim() || null;
    }

    const heatSeen = new Set<string>();
    const heatList: string[] = [];
    for (const p of batchPieces) {
      const h = cleanRegisterValue(p.heat_no);
      if (!h) continue;
      const key = h.toUpperCase();
      if (!heatSeen.has(key)) {
        heatSeen.add(key);
        heatList.push(h);
      }
    }
    const heatNo = heatList.join(", ") || null;

    const rtNo =
      Array.from(
        new Set(
          [
            cleanRegisterValue(meta.rt_no),
            ...batchPieces.map((p) => cleanRegisterValue(p.rt_no)),
          ].filter((x): x is string => Boolean(x))
        )
      ).join(", ") || null;

    const rawCode =
      cleanRegisterValue(meta.raw_code) ??
      cleanRegisterValue(line.raw_material_code) ??
      cleanRegisterValue(line.variant?.raw_code) ??
      cleanRegisterValue(batchPieces.find((p) => p.raw_code_actual)?.raw_code_actual);

    const poNo = cleanRegisterValue(meta.po_no) ?? cleanRegisterValue(po.ksb_po_no);
    const date =
      formatDisplayDate(meta.po_date) ??
      formatDisplayDate(po.ksb_po_date) ??
      formatDisplayDate(batch.received_date);

    const size =
      cleanRegisterValue(meta.size) ?? cleanRegisterValue(line.component?.size_label);

    const ksbDespatchMonth =
      cleanRegisterValue(meta.ksb_despatch_month) ??
      cleanRegisterValue(line.ksb_despatch_month) ??
      cleanRegisterValue(line.ksb_required_month) ??
      formatDisplayDate(line.delivery_date);

    const dnSize = cleanRegisterValue(meta.dn_size);
    const flangeDetails =
      cleanRegisterValue(meta.flange_details) ??
      cleanRegisterValue(line.flange_standard_override) ??
      cleanRegisterValue(line.variant?.flange_standard);

    const defaultDrg = [line.component?.base_drawing_no, line.component?.drawing_rev]
      .map((x) => cleanRegisterValue(x))
      .filter(Boolean)
      .join(" ");
    const drawingNo = cleanRegisterValue(meta.drawing_no) ?? (defaultDrg || null);
    const subMachiningDrg =
      cleanRegisterValue(meta.sub_machining_drg) ??
      cleanRegisterValue(line.component?.execution_drawing_no);
    const executionFormulaNote =
      cleanRegisterValue(meta.execution_formula_note) ??
      cleanRegisterValue(line.component?.execution_formula_note);

    const inCode =
      cleanRegisterValue(meta.in_code) ?? cleanRegisterValue(line.variant?.in_code);
    const material =
      cleanRegisterValue(meta.material) ?? cleanRegisterValue(line.variant?.material_grade);
    const qualityClass =
      cleanRegisterValue(meta.quality_class) ??
      cleanRegisterValue(line.variant?.quality_class) ??
      cleanRegisterValue(line.component?.default_quality_class);

    // Component-category-gated technical fields ("not related fields should not get printed")
    const connectionDrilling = isVolute
      ? cleanRegisterValue(meta.connection_drilling) ??
        cleanRegisterValue((line.component?.connection_drilling_opts ?? []).join(", "))
      : null;

    const taperSize = isStage
      ? cleanRegisterValue(meta.taper_size) ?? cleanRegisterValue(line.component?.stage_taper_spec)
      : null;
    const noOfHoles = isStage
      ? cleanRegisterValue(meta.no_of_holes) ?? cleanRegisterValue(line.component?.stage_drill_holes)
      : null;
    const drillDist = isStage
      ? cleanRegisterValue(meta.drill_dist) ?? cleanRegisterValue(line.component?.stage_drill_dist_mm)
      : null;

    const hgNoOfHoles = isHg
      ? cleanRegisterValue(meta.hg_no_of_holes) ?? cleanRegisterValue(line.component?.hg_no_of_holes)
      : null;
    const hgBoreDia = isHg
      ? cleanRegisterValue(meta.hg_bore_dia) ?? cleanRegisterValue(line.component?.hg_bore_dia)
      : null;

    // Wear Ring fields (omit "NA" placeholders)
    const rawWrSize =
      cleanRegisterValue(meta.wear_ring_size) ?? cleanRegisterValue(line.component?.wr_size_spec);
    const rawWrCode =
      cleanRegisterValue(meta.wr_in_code) ?? cleanRegisterValue(line.component?.wr_in_code);
    const rawWrAvail = cleanRegisterValue(meta.wr_availability);
    const hasWrData = Boolean(
      line.component?.requires_wr ||
        rawWrSize ||
        rawWrCode ||
        (rawWrAvail && rawWrAvail.toUpperCase() === "AVL")
    );
    const wearRingSize = hasWrData ? rawWrSize : null;
    const wrAvailability = hasWrData ? rawWrAvail ?? "AVL" : null;
    const wrInCode = hasWrData ? rawWrCode : null;

    // Throttle fields (Volute-gated & omit "NA" placeholders)
    const rawThFit = isVolute
      ? cleanRegisterValue(meta.throttle_fitment) ?? cleanRegisterValue(line.component?.throttle_spec)
      : null;
    const rawThCode = isVolute
      ? cleanRegisterValue(meta.throttle_in_code) ?? cleanRegisterValue(line.component?.throttle_in_code)
      : null;
    const rawThAvail = isVolute ? cleanRegisterValue(meta.throttle_availability) : null;
    const hasThData = Boolean(
      isVolute &&
        (line.component?.requires_throttle ||
          rawThFit ||
          rawThCode ||
          (rawThAvail && rawThAvail.toUpperCase() === "AVL"))
    );
    const throttleFitment = hasThData ? rawThFit : null;
    const throttleAvailability = hasThData ? rawThAvail ?? "AVL" : null;
    const throttleInCode = hasThData ? rawThCode : null;

    // Dispatch aggregation from linked delivery_challan_pieces
    const challanCounts = new Map<string, { challanNo: string; challanDate: string; qty: number }>();
    let dispatchedPieceCount = 0;
    for (const p of batchPieces) {
      const rawLinks = Array.isArray(p.challans)
        ? p.challans
        : p.challans
          ? [p.challans]
          : [];
      const chList = rawLinks
        .flatMap((c) => (Array.isArray(c.challan) ? c.challan : c.challan ? [c.challan] : []))
        .filter((c): c is RawChallanInfo => Boolean(c));
      if (chList.length > 0) {
        dispatchedPieceCount += 1;
        const ch = chList[0];
        const key = `${ch.challan_no}|${ch.challan_date}`;
        const prev = challanCounts.get(key);
        if (prev) {
          prev.qty += 1;
        } else {
          challanCounts.set(key, {
            challanNo: ch.challan_no,
            challanDate: ch.challan_date,
            qty: 1,
          });
        }
      }
    }

    const dispatchDetails =
      Array.from(challanCounts.values())
        .map(
          (c) =>
            `${c.challanNo} DATED ${formatDisplayDate(c.challanDate) ?? c.challanDate} - ${c.qty} NOS`
        )
        .join("; ") || null;

    const qtyReceived = Number(batch.received_qty || batchPieces.length || 0);
    const qtyDespatch = dispatchedPieceCount;
    const balQty = Math.max(0, qtyReceived - qtyDespatch);
    const rate = Number(cleanRegisterValue(meta.rate) ?? line.unit_rate_inr ?? 0) || 0;
    const amountReceived = Number((qtyReceived * rate).toFixed(2));
    const amountDispatched = Number((qtyDespatch * rate).toFixed(2));
    const balanceAmount = Number((balQty * rate).toFixed(2));

    const derivedStatus =
      qtyReceived > 0 && qtyDespatch >= qtyReceived
        ? "DISP"
        : qtyDespatch > 0
          ? "PARTIAL"
          : cleanRegisterValue(meta.status) ?? "INWARD";

    if (filter.status === "DISP" && balQty > 0) continue;
    if (filter.status === "PENDING" && balQty === 0) continue;

    rows.push({
      batchId: batch.id,
      poId: po.id,
      poLineItemId: line.id,
      flowType: po.flow_type,
      inwardChallanNo: batch.inward_challan_no,
      receivedDate: batch.received_date,
      srNo: rows.length + 1,
      company,
      plant,
      heatNo,
      rawCode,
      rtNo,
      poNo,
      date,
      description,
      size,
      ksbDespatchMonth,
      dnSize,
      flangeDetails,
      drawingNo,
      subMachiningDrg,
      executionFormulaNote,
      connectionDrilling,
      inCode,
      material,
      taperSize,
      noOfHoles,
      drillDist,
      qualityClass,
      rate,
      qtyReceived,
      qtyDespatch,
      balQty,
      amountReceived,
      amountDispatched,
      balanceAmount,
      priority: cleanPriorityValue(meta.priority ?? po.priority),
      wearRingSize,
      wrAvailability,
      wrInCode,
      hgNoOfHoles,
      hgBoreDia,
      throttleFitment,
      throttleAvailability,
      throttleInCode,
      dispatchDetails,
      status: derivedStatus,
      remark: cleanRegisterValue(meta.remark) ?? cleanRegisterValue(line.remarks),
    });
  }

  if (filter.batchIds && filter.batchIds.length > 0) {
    const allowed = new Set(filter.batchIds);
    const filtered = rows
      .filter((r) => allowed.has(r.batchId))
      .map((r, idx) => ({ ...r, srNo: idx + 1 }));
    return filtered;
  }

  return rows;
}
