-- 0010_worker_soft_delete_backup.sql
-- Preserves deleted workers and all linked bank, attendance, and salary records
-- via soft-delete archival (deleted_at, deleted_by, deletion_reason) for Admin backup.

ALTER TABLE public.workers
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deletion_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_workers_deleted_at
  ON public.workers (deleted_at DESC)
  WHERE deleted_at IS NOT NULL;
