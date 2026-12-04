-- ============================================================================
-- Migration 0007: JSONS Foundry 6-Step Flow & LPT Certificate (JAI/DP/001)
-- Aligns database with JSONS-1..6.pdf & KSB LTD 2026-2027.xlsx (JSONS PO)
-- ============================================================================

-- 1. JSONS Incoming Job Work Delivery Challan fields on inward_batches
ALTER TABLE public.inward_batches
  ADD COLUMN IF NOT EXISTS jsons_dc_no VARCHAR(60),
  ADD COLUMN IF NOT EXISTS jsons_dc_date DATE,
  ADD COLUMN IF NOT EXISTS goods_value_inr NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS nature_of_processing VARCHAR(180) DEFAULT 'FINISH MACHINING (AFTER PROOF M/CING)',
  ADD COLUMN IF NOT EXISTS expected_duration_days INT DEFAULT 365;

-- 2. JSONS Product Code, Draw Ref & PO Sequence fields on po_line_items
ALTER TABLE public.po_line_items
  ADD COLUMN IF NOT EXISTS product_code VARCHAR(60),
  ADD COLUMN IF NOT EXISTS jsons_po_seq_no VARCHAR(60),
  ADD COLUMN IF NOT EXISTS draw_ref_no VARCHAR(60),
  ADD COLUMN IF NOT EXISTS ksb_despatch_month VARCHAR(40);

-- 3. JSONS PO Sequence Ref per serialized piece (for 5-row header on JAI/IR/023)
ALTER TABLE public.casting_pieces
  ADD COLUMN IF NOT EXISTS jsons_po_seq_ref VARCHAR(60);

-- 4. Dual PO & Product Code fields on delivery_challans & tax_invoices
ALTER TABLE public.delivery_challans
  ADD COLUMN IF NOT EXISTS jsons_po_no VARCHAR(120),
  ADD COLUMN IF NOT EXISTS product_code VARCHAR(60),
  ADD COLUMN IF NOT EXISTS draw_ref_no VARCHAR(60);

ALTER TABLE public.tax_invoices
  ADD COLUMN IF NOT EXISTS ksb_po_no VARCHAR(120),
  ADD COLUMN IF NOT EXISTS product_code VARCHAR(60),
  ADD COLUMN IF NOT EXISTS draw_ref_no VARCHAR(60);

-- 5. Extend existing lpt_certificates table for JAI/DP/001 (JSONS-4 Page 2)
ALTER TABLE public.lpt_certificates
  ADD COLUMN IF NOT EXISTS format_code VARCHAR(40) NOT NULL DEFAULT 'JAI/DP/001',
  ADD COLUMN IF NOT EXISTS po_sequence_no VARCHAR(120),
  ADD COLUMN IF NOT EXISTS ksb_po_no VARCHAR(120),
  ADD COLUMN IF NOT EXISTS our_challan_no VARCHAR(60),
  ADD COLUMN IF NOT EXISTS total_qty INT DEFAULT 1,
  ADD COLUMN IF NOT EXISTS cleaner_make VARCHAR(80) DEFAULT 'P-Met Flawcheck',
  ADD COLUMN IF NOT EXISTS cleaner_batch VARCHAR(60),
  ADD COLUMN IF NOT EXISTS cleaner_mfg VARCHAR(40),
  ADD COLUMN IF NOT EXISTS cleaner_expiry VARCHAR(40),
  ADD COLUMN IF NOT EXISTS penetrant_make VARCHAR(80) DEFAULT 'P-Met Flawcheck',
  ADD COLUMN IF NOT EXISTS penetrant_batch VARCHAR(60),
  ADD COLUMN IF NOT EXISTS penetrant_mfg VARCHAR(40),
  ADD COLUMN IF NOT EXISTS penetrant_expiry VARCHAR(40),
  ADD COLUMN IF NOT EXISTS developer_make VARCHAR(80) DEFAULT 'P-Met Flawcheck',
  ADD COLUMN IF NOT EXISTS developer_batch VARCHAR(60),
  ADD COLUMN IF NOT EXISTS developer_mfg VARCHAR(40),
  ADD COLUMN IF NOT EXISTS developer_expiry VARCHAR(40),
  ADD COLUMN IF NOT EXISTS penetration_time VARCHAR(60) DEFAULT '10 - 15 Minutes',
  ADD COLUMN IF NOT EXISTS bleed_out_time VARCHAR(60) DEFAULT '10 Minutes (Minimum)',
  ADD COLUMN IF NOT EXISTS temperature VARCHAR(60) DEFAULT 'Ambient 30°C',
  ADD COLUMN IF NOT EXISTS acceptance_standard VARCHAR(40) DEFAULT 'SS',
  ADD COLUMN IF NOT EXISTS component_status VARCHAR(80) DEFAULT 'Finish Machined',
  ADD COLUMN IF NOT EXISTS examination_area VARCHAR(80) DEFAULT 'Machined Surface',
  ADD COLUMN IF NOT EXISTS pieces_json JSONB NOT NULL DEFAULT '[]'::jsonb;
