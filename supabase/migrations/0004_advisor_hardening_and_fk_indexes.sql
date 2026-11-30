-- 0004_advisor_hardening_and_fk_indexes.sql
-- Remediates Supabase Security & Performance Advisor findings:
-- 1) Revokes RPC execution on trigger/event-trigger functions from anon & authenticated.
-- 2) Adds covering B-tree indexes on all 10 unindexed foreign key columns.

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS idx_components_created_by
  ON public.components (created_by);

CREATE INDEX IF NOT EXISTS idx_customers_created_by
  ON public.customers (created_by);

CREATE INDEX IF NOT EXISTS idx_delivery_challans_created_by
  ON public.delivery_challans (created_by);

CREATE INDEX IF NOT EXISTS idx_hydro_certificates_inspected_by
  ON public.hydro_certificates (inspected_by);

CREATE INDEX IF NOT EXISTS idx_inspection_observations_instrument_id
  ON public.inspection_observations (instrument_id);

CREATE INDEX IF NOT EXISTS idx_inspection_reports_inspected_by
  ON public.inspection_reports (inspected_by);

CREATE INDEX IF NOT EXISTS idx_inward_batches_entered_by
  ON public.inward_batches (entered_by);

CREATE INDEX IF NOT EXISTS idx_lpt_certificates_inspected_by
  ON public.lpt_certificates (inspected_by);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_created_by
  ON public.purchase_orders (created_by);

CREATE INDEX IF NOT EXISTS idx_rework_logs_created_by
  ON public.rework_logs (created_by);
