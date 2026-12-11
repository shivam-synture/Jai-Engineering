-- ============================================================================
-- Jai Engineering & Repairing Works — ERP Supabase Database Schema (v1.1)
-- Hardened per Supabase Postgres Best Practices & Security Checklist
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE SCHEMA IF NOT EXISTS internal;

CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "pg_trgm" WITH SCHEMA extensions;

-- Restrict default schema privileges
REVOKE ALL ON SCHEMA internal FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA internal TO authenticated, service_role;

-- ============================================================================
-- 1. ENUMERATIONS
-- ============================================================================
DO $$ BEGIN
    CREATE TYPE public.app_role AS ENUM (
        'ADMIN',
        'SUPERVISOR',
        'QA_NDT_ENGINEER',
        'STORE_DISPATCH',
        'OPERATOR',
        'ACCOUNTS'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.party_type AS ENUM (
        'DIRECT_CUSTOMER',
        'CUSTOMER_PLANT',
        'FOUNDRY_INTERMEDIARY'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.procurement_flow_type AS ENUM (
        'DIRECT',
        'FOUNDRY_MEDIATED'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.stage_execution_type AS ENUM (
        'NONE',
        'DRILL_EXE',
        'TAPER_EXE',
        'BLEED_OFF',
        'COMPLETE_TAPER',
        'TURN_AND_DRILL',
        'REMACHINING'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.param_feature_group AS ENUM (
        'TURNING_BORE_OD',
        'DRILLING_PCD',
        'TAPPING_THREAD',
        'FLANGE_FACE',
        'GROOVE_STEP',
        'EXECUTION_STAGE',
        'VISUAL_NDT'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.piece_status AS ENUM (
        'RECEIVED',
        'FLANGE_HOLD',
        'KIT_PENDING',
        'READY_FOR_MACHINING',
        'FIRST_PIECE_PENDING',
        'IN_MACHINING',
        'MACHINING_COMPLETE',
        'REWORK_HOLD',
        'WAITING_FOR_WELD',
        'WELD_COMPLETE_REWORK',
        'LPT_PASSED',
        'HYDRO_PASSED',
        'PDI_PASSED',
        'DISPATCHED',
        'RETURNED_NB',
        'SCRAPPED'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.instrument_status AS ENUM (
        'ACTIVE',
        'DUE_SOON',
        'EXPIRED',
        'REJECT',
        'UNDER_REPAIR'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.challan_kind AS ENUM (
        'JOB_WORK_REGULAR',
        'NON_BILLABLE_RETURN',
        'SAME_CHALLAN_RETURN'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- 2. AUTH USER PROFILES & PRIVATE SECURITY HELPERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.user_profiles (
    id              UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name       VARCHAR(120) NOT NULL,
    employee_code   VARCHAR(32) UNIQUE,
    role            public.app_role NOT NULL DEFAULT 'OPERATOR',
    phone           VARCHAR(24),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION internal.current_app_role()
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT role
    FROM public.user_profiles
    WHERE id = (SELECT auth.uid()) AND is_active = TRUE
    LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION internal.is_active_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.user_profiles
        WHERE id = (SELECT auth.uid()) AND is_active = TRUE
    );
$$;

REVOKE ALL ON FUNCTION internal.current_app_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION internal.is_active_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION internal.current_app_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION internal.is_active_staff() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- ============================================================================
-- 3. MODULE 1: CUSTOMER COMPANIES, PLANTS & FOUNDRIES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.customers (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code                VARCHAR(32) UNIQUE NOT NULL,
    company_name        VARCHAR(180) NOT NULL,
    short_name          VARCHAR(64) NOT NULL,
    division_name       VARCHAR(120),
    party_type          public.party_type NOT NULL DEFAULT 'DIRECT_CUSTOMER',
    flow_type           public.procurement_flow_type NOT NULL DEFAULT 'DIRECT',
    parent_company_id   UUID REFERENCES public.customers(id) ON DELETE SET NULL,
    default_oem_id      UUID REFERENCES public.customers(id) ON DELETE SET NULL,
    gstin               VARCHAR(20),
    pan                 VARCHAR(16),
    vendor_code         VARCHAR(40),
    address_line1       TEXT NOT NULL,
    address_line2       TEXT,
    city                VARCHAR(64) NOT NULL,
    state               VARCHAR(64) NOT NULL DEFAULT 'Maharashtra',
    pincode             VARCHAR(12),
    primary_contact     VARCHAR(100),
    contact_phone       VARCHAR(40),
    contact_email       VARCHAR(120),
    payment_terms       VARCHAR(80) DEFAULT '30 Days',
    color_tag           VARCHAR(20) NOT NULL DEFAULT 'blue',
    notes               TEXT,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customers_code ON public.customers(code);
CREATE INDEX IF NOT EXISTS idx_customers_flow_active ON public.customers(flow_type, is_active);
CREATE INDEX IF NOT EXISTS idx_customers_parent_id ON public.customers(parent_company_id);
CREATE INDEX IF NOT EXISTS idx_customers_default_oem_id ON public.customers(default_oem_id);
CREATE INDEX IF NOT EXISTS idx_customers_name_trgm ON public.customers USING gin (company_name extensions.gin_trgm_ops);

CREATE TABLE IF NOT EXISTS public.customer_contacts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id     UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
    contact_name    VARCHAR(100) NOT NULL,
    department      VARCHAR(40) NOT NULL DEFAULT 'PURCHASE',
    designation     VARCHAR(80),
    phone           VARCHAR(40),
    email           VARCHAR(120),
    is_primary      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_contacts_cust ON public.customer_contacts(customer_id);

-- ============================================================================
-- 4. MODULE 2: PRODUCT / COMPONENT CATALOG (PDI 2026-2027)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.component_categories (
    id                      SERIAL PRIMARY KEY,
    code                    VARCHAR(32) UNIQUE NOT NULL,
    name                    VARCHAR(80) UNIQUE NOT NULL,
    default_pdi_format      VARCHAR(24) NOT NULL,
    is_pressure_part        BOOLEAN NOT NULL DEFAULT FALSE,
    supports_wr             BOOLEAN NOT NULL DEFAULT FALSE,
    supports_throttle       BOOLEAN NOT NULL DEFAULT FALSE,
    supports_conn_drilling  BOOLEAN NOT NULL DEFAULT FALSE,
    supports_stage_exe      BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order              INT NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS public.components (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    catalog_code            VARCHAR(48) UNIQUE NOT NULL,
    category_id             INT NOT NULL REFERENCES public.component_categories(id),
    pump_series             VARCHAR(40) NOT NULL,
    name                    VARCHAR(180) NOT NULL,
    size_label              VARCHAR(80) NOT NULL,
    is_multi_size           BOOLEAN NOT NULL DEFAULT FALSE,
    applicable_sizes        TEXT[] NOT NULL DEFAULT '{}',
    base_drawing_no         VARCHAR(100) NOT NULL,
    drawing_rev             VARCHAR(32),
    execution_drawing_no    VARCHAR(140),
    execution_formula_note  TEXT,
    pdi_format_code         VARCHAR(32) NOT NULL,
    inpir_format_code       VARCHAR(32),
    primary_customer_id     UUID REFERENCES public.customers(id) ON DELETE SET NULL,
    default_quality_class   VARCHAR(16),
    requires_hydro          BOOLEAN NOT NULL DEFAULT FALSE,
    requires_lpt            BOOLEAN NOT NULL DEFAULT FALSE,
    hydro_test_plan         VARCHAR(80) DEFAULT 'QN 10439 & IT 02176 C REV. 4',
    hydro_hold_minutes      INT NOT NULL DEFAULT 30,
    lpt_procedure           VARCHAR(40) DEFAULT 'QN 1110005',
    requires_wr             BOOLEAN NOT NULL DEFAULT FALSE,
    wr_size_spec            VARCHAR(48),
    requires_throttle       BOOLEAN NOT NULL DEFAULT FALSE,
    throttle_spec           VARCHAR(48),
    connection_drilling_opts TEXT[] DEFAULT '{}',
    stage_execution_type    public.stage_execution_type NOT NULL DEFAULT 'NONE',
    stage_taper_spec        VARCHAR(32),
    stage_drill_holes       INT,
    stage_drill_dist_mm     NUMERIC(6,2),
    source_pdi_folder       VARCHAR(120),
    source_pdi_file         VARCHAR(180),
    notes                   TEXT,
    is_active               BOOLEAN NOT NULL DEFAULT TRUE,
    created_by              UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_components_cat_series ON public.components(category_id, pump_series, is_active);
CREATE INDEX IF NOT EXISTS idx_components_drawing ON public.components(base_drawing_no);
CREATE INDEX IF NOT EXISTS idx_components_customer ON public.components(primary_customer_id);
CREATE INDEX IF NOT EXISTS idx_components_name_trgm ON public.components USING gin (name extensions.gin_trgm_ops);

CREATE TABLE IF NOT EXISTS public.component_variants (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    component_id            UUID NOT NULL REFERENCES public.components(id) ON DELETE CASCADE,
    variant_label           VARCHAR(120),
    material_grade          VARCHAR(48) NOT NULL,
    quality_class           VARCHAR(16),
    in_code                 VARCHAR(48),
    raw_code                VARCHAR(48),
    pattern_code            VARCHAR(48),
    flange_standard         VARCHAR(80),
    hydro_pressure_kgcm2    NUMERIC(7,2),
    job_work_rate_inr       NUMERIC(12,2) NOT NULL DEFAULT 0,
    is_active               BOOLEAN NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_component_variant_combo
    ON public.component_variants (component_id, material_grade, COALESCE(in_code, ''), COALESCE(flange_standard, ''));
CREATE INDEX IF NOT EXISTS idx_variants_component ON public.component_variants(component_id, is_active);
CREATE INDEX IF NOT EXISTS idx_variants_in_code ON public.component_variants(in_code);

CREATE TABLE IF NOT EXISTS public.component_inspection_params (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    component_id            UUID NOT NULL REFERENCES public.components(id) ON DELETE CASCADE,
    seq_no                  INT NOT NULL,
    param_name              VARCHAR(200) NOT NULL,
    feature_group           public.param_feature_group NOT NULL DEFAULT 'TURNING_BORE_OD',
    nominal_value           NUMERIC(12,4),
    tol_plus                NUMERIC(10,4),
    tol_minus               NUMERIC(10,4),
    fit_class               VARCHAR(24),
    spec_text               VARCHAR(100),
    instrument_code         VARCHAR(24) NOT NULL DEFAULT 'VC',
    applies_to_first_piece  BOOLEAN NOT NULL DEFAULT TRUE,
    applies_to_pdi          BOOLEAN NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_params_component_seq ON public.component_inspection_params(component_id, seq_no);

-- ============================================================================
-- 5. MODULE 3: PURCHASE ORDERS, INWARD BATCHES & PIECE GENEALOGY
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.purchase_orders (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    flow_type           public.procurement_flow_type NOT NULL,
    customer_id         UUID NOT NULL REFERENCES public.customers(id),
    end_oem_id          UUID NOT NULL REFERENCES public.customers(id),
    ksb_po_no           VARCHAR(48) NOT NULL,
    ksb_po_date         DATE,
    foundry_po_ref      VARCHAR(80),
    priority            VARCHAR(16) NOT NULL DEFAULT 'NORMAL',
    financial_year      VARCHAR(9) NOT NULL,
    status              VARCHAR(24) NOT NULL DEFAULT 'OPEN',
    remarks             TEXT,
    created_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (ksb_po_no, customer_id)
);

CREATE INDEX IF NOT EXISTS idx_po_customer ON public.purchase_orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_po_end_oem ON public.purchase_orders(end_oem_id);

CREATE TABLE IF NOT EXISTS public.po_line_items (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_order_id       UUID NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
    line_item_no            VARCHAR(16) NOT NULL DEFAULT '10',
    component_id            UUID NOT NULL REFERENCES public.components(id),
    variant_id              UUID REFERENCES public.component_variants(id) ON DELETE SET NULL,
    ksb_ordered_qty         INT NOT NULL CHECK (ksb_ordered_qty > 0),
    prior_fy_dispatched_qty INT NOT NULL DEFAULT 0,
    unit_rate_inr           NUMERIC(12,2) NOT NULL DEFAULT 0,
    ksb_required_month      DATE,
    flange_confirmed        BOOLEAN NOT NULL DEFAULT TRUE,
    flange_standard_override VARCHAR(80),
    remarks                 TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_po_line_combo
    ON public.po_line_items (purchase_order_id, line_item_no, component_id, COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid));
CREATE INDEX IF NOT EXISTS idx_po_lines_po ON public.po_line_items(purchase_order_id);
CREATE INDEX IF NOT EXISTS idx_po_lines_comp ON public.po_line_items(component_id);
CREATE INDEX IF NOT EXISTS idx_po_lines_var ON public.po_line_items(variant_id);

CREATE TABLE IF NOT EXISTS public.inward_batches (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    po_line_item_id     UUID NOT NULL REFERENCES public.po_line_items(id) ON DELETE RESTRICT,
    inward_challan_no   VARCHAR(80) NOT NULL,
    inward_challan_date DATE NOT NULL,
    received_date       DATE NOT NULL DEFAULT CURRENT_DATE,
    received_qty        INT NOT NULL CHECK (received_qty > 0),
    ksb_batch_ref       VARCHAR(48),
    entered_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inward_po_line ON public.inward_batches(po_line_item_id);

CREATE TABLE IF NOT EXISTS public.casting_pieces (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    inward_batch_id         UUID NOT NULL REFERENCES public.inward_batches(id) ON DELETE RESTRICT,
    po_line_item_id         UUID NOT NULL REFERENCES public.po_line_items(id) ON DELETE RESTRICT,
    jai_serial_no           VARCHAR(32) NOT NULL,
    heat_no                 VARCHAR(48) NOT NULL,
    rt_no                   VARCHAR(48),
    raw_code_actual         VARCHAR(48),
    pattern_code_actual     VARCHAR(48),
    flange_standard_actual  VARCHAR(80),
    flange_confirmed        BOOLEAN NOT NULL DEFAULT TRUE,
    wr_available            BOOLEAN NOT NULL DEFAULT TRUE,
    throttle_available      BOOLEAN NOT NULL DEFAULT TRUE,
    current_status          public.piece_status NOT NULL DEFAULT 'RECEIVED',
    repair_cycle_count      INT NOT NULL DEFAULT 0,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pieces_batch ON public.casting_pieces(inward_batch_id);
CREATE INDEX IF NOT EXISTS idx_pieces_status ON public.casting_pieces(current_status);
CREATE INDEX IF NOT EXISTS idx_pieces_heat ON public.casting_pieces(heat_no);
CREATE INDEX IF NOT EXISTS idx_pieces_po_line ON public.casting_pieces(po_line_item_id);

-- ============================================================================
-- 6. MODULE 4: REWORK, CALIBRATION, QUALITY CERTIFICATES & DISPATCH
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.rework_logs (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    casting_piece_id        UUID NOT NULL REFERENCES public.casting_pieces(id) ON DELETE CASCADE,
    cycle_no                INT NOT NULL,
    detected_at_stage       VARCHAR(32) NOT NULL,
    defect_type             VARCHAR(64) NOT NULL,
    defect_notes            TEXT,
    disposition             VARCHAR(32) NOT NULL,
    is_in_house_weld        BOOLEAN NOT NULL DEFAULT FALSE,
    sent_for_weld_date      DATE,
    weld_completed_date     DATE,
    rework_machined_date    DATE,
    rework_cleared_ok       BOOLEAN NOT NULL DEFAULT FALSE,
    created_by              UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rework_piece ON public.rework_logs(casting_piece_id);

CREATE TABLE IF NOT EXISTS public.instruments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ident_no            VARCHAR(32) UNIQUE NOT NULL,
    category_prefix     VARCHAR(16) NOT NULL,
    description         VARCHAR(120) NOT NULL,
    make                VARCHAR(64),
    measuring_range     VARCHAR(64) NOT NULL,
    range_max           NUMERIC(10,3),
    least_count         VARCHAR(32),
    last_cal_date       DATE NOT NULL,
    cal_due_date        DATE NOT NULL,
    ulr_certificate_no  VARCHAR(80),
    status              public.instrument_status NOT NULL DEFAULT 'ACTIVE',
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.hydro_certificates (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    certificate_no          VARCHAR(48) UNIQUE NOT NULL,
    client_customer_id      UUID NOT NULL REFERENCES public.customers(id),
    test_date               DATE NOT NULL,
    test_plan_ref           VARCHAR(80) NOT NULL DEFAULT 'QN 10439 & IT 02176 C REV. 4',
    test_pressure_kgcm2     NUMERIC(7,2) NOT NULL,
    holding_minutes         INT NOT NULL DEFAULT 30,
    pressure_gauge_id       UUID NOT NULL REFERENCES public.instruments(id),
    gauge_cal_date_snap     DATE NOT NULL,
    gauge_due_date_snap     DATE NOT NULL,
    overall_result          VARCHAR(24) NOT NULL DEFAULT 'PASS',
    inspected_by            UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hydro_client ON public.hydro_certificates(client_customer_id);
CREATE INDEX IF NOT EXISTS idx_hydro_gauge ON public.hydro_certificates(pressure_gauge_id);

CREATE TABLE IF NOT EXISTS public.hydro_certificate_pieces (
    hydro_cert_id       UUID NOT NULL REFERENCES public.hydro_certificates(id) ON DELETE CASCADE,
    casting_piece_id    UUID NOT NULL REFERENCES public.casting_pieces(id),
    piece_result        VARCHAR(24) NOT NULL DEFAULT 'OK',
    PRIMARY KEY (hydro_cert_id, casting_piece_id)
);

CREATE INDEX IF NOT EXISTS idx_hydro_pieces_piece ON public.hydro_certificate_pieces(casting_piece_id);

CREATE TABLE IF NOT EXISTS public.lpt_consumables (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chemical_role   VARCHAR(24) NOT NULL,
    make            VARCHAR(64) NOT NULL DEFAULT 'P-Met Flawcheck',
    batch_no        VARCHAR(48) NOT NULL,
    mfg_date        DATE NOT NULL,
    expiry_date     DATE NOT NULL,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.lpt_certificates (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    certificate_no      VARCHAR(48) UNIQUE NOT NULL,
    client_customer_id  UUID NOT NULL REFERENCES public.customers(id),
    test_date           DATE NOT NULL,
    procedure_ref       VARCHAR(40) NOT NULL DEFAULT 'QN 1110005',
    cleaner_id          UUID REFERENCES public.lpt_consumables(id),
    penetrant_id        UUID REFERENCES public.lpt_consumables(id),
    developer_id        UUID REFERENCES public.lpt_consumables(id),
    ndt_level2_cert_ref VARCHAR(64) NOT NULL DEFAULT 'SVTECPL/NDT/01115',
    inspected_by        UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lpt_client ON public.lpt_certificates(client_customer_id);
CREATE INDEX IF NOT EXISTS idx_lpt_cleaner ON public.lpt_certificates(cleaner_id);
CREATE INDEX IF NOT EXISTS idx_lpt_penetrant ON public.lpt_certificates(penetrant_id);
CREATE INDEX IF NOT EXISTS idx_lpt_developer ON public.lpt_certificates(developer_id);

CREATE TABLE IF NOT EXISTS public.lpt_certificate_pieces (
    lpt_cert_id         UUID NOT NULL REFERENCES public.lpt_certificates(id) ON DELETE CASCADE,
    casting_piece_id    UUID NOT NULL REFERENCES public.casting_pieces(id),
    indication_result   VARCHAR(100) NOT NULL DEFAULT 'OK',
    PRIMARY KEY (lpt_cert_id, casting_piece_id)
);

CREATE INDEX IF NOT EXISTS idx_lpt_pieces_piece ON public.lpt_certificate_pieces(casting_piece_id);

CREATE TABLE IF NOT EXISTS public.inspection_reports (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_no           VARCHAR(48) UNIQUE NOT NULL,
    report_kind         VARCHAR(24) NOT NULL,
    format_code         VARCHAR(32) NOT NULL,
    component_id        UUID NOT NULL REFERENCES public.components(id),
    customer_id         UUID NOT NULL REFERENCES public.customers(id),
    report_date         DATE NOT NULL,
    status              VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
    inspected_by        UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_insp_comp ON public.inspection_reports(component_id);
CREATE INDEX IF NOT EXISTS idx_insp_cust ON public.inspection_reports(customer_id);

CREATE TABLE IF NOT EXISTS public.inspection_observations (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id           UUID NOT NULL REFERENCES public.inspection_reports(id) ON DELETE CASCADE,
    casting_piece_id    UUID NOT NULL REFERENCES public.casting_pieces(id),
    param_id            UUID NOT NULL REFERENCES public.component_inspection_params(id),
    instrument_id       UUID REFERENCES public.instruments(id) ON DELETE SET NULL,
    observed_numeric    NUMERIC(12,4),
    observed_text       VARCHAR(80),
    is_pass             BOOLEAN NOT NULL DEFAULT TRUE,
    machine_no          VARCHAR(32),
    operator_name       VARCHAR(80)
);

CREATE INDEX IF NOT EXISTS idx_obs_report ON public.inspection_observations(report_id);
CREATE INDEX IF NOT EXISTS idx_obs_piece ON public.inspection_observations(casting_piece_id);
CREATE INDEX IF NOT EXISTS idx_obs_param ON public.inspection_observations(param_id);

CREATE TABLE IF NOT EXISTS public.delivery_challans (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    challan_no          VARCHAR(32) UNIQUE NOT NULL,
    challan_kind        public.challan_kind NOT NULL DEFAULT 'JOB_WORK_REGULAR',
    challan_date        DATE NOT NULL,
    consignee_id        UUID NOT NULL REFERENCES public.customers(id),
    vehicle_no          VARCHAR(32),
    remarks             TEXT,
    created_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dc_consignee ON public.delivery_challans(consignee_id);

CREATE TABLE IF NOT EXISTS public.delivery_challan_pieces (
    challan_id          UUID NOT NULL REFERENCES public.delivery_challans(id) ON DELETE CASCADE,
    casting_piece_id    UUID NOT NULL UNIQUE REFERENCES public.casting_pieces(id),
    PRIMARY KEY (challan_id, casting_piece_id)
);

CREATE TABLE IF NOT EXISTS public.document_sequences (
    doc_type        VARCHAR(32) NOT NULL,
    financial_year  VARCHAR(9) NOT NULL,
    last_number     INT NOT NULL DEFAULT 0,
    PRIMARY KEY (doc_type, financial_year)
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    table_name  VARCHAR(64) NOT NULL,
    record_id   TEXT NOT NULL,
    action      VARCHAR(16) NOT NULL,
    actor_id    UUID DEFAULT auth.uid(),
    old_data    JSONB,
    new_data    JSONB,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 7. INTEGRITY TRIGGERS & FUNCTIONS
-- ============================================================================
DROP TRIGGER IF EXISTS tr_customers_updated_at ON public.customers;
CREATE TRIGGER tr_customers_updated_at BEFORE UPDATE ON public.customers
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS tr_components_updated_at ON public.components;
CREATE TRIGGER tr_components_updated_at BEFORE UPDATE ON public.components
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS tr_variants_updated_at ON public.component_variants;
CREATE TRIGGER tr_variants_updated_at BEFORE UPDATE ON public.component_variants
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS tr_po_updated_at ON public.purchase_orders;
CREATE TRIGGER tr_po_updated_at BEFORE UPDATE ON public.purchase_orders
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS tr_po_lines_updated_at ON public.po_line_items;
CREATE TRIGGER tr_po_lines_updated_at BEFORE UPDATE ON public.po_line_items
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS tr_pieces_updated_at ON public.casting_pieces;
CREATE TRIGGER tr_pieces_updated_at BEFORE UPDATE ON public.casting_pieces
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.validate_hydro_certificate_gate()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_inst public.instruments%ROWTYPE;
BEGIN
    SELECT * INTO v_inst FROM public.instruments WHERE id = NEW.pressure_gauge_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pressure gauge % not found.', NEW.pressure_gauge_id;
    END IF;
    IF v_inst.status <> 'ACTIVE'::public.instrument_status THEN
        RAISE EXCEPTION 'Calibration Gate Blocked: Gauge % has status %.', v_inst.ident_no, v_inst.status;
    END IF;
    IF NEW.test_date > v_inst.cal_due_date THEN
        RAISE EXCEPTION 'Calibration Gate Blocked: Gauge % expired on %.', v_inst.ident_no, v_inst.cal_due_date;
    END IF;
    NEW.gauge_cal_date_snap := v_inst.last_cal_date;
    NEW.gauge_due_date_snap := v_inst.cal_due_date;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_hydro_calibration_gate ON public.hydro_certificates;
CREATE TRIGGER tr_hydro_calibration_gate
    BEFORE INSERT OR UPDATE ON public.hydro_certificates
    FOR EACH ROW EXECUTE FUNCTION public.validate_hydro_certificate_gate();

CREATE OR REPLACE FUNCTION public.validate_lpt_consumables_gate()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_min_exp DATE;
BEGIN
    IF NEW.cleaner_id IS NOT NULL AND NEW.penetrant_id IS NOT NULL AND NEW.developer_id IS NOT NULL THEN
        SELECT LEAST(c.expiry_date, p.expiry_date, d.expiry_date)
          INTO v_min_exp
          FROM public.lpt_consumables c, public.lpt_consumables p, public.lpt_consumables d
         WHERE c.id = NEW.cleaner_id AND p.id = NEW.penetrant_id AND d.id = NEW.developer_id;

        IF v_min_exp IS NULL OR NEW.test_date > v_min_exp THEN
            RAISE EXCEPTION 'LPT Gate Blocked: Consumable batch expired (earliest expiry %).', v_min_exp;
        END IF;
    ELSE
        IF COALESCE(NULLIF(TRIM(NEW.cleaner_batch), ''), NULL) IS NULL
           OR COALESCE(NULLIF(TRIM(NEW.penetrant_batch), ''), NULL) IS NULL
           OR COALESCE(NULLIF(TRIM(NEW.developer_batch), ''), NULL) IS NULL THEN
            RAISE EXCEPTION 'LPT Gate Blocked: Cleaner, Penetrant, and Developer batch numbers are required.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_lpt_consumable_gate ON public.lpt_certificates;
CREATE TRIGGER tr_lpt_consumable_gate
    BEFORE INSERT OR UPDATE ON public.lpt_certificates
    FOR EACH ROW EXECUTE FUNCTION public.validate_lpt_consumables_gate();

-- ============================================================================
-- 8. ANALYTICAL VIEWS (SECURITY INVOKER)
-- ============================================================================
CREATE OR REPLACE VIEW public.v_po_dual_balance
WITH (security_invoker = true) AS
SELECT
    pl.id AS po_line_item_id,
    po.flow_type,
    cust.short_name AS customer_name,
    oem.short_name AS end_oem_name,
    po.ksb_po_no,
    pl.line_item_no,
    comp.name AS component_name,
    comp.size_label,
    comp.base_drawing_no,
    cv.material_grade,
    cv.in_code,
    COALESCE(pl.flange_standard_override, cv.flange_standard) AS flange_standard,
    pl.ksb_ordered_qty,
    COALESCE(ib.total_received, 0)::INT AS qty_received_total,
    COUNT(DISTINCT CASE WHEN dc.challan_kind = 'JOB_WORK_REGULAR' THEN cp.id END)::INT AS qty_dispatched_billable,
    COUNT(DISTINCT CASE WHEN dc.challan_kind <> 'JOB_WORK_REGULAR' THEN cp.id END)::INT AS qty_returned_nb,
    (COALESCE(ib.total_received, 0) - COUNT(DISTINCT dcp.casting_piece_id))::INT AS bal_qty_at_jai,
    CASE
        WHEN po.flow_type = 'FOUNDRY_MEDIATED'
        THEN (pl.ksb_ordered_qty - COALESCE(ib.total_received, 0))::INT
        ELSE 0
    END AS bal_qty_from_foundry,
    pl.unit_rate_inr,
    ((COALESCE(ib.total_received, 0) - COUNT(DISTINCT dcp.casting_piece_id)) * pl.unit_rate_inr)::NUMERIC(14,2) AS wip_amount_inr,
    pl.ksb_required_month
FROM public.po_line_items pl
JOIN public.purchase_orders po ON po.id = pl.purchase_order_id
JOIN public.customers cust ON cust.id = po.customer_id
JOIN public.customers oem ON oem.id = po.end_oem_id
JOIN public.components comp ON comp.id = pl.component_id
LEFT JOIN public.component_variants cv ON cv.id = pl.variant_id
LEFT JOIN (
    SELECT po_line_item_id, COALESCE(SUM(received_qty), 0)::BIGINT AS total_received
    FROM public.inward_batches
    GROUP BY po_line_item_id
) ib ON ib.po_line_item_id = pl.id
LEFT JOIN public.casting_pieces cp ON cp.po_line_item_id = pl.id
LEFT JOIN public.delivery_challan_pieces dcp ON dcp.casting_piece_id = cp.id
LEFT JOIN public.delivery_challans dc ON dc.id = dcp.challan_id
GROUP BY pl.id, po.id, cust.short_name, oem.short_name, comp.id, cv.id, ib.total_received;

-- ============================================================================
-- 9. ROW LEVEL SECURITY (RLS) POLICIES — STRICT TO authenticated + SELECT WRAPPERS
-- ============================================================================
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.component_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.components ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.component_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.component_inspection_params ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.po_line_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inward_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.casting_pieces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rework_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.instruments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hydro_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hydro_certificate_pieces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lpt_consumables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lpt_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lpt_certificate_pieces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inspection_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inspection_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_challans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_challan_pieces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- User Profiles
CREATE POLICY "profiles_select_self_or_admin" ON public.user_profiles
    FOR SELECT TO authenticated
    USING (id = (SELECT auth.uid()) OR (SELECT internal.current_app_role()) = 'ADMIN');
CREATE POLICY "profiles_admin_insert" ON public.user_profiles
    FOR INSERT TO authenticated
    WITH CHECK ((SELECT internal.current_app_role()) = 'ADMIN');
CREATE POLICY "profiles_admin_update" ON public.user_profiles
    FOR UPDATE TO authenticated
    USING ((SELECT internal.current_app_role()) = 'ADMIN')
    WITH CHECK ((SELECT internal.current_app_role()) = 'ADMIN');
CREATE POLICY "profiles_admin_delete" ON public.user_profiles
    FOR DELETE TO authenticated
    USING ((SELECT internal.current_app_role()) = 'ADMIN');

-- Active Staff Read Policies
CREATE POLICY "staff_read_customers" ON public.customers FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_contacts" ON public.customer_contacts FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_categories" ON public.component_categories FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_components" ON public.components FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_variants" ON public.component_variants FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_params" ON public.component_inspection_params FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_pos" ON public.purchase_orders FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_po_lines" ON public.po_line_items FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_inward" ON public.inward_batches FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_pieces" ON public.casting_pieces FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_rework" ON public.rework_logs FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_instruments" ON public.instruments FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_hydro" ON public.hydro_certificates FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_hydro_pieces" ON public.hydro_certificate_pieces FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_lpt_cons" ON public.lpt_consumables FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_lpt" ON public.lpt_certificates FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_lpt_pieces" ON public.lpt_certificate_pieces FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_insp" ON public.inspection_reports FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_obs" ON public.inspection_observations FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_dc" ON public.delivery_challans FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_dc_pieces" ON public.delivery_challan_pieces FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_sequences" ON public.document_sequences FOR SELECT TO authenticated USING ((SELECT internal.is_active_staff()));
CREATE POLICY "staff_read_audit" ON public.audit_logs FOR SELECT TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'QA_NDT_ENGINEER'));

-- Write Policies (INSERT / UPDATE / DELETE separated cleanly from SELECT)
CREATE POLICY "write_customers" ON public.customers FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'ACCOUNTS'));
CREATE POLICY "upd_customers" ON public.customers FOR UPDATE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'ACCOUNTS')) WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'ACCOUNTS'));
CREATE POLICY "del_customers" ON public.customers FOR DELETE TO authenticated USING ((SELECT internal.current_app_role()) = 'ADMIN');

CREATE POLICY "write_contacts" ON public.customer_contacts FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'ACCOUNTS'));
CREATE POLICY "upd_contacts" ON public.customer_contacts FOR UPDATE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'ACCOUNTS')) WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'ACCOUNTS'));
CREATE POLICY "del_contacts" ON public.customer_contacts FOR DELETE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'ACCOUNTS'));

CREATE POLICY "write_categories" ON public.component_categories FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) = 'ADMIN');
CREATE POLICY "upd_categories" ON public.component_categories FOR UPDATE TO authenticated USING ((SELECT internal.current_app_role()) = 'ADMIN') WITH CHECK ((SELECT internal.current_app_role()) = 'ADMIN');

CREATE POLICY "write_components" ON public.components FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'QA_NDT_ENGINEER'));
CREATE POLICY "upd_components" ON public.components FOR UPDATE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'QA_NDT_ENGINEER')) WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'QA_NDT_ENGINEER'));
CREATE POLICY "del_components" ON public.components FOR DELETE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR'));

CREATE POLICY "write_variants" ON public.component_variants FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'QA_NDT_ENGINEER', 'ACCOUNTS'));
CREATE POLICY "upd_variants" ON public.component_variants FOR UPDATE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'QA_NDT_ENGINEER', 'ACCOUNTS')) WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'QA_NDT_ENGINEER', 'ACCOUNTS'));
CREATE POLICY "del_variants" ON public.component_variants FOR DELETE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'QA_NDT_ENGINEER'));

CREATE POLICY "write_params" ON public.component_inspection_params FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'QA_NDT_ENGINEER'));
CREATE POLICY "upd_params" ON public.component_inspection_params FOR UPDATE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'QA_NDT_ENGINEER')) WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'QA_NDT_ENGINEER'));
CREATE POLICY "del_params" ON public.component_inspection_params FOR DELETE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'QA_NDT_ENGINEER'));

CREATE POLICY "write_pos" ON public.purchase_orders FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'STORE_DISPATCH'));
CREATE POLICY "upd_pos" ON public.purchase_orders FOR UPDATE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'STORE_DISPATCH')) WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'STORE_DISPATCH'));

CREATE POLICY "write_po_lines" ON public.po_line_items FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'STORE_DISPATCH', 'ACCOUNTS'));
CREATE POLICY "upd_po_lines" ON public.po_line_items FOR UPDATE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'ACCOUNTS')) WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'ACCOUNTS'));

CREATE POLICY "write_inward" ON public.inward_batches FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'STORE_DISPATCH'));
CREATE POLICY "upd_inward" ON public.inward_batches FOR UPDATE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'STORE_DISPATCH')) WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'STORE_DISPATCH'));

CREATE POLICY "write_pieces" ON public.casting_pieces FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'STORE_DISPATCH'));
CREATE POLICY "upd_pieces" ON public.casting_pieces FOR UPDATE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'STORE_DISPATCH', 'QA_NDT_ENGINEER', 'OPERATOR')) WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'STORE_DISPATCH', 'QA_NDT_ENGINEER', 'OPERATOR'));

CREATE POLICY "write_rework" ON public.rework_logs FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'QA_NDT_ENGINEER', 'OPERATOR'));
CREATE POLICY "upd_rework" ON public.rework_logs FOR UPDATE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'QA_NDT_ENGINEER')) WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'QA_NDT_ENGINEER'));

CREATE POLICY "write_instruments" ON public.instruments FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'QA_NDT_ENGINEER'));
CREATE POLICY "upd_instruments" ON public.instruments FOR UPDATE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'QA_NDT_ENGINEER')) WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'QA_NDT_ENGINEER'));

CREATE POLICY "write_hydro" ON public.hydro_certificates FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'QA_NDT_ENGINEER'));
CREATE POLICY "write_hydro_pieces" ON public.hydro_certificate_pieces FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'QA_NDT_ENGINEER'));

CREATE POLICY "write_lpt_cons" ON public.lpt_consumables FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'QA_NDT_ENGINEER'));
CREATE POLICY "upd_lpt_cons" ON public.lpt_consumables FOR UPDATE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'QA_NDT_ENGINEER')) WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'QA_NDT_ENGINEER'));
CREATE POLICY "write_lpt" ON public.lpt_certificates FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'QA_NDT_ENGINEER'));
CREATE POLICY "write_lpt_pieces" ON public.lpt_certificate_pieces FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'QA_NDT_ENGINEER'));

CREATE POLICY "write_insp" ON public.inspection_reports FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'QA_NDT_ENGINEER', 'OPERATOR'));
CREATE POLICY "upd_insp" ON public.inspection_reports FOR UPDATE TO authenticated USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'QA_NDT_ENGINEER')) WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'QA_NDT_ENGINEER'));
CREATE POLICY "write_obs" ON public.inspection_observations FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'QA_NDT_ENGINEER', 'OPERATOR'));

CREATE POLICY "write_dc" ON public.delivery_challans FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'STORE_DISPATCH'));
CREATE POLICY "write_dc_pieces" ON public.delivery_challan_pieces FOR INSERT TO authenticated WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'STORE_DISPATCH'));
