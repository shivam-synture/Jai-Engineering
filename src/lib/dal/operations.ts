import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export interface PoBalanceRow {
  po_line_item_id: string;
  flow_type: "DIRECT" | "FOUNDRY_MEDIATED";
  customer_name: string;
  end_oem_name: string;
  ksb_po_no: string;
  line_item_no: string;
  component_name: string;
  size_label: string;
  base_drawing_no: string;
  material_grade: string | null;
  in_code: string | null;
  flange_standard: string | null;
  ksb_ordered_qty: number;
  qty_received_total: number;
  qty_dispatched_billable: number;
  qty_returned_nb: number;
  bal_qty_at_jai: number;
  bal_qty_from_foundry: number;
  unit_rate_inr: number;
  wip_amount_inr: number;
  ksb_required_month: string | null;
}

export interface PoLineDetailRow {
  id: string;
  purchase_order_id: string;
  line_item_no: string;
  component_id: string;
  variant_id: string | null;
  ksb_ordered_qty: number;
  unit_rate_inr: number;
  ksb_required_month: string | null;
  delivery_date: string | null;
  production_order_no: string | null;
  raw_material_code: string | null;
  inspection_info: string | null;
  flange_drg_no: string | null;
  hydro_plan_ref: string | null;
  material_wt_kg: number | null;
  product_code: string | null;
  jsons_po_seq_no: string | null;
  draw_ref_no: string | null;
  ksb_despatch_month: string | null;
  flange_confirmed: boolean;
  flange_standard_override: string | null;
  remarks: string | null;
  purchase_order?: {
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
    remarks: string | null;
  } | null;
  component?: {
    id: string;
    name: string;
    size_label: string;
    base_drawing_no: string;
    drawing_rev: string | null;
    execution_drawing_no?: string | null;
    execution_formula_note?: string | null;
    connection_drilling_opts?: string[] | null;
    stage_taper_spec?: string | null;
    stage_drill_holes?: number | null;
    stage_drill_dist_mm?: number | null;
    default_quality_class?: string | null;
    requires_wr?: boolean | null;
    wr_size_spec?: string | null;
    wr_in_code?: string | null;
    requires_throttle?: boolean | null;
    throttle_spec?: string | null;
    throttle_in_code?: string | null;
    hg_no_of_holes?: number | null;
    hg_bore_dia?: string | null;
  } | null;
  variant?: {
    id: string;
    material_grade: string;
    quality_class?: string | null;
    in_code: string | null;
    raw_code: string | null;
    flange_standard: string | null;
  } | null;
}

export interface InwardBatchDetailRow {
  id: string;
  po_line_item_id: string;
  inward_challan_no: string | null;
  inward_challan_date: string | null;
  received_date: string;
  received_qty: number;
  ksb_batch_ref: string | null;
  jsons_dc_no: string | null;
  jsons_dc_date: string | null;
  goods_value_inr: number | null;
  nature_of_processing: string | null;
  expected_duration_days: number | null;
  register_meta: Record<string, string | null | undefined> | null;
}

export interface InstrumentRow {
  id: string;
  ident_no: string;
  category_prefix: string;
  description: string;
  measuring_range: string;
  last_cal_date: string;
  cal_due_date: string;
  status: string;
}

export interface CastingPieceRow {
  id: string;
  inward_batch_id: string;
  po_line_item_id: string;
  jai_serial_no: string;
  heat_no: string;
  po_piece_ref: string | null;
  jsons_po_seq_ref: string | null;
  current_status: string;
  repair_cycle_count: number;
  incoming_crack_note: string | null;
  created_at: string;
  po_line?: {
    id: string;
    unit_rate_inr: number;
    production_order_no: string | null;
    raw_material_code: string | null;
    product_code: string | null;
    jsons_po_seq_no: string | null;
    draw_ref_no: string | null;
    purchase_order?: {
      id: string;
      flow_type: "DIRECT" | "FOUNDRY_MEDIATED";
      ksb_po_no: string;
      ksb_po_date: string | null;
      customer_id: string;
      end_oem_id: string;
    } | null;
    component?: {
      id: string;
      name: string;
      size_label: string;
      base_drawing_no: string;
      drawing_rev: string | null;
      pdi_format_code: string;
      inpir_format_code: string | null;
      hydro_test_plan: string | null;
      hydro_hold_minutes: number;
    } | null;
    variant?: {
      id: string;
      material_grade: string;
      in_code: string | null;
      raw_code: string | null;
      flange_standard: string | null;
    } | null;
  } | null;
}

export interface LockedPoConfig {
  id: string;
  ksb_po_no: string;
  ksb_po_date?: string | null;
  foundry_po_ref?: string | null;
  flow_type: "DIRECT" | "FOUNDRY_MEDIATED";
  customer_id: string;
  end_oem_id: string;
  existingDocNos?: {
    inpir?: string[];
    pdi?: string[];
    pdiChallan?: string[];
    hydro?: string[];
    hydroChallan?: string[];
    lpt?: string[];
    challan?: string[];
    invoice?: string[];
  };
}

export interface InspectionReportRow {
  id: string;
  report_no: string;
  report_kind: string;
  format_code: string;
  po_line_item_id?: string | null;
  component_id: string;
  customer_id: string;
  report_date: string;
  operation_start_date: string | null;
  challan_no: string | null;
  total_qty: number | null;
  hydro_note: string | null;
  crack_remarks: string | null;
  status: string;
  created_at: string;
  component?: {
    name: string;
    size_label: string;
    base_drawing_no: string;
    drawing_rev: string | null;
  } | null;
  customer?: {
    company_name: string;
    short_name: string;
  } | null;
  observations?: {
    id: string;
    casting_piece_id: string;
    param_id: string;
    observed_text: string | null;
    observed_numeric: number | null;
    is_pass: boolean;
    machine_no: string | null;
    operator_name: string | null;
    param?: {
      seq_no: number;
      param_name: string;
      instrument_code: string;
    } | null;
    piece?: {
      jai_serial_no: string;
      heat_no: string;
      po_piece_ref: string | null;
      jsons_po_seq_ref: string | null;
    } | null;
  }[];
}

export interface HydroCertificateRow {
  id: string;
  certificate_no: string;
  client_customer_id: string;
  test_date: string;
  witness_date: string | null;
  test_plan_ref: string;
  test_pressure_kgcm2: number;
  holding_minutes: number;
  pressure_gauge_id: string;
  gauge_cal_date_snap: string;
  gauge_due_date_snap: string;
  challan_no: string | null;
  po_no: string | null;
  po_qty: number | null;
  temperature: string;
  test_medium: string;
  remarks: string;
  ok_qty: number | null;
  leakage_qty: number;
  overall_result: string;
  client?: {
    company_name: string;
    address_line1: string | null;
    address_line2: string | null;
    city: string | null;
    pincode: string | null;
  } | null;
  gauge?: {
    ident_no: string;
    measuring_range: string;
  } | null;
  pieces?: {
    piece_result: string;
    piece?: {
      id: string;
      jai_serial_no: string;
      heat_no: string;
      po_line?: {
        component?: {
          name: string;
          size_label: string;
          base_drawing_no: string;
          drawing_rev: string | null;
        } | null;
        variant?: {
          material_grade: string;
          in_code: string | null;
        } | null;
      } | null;
    } | null;
  }[];
}

export interface DeliveryChallanRow {
  id: string;
  challan_no: string;
  challan_kind: "JOB_WORK_REGULAR" | "NON_BILLABLE_RETURN";
  challan_date: string;
  consignee_id: string;
  po_no: string | null;
  po_date: string | null;
  jsons_po_no: string | null;
  product_code: string | null;
  draw_ref_no: string | null;
  vehicle_no: string | null;
  ok_qty: number | null;
  crack_qty: number;
  raw_code_ref: string | null;
  remarks: string | null;
  created_at: string;
  consignee?: {
    id: string;
    company_name: string;
    address_line1: string | null;
    address_line2: string | null;
    city: string | null;
    pincode: string | null;
    gstin: string | null;
  } | null;
  pieces?: {
    piece?: {
      id: string;
      jai_serial_no: string;
      heat_no: string;
      current_status: string;
      po_line?: {
        unit_rate_inr: number;
        component?: {
          name: string;
          size_label: string;
          base_drawing_no: string;
          drawing_rev: string | null;
        } | null;
        variant?: {
          material_grade: string;
          in_code: string | null;
          raw_code: string | null;
        } | null;
      } | null;
    } | null;
  }[];
}

export interface TaxInvoiceRow {
  id: string;
  invoice_no: string;
  invoice_date: string;
  challan_id: string;
  customer_id: string;
  po_no: string | null;
  po_date: string | null;
  ksb_po_no: string | null;
  product_code: string | null;
  draw_ref_no: string | null;
  hsn_code: string;
  material_description: string;
  quantity: number;
  rate_inr: number;
  taxable_amount_inr: number;
  sgst_rate: number;
  cgst_rate: number;
  igst_rate: number;
  sgst_amount_inr: number;
  cgst_amount_inr: number;
  igst_amount_inr: number;
  grand_total_inr: number;
  amount_in_words: string | null;
  challan?: {
    challan_no: string;
    challan_date: string;
  } | null;
  customer?: {
    company_name: string;
    address_line1: string | null;
    address_line2: string | null;
    city: string | null;
    pincode: string | null;
    gstin: string | null;
  } | null;
}

async function fetchCachedInstruments(): Promise<InstrumentRow[]> {
  "use cache";
  cacheTag("instruments");
  cacheLife("hours");

  const admin = createSupabaseAdminClient();
  if (!admin) return [];

  const { data } = await admin
    .from("instruments")
    .select("*")
    .order("ident_no", { ascending: true })
    .limit(60);

  return (data ?? []) as InstrumentRow[];
}

export async function listInstruments(): Promise<InstrumentRow[]> {
  if (!isSupabaseConfigured()) return [];
  if (createSupabaseAdminClient()) {
    return fetchCachedInstruments();
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("instruments")
    .select("*")
    .order("ident_no", { ascending: true })
    .limit(60);
  return (data ?? []) as InstrumentRow[];
}

export interface OperationalSummaryOptions {
  includeCounts?: boolean;
  includeBalances?: boolean;
  includeLineDetails?: boolean;
  includeInstruments?: boolean;
  includeInwardBatches?: boolean;
  includePieces?: boolean;
}

export async function getOperationalSummary(options?: OperationalSummaryOptions) {
  const includeCounts = options?.includeCounts ?? true;
  const includeBalances = options?.includeBalances ?? true;
  const includeLineDetails = options?.includeLineDetails ?? true;
  const includeInstruments = options?.includeInstruments ?? true;
  const includeInwardBatches = options?.includeInwardBatches ?? true;
  const includePieces = options?.includePieces ?? true;

  if (!isSupabaseConfigured()) {
    return {
      source: "preview" as const,
      poBalances: [] as PoBalanceRow[],
      poLineDetails: [] as PoLineDetailRow[],
      instruments: [] as InstrumentRow[],
      inwardBatches: [] as InwardBatchDetailRow[],
      pieces: [] as CastingPieceRow[],
      counts: {
        customers: 5,
        components: 388,
        openPoLines: 0,
        balQtyAtJai: 0,
        balFromFoundry: 0,
        wipValueInr: 0,
      },
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      source: "preview" as const,
      poBalances: [] as PoBalanceRow[],
      poLineDetails: [] as PoLineDetailRow[],
      instruments: [] as InstrumentRow[],
      inwardBatches: [] as InwardBatchDetailRow[],
      pieces: [] as CastingPieceRow[],
      counts: {
        customers: 0,
        components: 0,
        openPoLines: 0,
        balQtyAtJai: 0,
        balFromFoundry: 0,
        wipValueInr: 0,
      },
    };
  }

  const [
    custCountRes,
    compCountRes,
    balancesRes,
    poLineDetailsRes,
    instrumentsList,
    inwardBatchesRes,
    piecesRes,
  ] = await Promise.all([
    includeCounts
      ? supabase.from("customers").select("*", { count: "exact", head: true }).eq("is_active", true)
      : Promise.resolve({ count: 0 }),
    includeCounts
      ? supabase.from("components").select("*", { count: "exact", head: true }).eq("is_active", true)
      : Promise.resolve({ count: 0 }),
    includeBalances
      ? supabase.from("v_po_dual_balance").select("*").order("ksb_required_month", { ascending: true }).limit(100)
      : Promise.resolve({ data: [] }),
    includeLineDetails
      ? supabase
          .from("po_line_items")
          .select(
            `
        id, purchase_order_id, line_item_no, component_id, variant_id, ksb_ordered_qty,
        unit_rate_inr, ksb_required_month, delivery_date, production_order_no, raw_material_code,
        inspection_info, flange_drg_no, hydro_plan_ref, material_wt_kg, product_code,
        jsons_po_seq_no, draw_ref_no, ksb_despatch_month, flange_confirmed, flange_standard_override, remarks,
        purchase_order:purchase_orders(
          id, flow_type, customer_id, end_oem_id, ksb_po_no, ksb_po_date, foundry_po_ref,
          payment_terms, delivery_terms, buyer_contact_name, priority, remarks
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
      `
          )
          .order("created_at", { ascending: false })
          .limit(120)
      : Promise.resolve({ data: [] }),
    includeInstruments ? listInstruments() : Promise.resolve([] as InstrumentRow[]),
    includeInwardBatches
      ? supabase
          .from("inward_batches")
          .select(
            "id, po_line_item_id, inward_challan_no, inward_challan_date, received_date, received_qty, ksb_batch_ref, jsons_dc_no, jsons_dc_date, goods_value_inr, nature_of_processing, expected_duration_days, register_meta"
          )
          .order("received_date", { ascending: true })
          .order("created_at", { ascending: true })
          .limit(200)
      : Promise.resolve({ data: [] }),
    includePieces
      ? supabase
          .from("casting_pieces")
          .select(
            `
        id, inward_batch_id, po_line_item_id, jai_serial_no, heat_no, po_piece_ref, jsons_po_seq_ref,
        current_status, repair_cycle_count, incoming_crack_note, created_at,
        po_line:po_line_items(
          id, unit_rate_inr, production_order_no, raw_material_code, product_code, jsons_po_seq_no, draw_ref_no,
          purchase_order:purchase_orders(id, flow_type, ksb_po_no, ksb_po_date, customer_id, end_oem_id),
          component:components(id, name, size_label, base_drawing_no, drawing_rev, pdi_format_code, inpir_format_code, hydro_test_plan, hydro_hold_minutes),
          variant:component_variants(id, material_grade, in_code, raw_code, flange_standard)
        )
      `
          )
          .order("created_at", { ascending: false })
          .limit(400)
      : Promise.resolve({ data: [] }),
  ]);

  const details = (poLineDetailsRes.data ?? []) as unknown as PoLineDetailRow[];
  const detailOrder = new Map(details.map((d, idx) => [d.id, idx]));
  const rows = ((balancesRes.data ?? []) as PoBalanceRow[]).slice().sort((a, b) => {
    const ia = detailOrder.get(a.po_line_item_id) ?? Number.MAX_SAFE_INTEGER;
    const ib = detailOrder.get(b.po_line_item_id) ?? Number.MAX_SAFE_INTEGER;
    return ia - ib;
  });
  const balQtyAtJai = rows.reduce((acc, r) => acc + (r.bal_qty_at_jai || 0), 0);
  const balFromFoundry = rows.reduce((acc, r) => acc + (r.bal_qty_from_foundry || 0), 0);
  const wipValueInr = rows.reduce((acc, r) => acc + Number(r.wip_amount_inr || 0), 0);

  return {
    source: "supabase" as const,
    poBalances: rows,
    poLineDetails: details,
    instruments: instrumentsList,
    inwardBatches: (inwardBatchesRes.data ?? []) as unknown as InwardBatchDetailRow[],
    pieces: (piecesRes.data ?? []) as unknown as CastingPieceRow[],
    counts: {
      customers: custCountRes.count ?? 0,
      components: compCountRes.count ?? 0,
      openPoLines: rows.length,
      balQtyAtJai,
      balFromFoundry,
      wipValueInr,
    },
  };
}

export async function listInspectionReports(): Promise<InspectionReportRow[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("inspection_reports")
    .select(
      `
      *,
      component:components(name, size_label, base_drawing_no, drawing_rev),
      customer:customers(company_name, short_name),
      observations:inspection_observations(
        id, casting_piece_id, param_id, observed_text, observed_numeric, is_pass, machine_no, operator_name,
        param:component_inspection_params(seq_no, param_name, instrument_code),
        piece:casting_pieces(jai_serial_no, heat_no, po_piece_ref, jsons_po_seq_ref)
      )
    `
    )
    .order("created_at", { ascending: false })
    .limit(40);

  return (data ?? []) as unknown as InspectionReportRow[];
}

export async function listHydroCertificates(): Promise<HydroCertificateRow[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("hydro_certificates")
    .select(
      `
      *,
      client:customers(company_name, address_line1, address_line2, city, pincode),
      gauge:instruments(ident_no, measuring_range),
      pieces:hydro_certificate_pieces(
        piece_result,
        piece:casting_pieces(
          id, jai_serial_no, heat_no,
          po_line:po_line_items(
            component:components(name, size_label, base_drawing_no, drawing_rev),
            variant:component_variants(material_grade, in_code)
          )
        )
      )
    `
    )
    .order("created_at", { ascending: false })
    .limit(40);

  return (data ?? []) as unknown as HydroCertificateRow[];
}

export async function listDispatchDocuments(): Promise<{
  challans: DeliveryChallanRow[];
  invoices: TaxInvoiceRow[];
}> {
  if (!isSupabaseConfigured()) return { challans: [], invoices: [] };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { challans: [], invoices: [] };

  const [{ data: challans }, { data: invoices }] = await Promise.all([
    supabase
      .from("delivery_challans")
      .select(
        `
        *,
        consignee:customers(id, company_name, address_line1, address_line2, city, pincode, gstin),
        pieces:delivery_challan_pieces(
          piece:casting_pieces(
            id, jai_serial_no, heat_no, current_status,
            po_line:po_line_items(
              unit_rate_inr,
              component:components(name, size_label, base_drawing_no, drawing_rev),
              variant:component_variants(material_grade, in_code, raw_code)
            )
          )
        )
      `
      )
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("tax_invoices")
      .select(
        `
        *,
        challan:delivery_challans(challan_no, challan_date),
        customer:customers(company_name, address_line1, address_line2, city, pincode, gstin)
      `
      )
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  return {
    challans: (challans ?? []) as unknown as DeliveryChallanRow[],
    invoices: (invoices ?? []) as unknown as TaxInvoiceRow[],
  };
}

export interface ComponentParamRow {
  id: string;
  component_id: string;
  seq_no: number;
  param_name: string;
  instrument_code: string;
  nominal_value: number | null;
  spec_text: string | null;
  feature_group: string;
}

async function fetchCachedComponentParamsByIds(
  sortedIds: string[]
): Promise<Record<string, ComponentParamRow[]>> {
  "use cache";
  cacheTag("catalog-components");
  cacheLife("hours");

  const admin = createSupabaseAdminClient();
  if (!admin || sortedIds.length === 0) return {};

  const { data } = await admin
    .from("component_inspection_params")
    .select("id, component_id, seq_no, param_name, instrument_code, nominal_value, spec_text, feature_group")
    .in("component_id", sortedIds)
    .order("seq_no", { ascending: true });

  const map: Record<string, ComponentParamRow[]> = {};
  for (const row of (data ?? []) as ComponentParamRow[]) {
    if (!map[row.component_id]) map[row.component_id] = [];
    map[row.component_id].push(row);
  }
  return map;
}

export async function listComponentParamsByIds(
  componentIds: string[]
): Promise<Record<string, ComponentParamRow[]>> {
  if (!isSupabaseConfigured() || componentIds.length === 0) return {};

  const unique = Array.from(new Set(componentIds)).sort();
  if (createSupabaseAdminClient()) {
    return fetchCachedComponentParamsByIds(unique);
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return {};

  const { data } = await supabase
    .from("component_inspection_params")
    .select("id, component_id, seq_no, param_name, instrument_code, nominal_value, spec_text, feature_group")
    .in("component_id", unique)
    .order("seq_no", { ascending: true });

  const map: Record<string, ComponentParamRow[]> = {};
  for (const row of (data ?? []) as ComponentParamRow[]) {
    if (!map[row.component_id]) map[row.component_id] = [];
    map[row.component_id].push(row);
  }
  return map;
}

async function fetchCachedRegisterParamHints(): Promise<Record<string, ComponentParamRow[]>> {
  "use cache";
  cacheTag("catalog-components");
  cacheLife("hours");

  const admin = createSupabaseAdminClient();
  if (!admin) return {};

  const { data } = await admin
    .from("component_inspection_params")
    .select("id, component_id, seq_no, param_name, instrument_code, nominal_value, spec_text, feature_group")
    .or(
      "param_name.ilike.%wear%ring%,param_name.ilike.%throttl%,param_name.ilike.%no%holes%,param_name.ilike.%bore%dia%,param_name.ilike.%taper%,param_name.ilike.%drill%dist%"
    )
    .order("seq_no", { ascending: true });

  const map: Record<string, ComponentParamRow[]> = {};
  for (const row of (data ?? []) as ComponentParamRow[]) {
    if (!map[row.component_id]) map[row.component_id] = [];
    map[row.component_id].push(row);
  }
  return map;
}

export async function listRegisterParamHints(): Promise<Record<string, ComponentParamRow[]>> {
  if (!isSupabaseConfigured()) return {};
  if (createSupabaseAdminClient()) {
    return fetchCachedRegisterParamHints();
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return {};

  const { data } = await supabase
    .from("component_inspection_params")
    .select("id, component_id, seq_no, param_name, instrument_code, nominal_value, spec_text, feature_group")
    .or(
      "param_name.ilike.%wear%ring%,param_name.ilike.%throttl%,param_name.ilike.%no%holes%,param_name.ilike.%bore%dia%,param_name.ilike.%taper%,param_name.ilike.%drill%dist%"
    )
    .order("seq_no", { ascending: true });

  const map: Record<string, ComponentParamRow[]> = {};
  for (const row of (data ?? []) as ComponentParamRow[]) {
    if (!map[row.component_id]) map[row.component_id] = [];
    map[row.component_id].push(row);
  }
  return map;
}

export interface LptPieceEntry {
  part_name: string;
  material_grade: string;
  qty: string;
  heat_no: string;
  exam_date: string;
  result: string;
}

export interface LptCertificateRow {
  id: string;
  certificate_no: string;
  format_code: string;
  client_customer_id: string;
  po_sequence_no: string | null;
  ksb_po_no: string | null;
  our_challan_no: string | null;
  total_qty: number | null;
  test_date: string;
  procedure_ref: string;
  cleaner_make: string | null;
  cleaner_batch: string | null;
  cleaner_mfg: string | null;
  cleaner_expiry: string | null;
  penetrant_make: string | null;
  penetrant_batch: string | null;
  penetrant_mfg: string | null;
  penetrant_expiry: string | null;
  developer_make: string | null;
  developer_batch: string | null;
  developer_mfg: string | null;
  developer_expiry: string | null;
  penetration_time: string | null;
  bleed_out_time: string | null;
  temperature: string | null;
  acceptance_standard: string | null;
  component_status: string | null;
  examination_area: string | null;
  ndt_level2_cert_ref: string | null;
  pieces_json: LptPieceEntry[];
  client?: {
    company_name: string;
    address_line1: string | null;
    address_line2: string | null;
    city: string | null;
    pincode: string | null;
  } | null;
}

export async function listLptCertificates(): Promise<LptCertificateRow[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("lpt_certificates")
    .select(
      `
      *,
      client:customers(company_name, address_line1, address_line2, city, pincode)
    `
    )
    .order("created_at", { ascending: false })
    .limit(40);

  return (data ?? []) as unknown as LptCertificateRow[];
}

export interface PoOptionLine {
  po_line_item_id: string;
  line_item_no: string;
  component_id: string;
  component_name: string;
  size_label: string;
  base_drawing_no: string;
  drawing_rev: string | null;
  inpir_format_code: string | null;
  in_code: string | null;
  material_grade: string | null;
  ksb_ordered_qty: number;
}

export interface PoOption {
  id: string;
  ksb_po_no: string;
  ksb_po_date: string | null;
  flow_type: "DIRECT" | "FOUNDRY_MEDIATED";
  customer_id: string;
  customer_name: string;
  end_oem_id: string;
  end_oem_name: string;
  priority: "NORMAL" | "P1" | "P2" | "P3" | "URGENT";
  lines: PoOptionLine[];
}

export async function listPurchaseOrderOptions(): Promise<PoOption[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("purchase_orders")
    .select(
      `
      id, ksb_po_no, ksb_po_date, flow_type, customer_id, end_oem_id, priority,
      customer:customers!purchase_orders_customer_id_fkey(short_name),
      end_oem:customers!purchase_orders_end_oem_id_fkey(short_name),
      po_line_items(
        id, line_item_no, component_id, ksb_ordered_qty,
        component:components(name, size_label, base_drawing_no, drawing_rev, inpir_format_code),
        variant:component_variants(material_grade, in_code)
      )
    `
    )
    .order("created_at", { ascending: false })
    .limit(100);

  return (data ?? []).map((row) => {
    const r = row as unknown as {
      id: string;
      ksb_po_no: string;
      ksb_po_date: string | null;
      flow_type: "DIRECT" | "FOUNDRY_MEDIATED";
      customer_id: string;
      end_oem_id: string;
      priority: "NORMAL" | "P1" | "P2" | "P3" | "URGENT";
      customer?: { short_name: string } | null;
      end_oem?: { short_name: string } | null;
      po_line_items?: {
        id: string;
        line_item_no: string;
        component_id: string;
        ksb_ordered_qty: number;
        component?: {
          name: string;
          size_label: string;
          base_drawing_no: string;
          drawing_rev: string | null;
          inpir_format_code: string | null;
        } | null;
        variant?: { material_grade: string; in_code: string | null } | null;
      }[];
    };
    return {
      id: r.id,
      ksb_po_no: r.ksb_po_no,
      ksb_po_date: r.ksb_po_date,
      flow_type: r.flow_type,
      customer_id: r.customer_id,
      customer_name: r.customer?.short_name ?? "—",
      end_oem_id: r.end_oem_id,
      end_oem_name: r.end_oem?.short_name ?? "—",
      priority: r.priority,
      lines: (r.po_line_items ?? []).map((l) => ({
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
    };
  });
}

export async function getPurchaseOrderWorkspace(poId: string) {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data: po } = await supabase
    .from("purchase_orders")
    .select(
      `
      *,
      customer:customers!purchase_orders_customer_id_fkey(id, company_name, short_name),
      end_oem:customers!purchase_orders_end_oem_id_fkey(id, company_name, short_name)
    `
    )
    .eq("id", poId)
    .single();

  if (!po) return null;

  const [
    { data: lineItems },
    instruments,
    allReports,
    allHydro,
    allLpt,
    dispatchDocs,
  ] = await Promise.all([
    supabase
      .from("po_line_items")
      .select(
        `
        *,
        component:components(id, name, size_label, base_drawing_no, drawing_rev, execution_drawing_no, execution_formula_note, connection_drilling_opts, stage_taper_spec, stage_drill_holes, stage_drill_dist_mm, default_quality_class, requires_wr, wr_size_spec, wr_in_code, requires_throttle, throttle_spec, throttle_in_code, hg_no_of_holes, hg_bore_dia, pdi_format_code, inpir_format_code, hydro_test_plan, hydro_hold_minutes),
        variant:component_variants(id, material_grade, quality_class, in_code, raw_code, flange_standard, job_work_rate_inr)
      `
      )
      .eq("purchase_order_id", poId)
      .order("line_item_no", { ascending: true }),
    listInstruments(),
    listInspectionReports(),
    listHydroCertificates(),
    listLptCertificates(),
    listDispatchDocuments(),
  ]);
  const allChallans = dispatchDocs.challans;
  const allInvoices = dispatchDocs.invoices;

  const lineIds = (lineItems ?? []).map((l) => (l as { id: string }).id);
  const [{ data: allBalances }, { data: inwardBatches }, { data: pieces }] =
    lineIds.length > 0
      ? await Promise.all([
          supabase.from("v_po_dual_balance").select("*").in("po_line_item_id", lineIds),
          supabase
            .from("inward_batches")
            .select(
              "id, po_line_item_id, inward_challan_no, inward_challan_date, received_date, received_qty, ksb_batch_ref, jsons_dc_no, jsons_dc_date, goods_value_inr, nature_of_processing, expected_duration_days, register_meta"
            )
            .in("po_line_item_id", lineIds)
            .order("received_date", { ascending: true })
            .order("created_at", { ascending: true }),
          supabase
            .from("casting_pieces")
            .select(
              `
              id, inward_batch_id, po_line_item_id, jai_serial_no, heat_no, po_piece_ref, jsons_po_seq_ref,
              current_status, repair_cycle_count, incoming_crack_note, created_at,
              po_line:po_line_items(
                id, unit_rate_inr, production_order_no, raw_material_code, product_code, jsons_po_seq_no, draw_ref_no,
                purchase_order:purchase_orders(id, flow_type, ksb_po_no, ksb_po_date, customer_id, end_oem_id),
                component:components(id, name, size_label, base_drawing_no, drawing_rev, pdi_format_code, inpir_format_code, hydro_test_plan, hydro_hold_minutes),
                variant:component_variants(id, material_grade, in_code, raw_code, flange_standard)
              )
            `
            )
            .in("po_line_item_id", lineIds)
            .order("jai_serial_no", { ascending: true }),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }];

  const pieceIds = new Set((pieces ?? []).map((p) => (p as { id: string }).id));
  const lineIdSet = new Set(lineIds);
  const ksbPoNo = (po as { ksb_po_no: string }).ksb_po_no;

  const balancesByLine = new Map(
    ((allBalances ?? []) as PoBalanceRow[])
      .filter((b) => lineIdSet.has(b.po_line_item_id))
      .map((b) => [b.po_line_item_id, b])
  );

  const foundryPoRef = ((po as { foundry_po_ref?: string | null }).foundry_po_ref ?? "").trim();
  const lineJsonsSeqs = new Set(
    (lineItems ?? [])
      .map((l) => (l as { jsons_po_seq_no?: string | null }).jsons_po_seq_no)
      .filter((s): s is string => Boolean(s))
  );
  const matchesPoPrefix = (val: string | null | undefined) => {
    if (!val) return false;
    const v = val.trim();
    return v === ksbPoNo || v.startsWith(`${ksbPoNo}/`);
  };

  const poReports = allReports.filter(
    (r) =>
      (r.po_line_item_id ? lineIdSet.has(r.po_line_item_id) : false) ||
      (r.observations ?? []).some((o) => pieceIds.has(o.casting_piece_id))
  );
  const poHydro = allHydro.filter(
    (h) =>
      matchesPoPrefix(h.po_no) ||
      (h.pieces ?? []).some((hp) => hp.piece && pieceIds.has(hp.piece.id))
  );
  const poLpt = allLpt.filter(
    (l) =>
      matchesPoPrefix(l.ksb_po_no) ||
      (foundryPoRef ? l.po_sequence_no === foundryPoRef : false) ||
      (l.po_sequence_no ? lineJsonsSeqs.has(l.po_sequence_no) : false)
  );
  const poChallans = allChallans.filter(
    (c) =>
      matchesPoPrefix(c.po_no) ||
      (c.pieces ?? []).some((cp) => cp.piece && pieceIds.has(cp.piece.id))
  );
  const poChallanIds = new Set(poChallans.map((c) => c.id));
  const poInvoices = allInvoices.filter(
    (inv) =>
      matchesPoPrefix(inv.po_no) ||
      matchesPoPrefix(inv.ksb_po_no) ||
      poChallanIds.has(inv.challan_id)
  );

  const existingDocNos = {
    inpir: allReports.filter((r) => r.report_kind === "INPIR").map((r) => r.report_no),
    pdi: allReports.filter((r) => r.report_kind === "PDI").map((r) => r.report_no),
    pdiChallan: allReports.map((r) => r.challan_no).filter((x): x is string => Boolean(x)),
    hydro: allHydro.map((h) => h.certificate_no),
    hydroChallan: allHydro.map((h) => h.challan_no).filter((x): x is string => Boolean(x)),
    lpt: allLpt.map((l) => l.certificate_no),
    challan: allChallans.map((c) => c.challan_no),
    invoice: allInvoices.map((i) => i.invoice_no),
  };

  return {
    po: po as unknown as {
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
    },
    lineItems: (lineItems ?? []) as unknown as (PoLineDetailRow & {
      component?: {
        id: string;
        name: string;
        size_label: string;
        base_drawing_no: string;
        drawing_rev: string | null;
        pdi_format_code: string | null;
        inpir_format_code: string | null;
        hydro_test_plan: string | null;
        hydro_hold_minutes: number;
      } | null;
      variant?: {
        id: string;
        material_grade: string;
        in_code: string | null;
        raw_code: string | null;
        flange_standard: string | null;
        job_work_rate_inr: number;
      } | null;
    })[],
    balancesByLine,
    inwardBatches: (inwardBatches ?? []) as unknown as InwardBatchDetailRow[],
    pieces: (pieces ?? []) as unknown as CastingPieceRow[],
    instruments: (instruments ?? []) as InstrumentRow[],
    reports: poReports,
    hydroCerts: poHydro,
    lptCerts: poLpt,
    challans: poChallans,
    invoices: poInvoices,
    existingDocNos,
  };
}
