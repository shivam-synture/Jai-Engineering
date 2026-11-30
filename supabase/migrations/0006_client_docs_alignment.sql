-- 0006_client_docs_alignment.sql
-- Aligns ERP schema with the client's 8 main printed documents:
-- KSB PO, 1st Piece Inspection (JAI/INPIR/028), PDI Report (JAI/IR/019),
-- Hydro Test Certificate (JAI/HT/001), Delivery Challans (26/NNN & NB-26/NNN),
-- and Tax Invoice (26-27/NNN).

ALTER TABLE public.purchase_orders
  ADD COLUMN IF NOT EXISTS payment_terms VARCHAR(80),
  ADD COLUMN IF NOT EXISTS delivery_terms VARCHAR(80),
  ADD COLUMN IF NOT EXISTS buyer_contact_name VARCHAR(80);

ALTER TABLE public.po_line_items
  ADD COLUMN IF NOT EXISTS delivery_date DATE,
  ADD COLUMN IF NOT EXISTS production_order_no VARCHAR(48),
  ADD COLUMN IF NOT EXISTS raw_material_code VARCHAR(48),
  ADD COLUMN IF NOT EXISTS inspection_info VARCHAR(80),
  ADD COLUMN IF NOT EXISTS flange_drg_no VARCHAR(48),
  ADD COLUMN IF NOT EXISTS hydro_plan_ref VARCHAR(80),
  ADD COLUMN IF NOT EXISTS material_wt_kg NUMERIC(10,3);

ALTER TABLE public.casting_pieces
  ADD COLUMN IF NOT EXISTS po_piece_ref VARCHAR(48),
  ADD COLUMN IF NOT EXISTS incoming_crack_note TEXT;

ALTER TABLE public.inspection_reports
  ADD COLUMN IF NOT EXISTS challan_no VARCHAR(32),
  ADD COLUMN IF NOT EXISTS operation_start_date DATE,
  ADD COLUMN IF NOT EXISTS total_qty INT,
  ADD COLUMN IF NOT EXISTS hydro_note VARCHAR(120),
  ADD COLUMN IF NOT EXISTS crack_remarks TEXT;

ALTER TABLE public.hydro_certificates
  ADD COLUMN IF NOT EXISTS challan_no VARCHAR(32),
  ADD COLUMN IF NOT EXISTS po_no VARCHAR(48),
  ADD COLUMN IF NOT EXISTS po_qty INT,
  ADD COLUMN IF NOT EXISTS temperature VARCHAR(32) NOT NULL DEFAULT 'Ambient',
  ADD COLUMN IF NOT EXISTS test_medium VARCHAR(32) NOT NULL DEFAULT 'Water',
  ADD COLUMN IF NOT EXISTS remarks TEXT NOT NULL DEFAULT 'NO LEAKAGE & PRESSURE DROP OBSERVED IN TEST DURATION',
  ADD COLUMN IF NOT EXISTS ok_qty INT,
  ADD COLUMN IF NOT EXISTS leakage_qty INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS witness_date DATE;

ALTER TABLE public.delivery_challans
  ADD COLUMN IF NOT EXISTS po_no VARCHAR(48),
  ADD COLUMN IF NOT EXISTS po_date DATE,
  ADD COLUMN IF NOT EXISTS ok_qty INT,
  ADD COLUMN IF NOT EXISTS crack_qty INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS raw_code_ref VARCHAR(48);

CREATE TABLE IF NOT EXISTS public.tax_invoices (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_no           VARCHAR(32) UNIQUE NOT NULL,
  invoice_date         DATE NOT NULL DEFAULT CURRENT_DATE,
  challan_id           UUID NOT NULL REFERENCES public.delivery_challans(id) ON DELETE RESTRICT,
  customer_id          UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  po_no                VARCHAR(48),
  po_date              DATE,
  hsn_code             VARCHAR(16) NOT NULL DEFAULT '9988',
  material_description TEXT NOT NULL,
  quantity             INT NOT NULL CHECK (quantity > 0),
  rate_inr             NUMERIC(12,2) NOT NULL DEFAULT 0,
  taxable_amount_inr   NUMERIC(12,2) NOT NULL DEFAULT 0,
  sgst_rate            NUMERIC(5,2) NOT NULL DEFAULT 9.00,
  cgst_rate            NUMERIC(5,2) NOT NULL DEFAULT 9.00,
  igst_rate            NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  sgst_amount_inr      NUMERIC(12,2) NOT NULL DEFAULT 0,
  cgst_amount_inr      NUMERIC(12,2) NOT NULL DEFAULT 0,
  igst_amount_inr      NUMERIC(12,2) NOT NULL DEFAULT 0,
  grand_total_inr      NUMERIC(12,2) NOT NULL DEFAULT 0,
  amount_in_words      TEXT,
  created_by           UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tax_invoices_challan ON public.tax_invoices(challan_id);
CREATE INDEX IF NOT EXISTS idx_tax_invoices_customer ON public.tax_invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_tax_invoices_created_by ON public.tax_invoices(created_by);

ALTER TABLE public.tax_invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "staff_read_tax_invoices" ON public.tax_invoices
  FOR SELECT TO authenticated
  USING ((SELECT internal.is_active_staff()));

CREATE POLICY "accounts_write_tax_invoices" ON public.tax_invoices
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'STORE_DISPATCH', 'ACCOUNTS'));

CREATE POLICY "accounts_update_tax_invoices" ON public.tax_invoices
  FOR UPDATE TO authenticated
  USING ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'STORE_DISPATCH', 'ACCOUNTS'))
  WITH CHECK ((SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'STORE_DISPATCH', 'ACCOUNTS'));

CREATE POLICY "admin_delete_tax_invoices" ON public.tax_invoices
  FOR DELETE TO authenticated
  USING ((SELECT internal.current_app_role()) = 'ADMIN');
