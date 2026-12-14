export type AppRole =
  | "ADMIN"
  | "SUPERVISOR"
  | "QA_NDT_ENGINEER"
  | "STORE_DISPATCH"
  | "OPERATOR"
  | "ACCOUNTS";

export type PartyType =
  | "DIRECT_CUSTOMER"
  | "CUSTOMER_PLANT"
  | "FOUNDRY_INTERMEDIARY";

export type ProcurementFlowType = "DIRECT" | "FOUNDRY_MEDIATED";

export type StageExecutionType =
  | "NONE"
  | "DRILL_EXE"
  | "TAPER_EXE"
  | "BLEED_OFF"
  | "COMPLETE_TAPER"
  | "TURN_AND_DRILL"
  | "REMACHINING";

export type ParamFeatureGroup =
  | "TURNING_BORE_OD"
  | "DRILLING_PCD"
  | "TAPPING_THREAD"
  | "FLANGE_FACE"
  | "GROOVE_STEP"
  | "EXECUTION_STAGE"
  | "VISUAL_NDT";

export interface CustomerContact {
  id: string;
  customer_id: string;
  contact_name: string;
  department: string;
  designation: string | null;
  phone: string | null;
  email: string | null;
  is_primary: boolean;
}

export interface Customer {
  id: string;
  code: string;
  company_name: string;
  short_name: string;
  division_name: string | null;
  party_type: PartyType;
  flow_type: ProcurementFlowType;
  parent_company_id: string | null;
  default_oem_id: string | null;
  gstin: string | null;
  pan: string | null;
  vendor_code: string | null;
  address_line1: string;
  address_line2: string | null;
  city: string;
  state: string;
  pincode: string | null;
  primary_contact: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  payment_terms: string | null;
  color_tag: string;
  notes: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  contacts?: CustomerContact[];
}

export interface ComponentCategory {
  id: number;
  code: string;
  name: string;
  default_pdi_format: string;
  is_pressure_part: boolean;
  supports_wr: boolean;
  supports_throttle: boolean;
  supports_conn_drilling: boolean;
  supports_stage_exe: boolean;
  sort_order: number;
}

export interface ComponentVariant {
  id: string;
  component_id: string;
  variant_label: string | null;
  material_grade: string;
  quality_class: string | null;
  in_code: string | null;
  raw_code: string | null;
  pattern_code: string | null;
  flange_standard: string | null;
  hydro_pressure_kgcm2: number | null;
  job_work_rate_inr: number;
  is_active: boolean;
}

export interface ComponentInspectionParam {
  id: string;
  component_id: string;
  seq_no: number;
  param_name: string;
  feature_group: ParamFeatureGroup;
  nominal_value: number | null;
  tol_plus: number | null;
  tol_minus: number | null;
  fit_class: string | null;
  spec_text: string | null;
  instrument_code: string;
  applies_to_first_piece: boolean;
  applies_to_pdi: boolean;
}

export interface ComponentRecord {
  id: string;
  catalog_code: string;
  category_id: number;
  category?: ComponentCategory;
  pump_series: string;
  name: string;
  size_label: string;
  is_multi_size: boolean;
  applicable_sizes: string[];
  base_drawing_no: string;
  drawing_rev: string | null;
  execution_drawing_no: string | null;
  execution_formula_note: string | null;
  pdi_format_code: string;
  inpir_format_code: string | null;
  primary_customer_id: string | null;
  default_quality_class: string | null;
  requires_hydro: boolean;
  requires_lpt: boolean;
  hydro_test_plan: string | null;
  hydro_hold_minutes: number;
  lpt_procedure: string | null;
  requires_wr: boolean;
  wr_size_spec: string | null;
  wr_in_code?: string | null;
  requires_throttle: boolean;
  throttle_spec: string | null;
  throttle_in_code?: string | null;
  hg_no_of_holes?: number | null;
  hg_bore_dia?: string | null;
  connection_drilling_opts: string[];
  stage_execution_type: StageExecutionType;
  stage_taper_spec: string | null;
  stage_drill_holes: number | null;
  stage_drill_dist_mm: number | null;
  source_pdi_folder: string | null;
  source_pdi_file: string | null;
  notes: string | null;
  is_active: boolean;
  variants?: ComponentVariant[];
  inspection_params?: ComponentInspectionParam[];
}

export interface ActionResult<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

export interface ViewerContext {
  configured: boolean;
  authenticated: boolean;
  userId: string | null;
  email: string | null;
  fullName: string;
  role: AppRole;
}
