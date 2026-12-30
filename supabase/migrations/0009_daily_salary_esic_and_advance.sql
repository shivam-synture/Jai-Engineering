-- 0009_daily_salary_esic_and_advance.sql
-- Switches default salary calculation to Daily Basis (Per Day Rate / Shift Hours),
-- and adds ESIC applicability + Advance Balance tracking to workers & salary records.

ALTER TABLE public.workers
  ALTER COLUMN salary_type SET DEFAULT 'DAILY',
  ADD COLUMN IF NOT EXISTS esic_applicable BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS advance_balance_inr NUMERIC(12,2) NOT NULL DEFAULT 0;

ALTER TABLE public.worker_salary_records
  ADD COLUMN IF NOT EXISTS per_day_rate_inr NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rate_per_hour_inr NUMERIC(10,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS esic_inr NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS advance_balance_inr NUMERIC(12,2) NOT NULL DEFAULT 0;
