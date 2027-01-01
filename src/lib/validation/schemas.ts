import { z } from "zod";

export const partyTypeEnum = z.enum([
  "DIRECT_CUSTOMER",
  "CUSTOMER_PLANT",
  "FOUNDRY_INTERMEDIARY",
]);

export const flowTypeEnum = z.enum(["DIRECT", "FOUNDRY_MEDIATED"]);

export const customerContactSchema = z.object({
  id: z.string().uuid().optional(),
  contact_name: z.string().trim().min(2, "Contact name required").max(100),
  department: z.string().trim().min(2).max(40).default("PURCHASE"),
  designation: z.string().trim().max(80).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  email: z.string().trim().email("Invalid email").or(z.literal("")).optional().nullable(),
  is_primary: z.boolean().default(false),
});

export const customerInputSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Code is required")
    .max(32)
    .regex(/^[A-Z0-9_-]+$/i, "Use letters, numbers, underscores or hyphens")
    .transform((v) => v.toUpperCase()),
  company_name: z.string().trim().min(2, "Company name is required").max(180),
  short_name: z.string().trim().min(2, "Short name is required").max(64),
  division_name: z.string().trim().max(120).optional().nullable(),
  party_type: partyTypeEnum,
  flow_type: flowTypeEnum,
  parent_company_id: z.string().uuid().optional().nullable().or(z.literal("")),
  default_oem_id: z.string().uuid().optional().nullable().or(z.literal("")),
  gstin: z
    .string()
    .trim()
    .max(20)
    .optional()
    .nullable(),
  pan: z.string().trim().max(16).optional().nullable(),
  vendor_code: z.string().trim().max(40).optional().nullable(),
  address_line1: z.string().trim().min(3, "Address is required").max(300),
  address_line2: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().min(2, "City is required").max(64),
  state: z.string().trim().min(2).max(64).default("Maharashtra"),
  pincode: z.string().trim().max(12).optional().nullable(),
  primary_contact: z.string().trim().max(100).optional().nullable(),
  contact_phone: z.string().trim().max(40).optional().nullable(),
  contact_email: z.string().trim().email("Invalid email").or(z.literal("")).optional().nullable(),
  payment_terms: z.string().trim().max(80).optional().nullable(),
  color_tag: z.enum(["blue", "indigo", "cyan", "amber", "orange", "emerald", "slate"]).default("blue"),
  notes: z.string().trim().max(1000).optional().nullable(),
  is_active: z.boolean().default(true),
  contacts: z.array(customerContactSchema).optional(),
});

export type CustomerInput = z.infer<typeof customerInputSchema>;

export const stageExecutionEnum = z.enum([
  "NONE",
  "DRILL_EXE",
  "TAPER_EXE",
  "BLEED_OFF",
  "COMPLETE_TAPER",
  "TURN_AND_DRILL",
  "REMACHINING",
]);

export const paramFeatureGroupEnum = z.enum([
  "TURNING_BORE_OD",
  "DRILLING_PCD",
  "TAPPING_THREAD",
  "FLANGE_FACE",
  "GROOVE_STEP",
  "EXECUTION_STAGE",
  "VISUAL_NDT",
]);

export const componentVariantInputSchema = z.object({
  id: z.string().uuid().optional(),
  variant_label: z.string().trim().max(120).optional().nullable(),
  material_grade: z.string().trim().min(1, "Material grade required").max(48),
  quality_class: z.string().trim().max(16).optional().nullable(),
  in_code: z.string().trim().max(48).optional().nullable(),
  raw_code: z.string().trim().max(48).optional().nullable(),
  pattern_code: z.string().trim().max(48).optional().nullable(),
  flange_standard: z.string().trim().max(80).optional().nullable(),
  hydro_pressure_kgcm2: z.coerce.number().min(0).max(1000).optional().nullable(),
  job_work_rate_inr: z.coerce.number().min(0).max(9999999).default(0),
  is_active: z.boolean().default(true),
});

export const componentParamInputSchema = z.object({
  id: z.string().uuid().optional(),
  seq_no: z.coerce.number().int().min(1).default(1),
  param_name: z.string().trim().min(1, "Parameter specification required").max(200),
  feature_group: paramFeatureGroupEnum.default("TURNING_BORE_OD"),
  nominal_value: z.preprocess(
    (v) =>
      v === "" || v === null || v === undefined
        ? null
        : typeof v === "string" && Number.isNaN(Number(v))
          ? null
          : v,
    z.coerce.number().optional().nullable()
  ),
  tol_plus: z.coerce.number().optional().nullable(),
  tol_minus: z.coerce.number().optional().nullable(),
  fit_class: z.string().trim().max(24).optional().nullable(),
  spec_text: z.string().trim().max(100).optional().nullable(),
  instrument_code: z.string().trim().min(1).max(24).default("VC"),
  applies_to_first_piece: z.boolean().default(true),
  applies_to_pdi: z.boolean().default(true),
});

export const componentInputSchema = z.object({
  catalog_code: z
    .string()
    .trim()
    .min(2, "Catalog code required")
    .max(48)
    .transform((v) => v.toUpperCase()),
  category_id: z.coerce.number().int().positive("Select a category"),
  pump_series: z.string().trim().min(1, "Pump series required").max(40).transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, "Component name required").max(180),
  size_label: z.string().trim().min(1, "Size label required").max(80),
  is_multi_size: z.boolean().default(false),
  applicable_sizes: z.array(z.string().trim().min(1)).default([]),
  base_drawing_no: z.string().trim().min(1, "Base drawing number required").max(100),
  drawing_rev: z.string().trim().max(32).optional().nullable(),
  execution_drawing_no: z.string().trim().max(140).optional().nullable(),
  execution_formula_note: z.string().trim().max(500).optional().nullable(),
  pdi_format_code: z.string().trim().min(3, "PDI Format Code required").max(32),
  inpir_format_code: z.string().trim().max(32).optional().nullable(),
  primary_customer_id: z.string().uuid().optional().nullable().or(z.literal("")),
  default_quality_class: z.string().trim().max(16).optional().nullable(),
  requires_hydro: z.boolean().default(false),
  requires_lpt: z.boolean().default(false),
  hydro_test_plan: z.string().trim().max(80).optional().nullable(),
  hydro_hold_minutes: z.coerce.number().int().min(0).max(240).default(30),
  lpt_procedure: z.string().trim().max(40).optional().nullable(),
  requires_wr: z.boolean().default(false),
  wr_size_spec: z.string().trim().max(48).optional().nullable(),
  wr_in_code: z.string().trim().max(48).optional().nullable(),
  requires_throttle: z.boolean().default(false),
  throttle_spec: z.string().trim().max(48).optional().nullable(),
  throttle_in_code: z.string().trim().max(48).optional().nullable(),
  hg_no_of_holes: z.coerce.number().int().min(0).max(50).optional().nullable(),
  hg_bore_dia: z.string().trim().max(48).optional().nullable(),
  connection_drilling_opts: z.array(z.string().trim()).default([]),
  stage_execution_type: stageExecutionEnum.default("NONE"),
  stage_taper_spec: z.string().trim().max(32).optional().nullable(),
  stage_drill_holes: z.coerce.number().int().min(0).max(20).optional().nullable(),
  stage_drill_dist_mm: z.coerce.number().min(0).max(500).optional().nullable(),
  source_pdi_folder: z.string().trim().max(120).optional().nullable(),
  source_pdi_file: z.string().trim().max(180).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  is_active: z.boolean().default(true),
  variants: z.array(componentVariantInputSchema).min(1, "Add at least one material/spec variant"),
  inspection_params: z.array(componentParamInputSchema).default([]),
});

export type ComponentInput = z.infer<typeof componentInputSchema>;

// Batch / Multiple Components Creation Schema
export const bulkComponentsSchema = z.object({
  items: z.array(componentInputSchema).min(1, "Add at least one component").max(50),
});

export const inwardPieceItemSchema = z.object({
  jai_serial_no: z.string().trim().min(1, "Job Sr. No. required").max(32),
  heat_no: z.string().trim().min(1, "Heat Code required").max(48),
  po_piece_ref: z.string().trim().max(48).optional().nullable(),
  jsons_po_seq_ref: z.string().trim().max(60).optional().nullable(),
  incoming_crack: z.boolean().default(false),
  incoming_crack_note: z.string().trim().max(240).optional().nullable(),
});

export const inwardPieceEditItemSchema = inwardPieceItemSchema.extend({
  id: z.string().uuid().optional().nullable(),
});

export const inwardBatchInlineSchema = z.object({
  received_date: z.string().min(4, "Received Date required"),
  ksb_batch_ref: z.string().trim().max(48).optional().nullable(),
  jsons_dc_no: z.string().trim().max(60).optional().nullable(),
  jsons_dc_date: z.string().optional().nullable(),
  goods_value_inr: z.coerce.number().min(0).optional().nullable(),
  nature_of_processing: z.string().trim().max(180).optional().nullable(),
  expected_duration_days: z.coerce.number().int().min(1).optional().nullable(),
  register_meta: z.record(z.string(), z.string().optional().nullable()).optional(),
  pieces: z.array(inwardPieceItemSchema).min(1, "Add at least one serialized piece"),
});

export const inwardBatchUpdateItemSchema = z.object({
  batch_id: z.string().uuid().optional().nullable(),
  received_date: z.string().min(4, "Received Date required"),
  ksb_batch_ref: z.string().trim().max(48).optional().nullable(),
  jsons_dc_no: z.string().trim().max(60).optional().nullable(),
  jsons_dc_date: z.string().optional().nullable(),
  goods_value_inr: z.coerce.number().min(0).optional().nullable(),
  nature_of_processing: z.string().trim().max(180).optional().nullable(),
  expected_duration_days: z.coerce.number().int().min(1).optional().nullable(),
  register_meta: z.record(z.string(), z.string().optional().nullable()).optional(),
  pieces: z.array(inwardPieceEditItemSchema).min(1, "Add at least one serialized piece"),
});

export const inwardBatchUpdateSchema = inwardBatchUpdateItemSchema.extend({
  po_line_item_id: z.string().uuid("Select PO Line Item"),
});

export const poLineItemInputSchema = z.object({
  line_item_no: z.string().trim().min(1).max(16).default("00010"),
  component_id: z.string().uuid("Select component"),
  variant_id: z.string().uuid().optional().nullable().or(z.literal("")),
  ksb_ordered_qty: z.coerce.number().int().min(1, "Quantity must be >= 1"),
  unit_rate_inr: z.coerce.number().min(0).default(0),
  ksb_required_month: z.string().optional().nullable(),
  delivery_date: z.string().optional().nullable(),
  production_order_no: z.string().trim().max(48).optional().nullable(),
  raw_material_code: z.string().trim().max(48).optional().nullable(),
  inspection_info: z.string().trim().max(80).optional().nullable(),
  flange_drg_no: z.string().trim().max(48).optional().nullable(),
  hydro_plan_ref: z.string().trim().max(80).optional().nullable(),
  material_wt_kg: z.coerce.number().min(0).optional().nullable(),
  product_code: z.string().trim().max(60).optional().nullable(),
  jsons_po_seq_no: z.string().trim().max(60).optional().nullable(),
  draw_ref_no: z.string().trim().max(60).optional().nullable(),
  ksb_despatch_month: z.string().trim().max(40).optional().nullable(),
  flange_confirmed: z.boolean().default(true),
  flange_standard_override: z.string().trim().max(80).optional().nullable(),
  remarks: z.string().trim().max(500).optional().nullable(),
  inward_batch: inwardBatchInlineSchema.optional().nullable(),
});

export const purchaseOrderHeaderSchema = z.object({
  flow_type: flowTypeEnum,
  customer_id: z.string().uuid("Select billing customer / foundry"),
  end_oem_id: z.string().uuid("Select end OEM plant"),
  ksb_po_no: z.string().trim().min(3, "PO Number required").max(48),
  ksb_po_date: z.string().optional().nullable(),
  foundry_po_ref: z.string().trim().max(80).optional().nullable(),
  payment_terms: z.string().trim().max(80).optional().nullable(),
  delivery_terms: z.string().trim().max(80).optional().nullable(),
  buyer_contact_name: z.string().trim().max(80).optional().nullable(),
  priority: z.enum(["NORMAL", "P1", "P2", "P3", "URGENT"]).default("NORMAL"),
  financial_year: z.string().trim().min(4).max(9).default("2026-27"),
  remarks: z.string().trim().max(500).optional().nullable(),
});

export const purchaseOrderMultiCreateSchema = purchaseOrderHeaderSchema.extend({
  lines: z.array(poLineItemInputSchema).min(1, "Add at least one component line item"),
});

export const poLineItemAddSchema = poLineItemInputSchema.extend({
  purchase_order_id: z.string().uuid("Purchase Order ID required"),
});

export const purchaseOrderCreateSchema = purchaseOrderHeaderSchema.merge(poLineItemInputSchema);

export const purchaseOrderUpdateSchema = purchaseOrderCreateSchema.extend({
  purchase_order_id: z.string().uuid("Purchase Order ID required"),
  po_line_item_id: z.string().uuid("PO Line Item ID required"),
  inward_batches: z.array(inwardBatchUpdateItemSchema).optional(),
});

export const inwardBatchCreateSchema = z.object({
  po_line_item_id: z.string().uuid("Select PO Line Item"),
  inward_challan_no: z.string().trim().max(80).optional().nullable(),
  inward_challan_date: z.string().optional().nullable(),
  received_date: z.string().min(4, "Received Date required"),
  ksb_batch_ref: z.string().trim().max(48).optional().nullable(),
  jsons_dc_no: z.string().trim().max(60).optional().nullable(),
  jsons_dc_date: z.string().optional().nullable(),
  goods_value_inr: z.coerce.number().min(0).optional().nullable(),
  nature_of_processing: z.string().trim().max(180).optional().nullable(),
  expected_duration_days: z.coerce.number().int().min(1).optional().nullable(),
  register_meta: z.record(z.string(), z.string().optional().nullable()).optional(),
  pieces: z.array(inwardPieceItemSchema).min(1, "Add at least one serialized piece"),
});

export const inspectionObservationInputSchema = z.object({
  casting_piece_id: z.string().uuid(),
  param_id: z.string().uuid(),
  observed_text: z.string().trim().max(80).optional().nullable(),
  observed_numeric: z.coerce.number().optional().nullable(),
  is_pass: z.boolean().default(true),
  machine_no: z.string().trim().max(32).optional().nullable(),
  operator_name: z.string().trim().max(80).optional().nullable(),
});

export const inspectionReportCreateSchema = z.object({
  report_no: z.string().trim().min(2, "Report No required").max(48),
  report_kind: z.enum(["INPIR", "PDI"]),
  format_code: z.string().trim().min(2).max(32),
  po_line_item_id: z.string().uuid().optional().nullable(),
  component_id: z.string().uuid("Select component"),
  customer_id: z.string().uuid("Select customer"),
  inspection_date: z.string().min(4),
  operation_start_date: z.string().optional().nullable(),
  challan_no: z.string().trim().max(32).optional().nullable(),
  total_qty: z.coerce.number().int().min(1).optional().nullable(),
  hydro_note: z.string().trim().max(120).optional().nullable(),
  crack_remarks: z.string().trim().max(500).optional().nullable(),
  overall_result: z.enum(["PASS", "FAIL", "HOLD"]).default("PASS"),
  observations: z.array(inspectionObservationInputSchema).min(1),
});

export const hydroCertificateCreateSchema = z.object({
  certificate_no: z.string().trim().min(3, "Certificate No required").max(48),
  client_customer_id: z.string().uuid("Select client"),
  test_date: z.string().min(4),
  witness_date: z.string().optional().nullable(),
  test_plan_ref: z.string().trim().min(2).max(80).default("QN 10439 & IT 02176 C REV. 4"),
  test_pressure_kgcm2: z.coerce.number().positive("Test pressure must be > 0"),
  holding_minutes: z.coerce.number().int().min(1).default(30),
  pressure_gauge_id: z.string().uuid("Select calibrated pressure gauge"),
  gauge_cal_date_snap: z.string().optional().nullable(),
  gauge_due_date_snap: z.string().optional().nullable(),
  challan_no: z.string().trim().max(32).optional().nullable(),
  po_no: z.string().trim().max(48).optional().nullable(),
  po_qty: z.coerce.number().int().min(1).optional().nullable(),
  temperature: z.string().trim().max(32).default("Ambient"),
  test_medium: z.string().trim().max(32).default("Water"),
  remarks: z.string().trim().max(240).default("NO LEAKAGE & PRESSURE DROP OBSERVED IN TEST DURATION"),
  ok_qty: z.coerce.number().int().min(0).optional().nullable(),
  leakage_qty: z.coerce.number().int().min(0).optional().nullable(),
  piece_ids: z.array(z.string().uuid()).min(1, "Select at least one casting piece"),
  piece_heat_codes: z.record(z.string().uuid(), z.string().trim().min(1).max(32)).optional(),
});

export const deliveryChallanCreateSchema = z.object({
  challan_no: z.string().trim().min(2, "Challan No required").max(32),
  challan_kind: z.enum(["JOB_WORK_REGULAR", "NON_BILLABLE_RETURN"]),
  challan_date: z.string().min(4),
  consignee_id: z.string().uuid("Select consignee"),
  po_no: z.string().trim().max(48).optional().nullable(),
  po_date: z.string().optional().nullable(),
  jsons_po_no: z.string().trim().max(120).optional().nullable(),
  product_code: z.string().trim().max(60).optional().nullable(),
  draw_ref_no: z.string().trim().max(60).optional().nullable(),
  vehicle_no: z.string().trim().max(32).optional().nullable(),
  ok_qty: z.coerce.number().int().min(0).default(0),
  crack_qty: z.coerce.number().int().min(0).default(0),
  raw_code_ref: z.string().trim().max(48).optional().nullable(),
  remarks: z.string().trim().max(500).optional().nullable(),
  piece_ids: z.array(z.string().uuid()).min(1, "Select at least one casting piece"),
});

export const taxInvoiceCreateSchema = z.object({
  invoice_no: z.string().trim().min(2, "Invoice No required").max(32),
  invoice_date: z.string().min(4),
  challan_id: z.string().uuid("Select Delivery Challan"),
  customer_id: z.string().uuid("Select Sold-To Customer"),
  po_no: z.string().trim().max(48).optional().nullable(),
  po_date: z.string().optional().nullable(),
  ksb_po_no: z.string().trim().max(120).optional().nullable(),
  product_code: z.string().trim().max(60).optional().nullable(),
  draw_ref_no: z.string().trim().max(60).optional().nullable(),
  hsn_code: z.string().trim().max(16).optional().nullable(),
  material_description: z.string().trim().min(2),
  quantity: z.coerce.number().int().min(1),
  rate_inr: z.coerce.number().min(0),
  sgst_rate: z.coerce.number().min(0).max(28).default(9),
  cgst_rate: z.coerce.number().min(0).max(28).default(9),
  igst_rate: z.coerce.number().min(0).max(28).default(0),
});

export const lptPieceRowSchema = z.object({
  part_name: z.string().trim().min(1),
  material_grade: z.string().trim().min(1),
  qty: z.string().trim().default("1 NO"),
  heat_no: z.string().trim().min(1),
  exam_date: z.string().trim().min(1),
  result: z.string().trim().default("OK"),
});

export const lptCertificateCreateSchema = z.object({
  certificate_no: z.string().trim().min(3, "Certificate No required").max(60),
  client_customer_id: z.string().uuid("Select client"),
  po_sequence_no: z.string().trim().max(120).optional().nullable(),
  ksb_po_no: z.string().trim().max(120).optional().nullable(),
  our_challan_no: z.string().trim().max(60).optional().nullable(),
  total_qty: z.coerce.number().int().min(1).default(1),
  test_date: z.string().min(4),
  procedure_ref: z.string().trim().max(80).default("QN 1110005"),
  cleaner_make: z.string().trim().max(80).default("P-Met Flawcheck"),
  cleaner_batch: z.string().trim().max(60).default("OX-05-53643"),
  cleaner_mfg: z.string().trim().max(40).default("JAN 2026"),
  cleaner_expiry: z.string().trim().max(40).default("JAN 2028"),
  penetrant_make: z.string().trim().max(80).default("P-Met Flawcheck"),
  penetrant_batch: z.string().trim().max(60).default("OX-17-42906"),
  penetrant_mfg: z.string().trim().max(40).default("DEC 2026"),
  penetrant_expiry: z.string().trim().max(40).default("DEC 2027"),
  developer_make: z.string().trim().max(80).default("P-Met Flawcheck"),
  developer_batch: z.string().trim().max(60).default("OX-05-49037"),
  developer_mfg: z.string().trim().max(40).default("JAN 2026"),
  developer_expiry: z.string().trim().max(40).default("JAN 2028"),
  penetration_time: z.string().trim().max(60).default("10 - 15 Minutes"),
  bleed_out_time: z.string().trim().max(60).default("10 Minutes (Minimum)"),
  temperature: z.string().trim().max(60).default("Ambient 30°C"),
  acceptance_standard: z.string().trim().max(40).default("SS"),
  component_status: z.string().trim().max(80).default("Finish Machined"),
  examination_area: z.string().trim().max(80).default("Machined Surface"),
  ndt_level2_cert_ref: z.string().trim().max(80).default("SVTECPL/NDT/01115"),
  pieces_json: z.array(lptPieceRowSchema).min(1, "Add at least one piece row"),
});

export const masterLookupInputSchema = z.object({
  category: z
    .string()
    .trim()
    .min(2, "Category required")
    .max(40)
    .transform((v) => v.toUpperCase().replace(/\s+/g, "_")),
  code: z.string().trim().min(1, "Code / Value required").max(64),
  label: z.string().trim().min(1, "Display Label required").max(180),
  details: z.string().trim().max(500).optional().nullable(),
  sort_order: z.coerce.number().int().min(0).max(9999).default(100),
  is_active: z.boolean().default(true),
});
