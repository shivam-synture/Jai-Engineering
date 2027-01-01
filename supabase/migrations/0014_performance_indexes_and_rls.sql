-- Migration 0014: Performance indexes, GIN trigram index for 12k+ inspection params,
-- and RLS policy cleanup (fixing auth_rls_initplan & multiple_permissive_policies)

-- 1. Missing FK covering indexes flagged by Supabase Advisor
CREATE INDEX IF NOT EXISTS idx_common_leaves_created_by
  ON public.common_leaves (created_by);

CREATE INDEX IF NOT EXISTS idx_worker_attendance_marked_by
  ON public.worker_attendance (marked_by);

CREATE INDEX IF NOT EXISTS idx_worker_salary_records_generated_by
  ON public.worker_salary_records (generated_by);

CREATE INDEX IF NOT EXISTS idx_workers_deleted_by
  ON public.workers (deleted_by);

-- 2. Hot query & search indexes
CREATE INDEX IF NOT EXISTS idx_component_inspection_params_name_trgm
  ON public.component_inspection_params USING gin (param_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_po_line_items_created_at
  ON public.po_line_items (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inward_batches_received_created
  ON public.inward_batches (received_date ASC, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_casting_pieces_created_at
  ON public.casting_pieces (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_components_active_series_name
  ON public.components (is_active, pump_series, name);

CREATE INDEX IF NOT EXISTS idx_worker_attendance_date_worker
  ON public.worker_attendance (attendance_date DESC, worker_id);

CREATE INDEX IF NOT EXISTS idx_worker_salary_month_created
  ON public.worker_salary_records (salary_month, created_at DESC);

-- 3. Replace overlapping FOR ALL write policies (and bare auth.uid() calls) with
-- separate INSERT / UPDATE / DELETE policies wrapped in (SELECT auth.uid())
-- so SELECT queries run only the single permissive SELECT policy and auth.uid()
-- is evaluated once per statement (initPlan).

-- public.master_lookups
DROP POLICY IF EXISTS master_lookups_write_staff ON public.master_lookups;
CREATE POLICY master_lookups_insert_staff
  ON public.master_lookups FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role])
        AND is_active = true
    )
  );
CREATE POLICY master_lookups_update_staff
  ON public.master_lookups FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role])
        AND is_active = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role])
        AND is_active = true
    )
  );
CREATE POLICY master_lookups_delete_staff
  ON public.master_lookups FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role])
        AND is_active = true
    )
  );

-- public.workers
DROP POLICY IF EXISTS workers_write_staff ON public.workers;
CREATE POLICY workers_insert_staff
  ON public.workers FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role, 'ACCOUNTS'::app_role])
        AND is_active = true
    )
  );
CREATE POLICY workers_update_staff
  ON public.workers FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role, 'ACCOUNTS'::app_role])
        AND is_active = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role, 'ACCOUNTS'::app_role])
        AND is_active = true
    )
  );
CREATE POLICY workers_delete_staff
  ON public.workers FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role, 'ACCOUNTS'::app_role])
        AND is_active = true
    )
  );

-- public.worker_bank_details
DROP POLICY IF EXISTS worker_bank_write_staff ON public.worker_bank_details;
CREATE POLICY worker_bank_insert_staff
  ON public.worker_bank_details FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role, 'ACCOUNTS'::app_role])
        AND is_active = true
    )
  );
CREATE POLICY worker_bank_update_staff
  ON public.worker_bank_details FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role, 'ACCOUNTS'::app_role])
        AND is_active = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role, 'ACCOUNTS'::app_role])
        AND is_active = true
    )
  );
CREATE POLICY worker_bank_delete_staff
  ON public.worker_bank_details FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role, 'ACCOUNTS'::app_role])
        AND is_active = true
    )
  );

-- public.common_leaves
DROP POLICY IF EXISTS common_leaves_write_admin ON public.common_leaves;
CREATE POLICY common_leaves_insert_admin
  ON public.common_leaves FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role])
        AND is_active = true
    )
  );
CREATE POLICY common_leaves_update_admin
  ON public.common_leaves FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role])
        AND is_active = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role])
        AND is_active = true
    )
  );
CREATE POLICY common_leaves_delete_admin
  ON public.common_leaves FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role])
        AND is_active = true
    )
  );

-- public.worker_attendance
DROP POLICY IF EXISTS worker_attendance_write_staff ON public.worker_attendance;
CREATE POLICY worker_attendance_insert_staff
  ON public.worker_attendance FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role])
        AND is_active = true
    )
  );
CREATE POLICY worker_attendance_update_staff
  ON public.worker_attendance FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role])
        AND is_active = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role])
        AND is_active = true
    )
  );
CREATE POLICY worker_attendance_delete_staff
  ON public.worker_attendance FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'SUPERVISOR'::app_role])
        AND is_active = true
    )
  );

-- public.worker_salary_records
DROP POLICY IF EXISTS worker_salary_write_staff ON public.worker_salary_records;
CREATE POLICY worker_salary_insert_staff
  ON public.worker_salary_records FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'ACCOUNTS'::app_role])
        AND is_active = true
    )
  );
CREATE POLICY worker_salary_update_staff
  ON public.worker_salary_records FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'ACCOUNTS'::app_role])
        AND is_active = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'ACCOUNTS'::app_role])
        AND is_active = true
    )
  );
CREATE POLICY worker_salary_delete_staff
  ON public.worker_salary_records FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = (SELECT auth.uid())
        AND role = ANY (ARRAY['ADMIN'::app_role, 'ACCOUNTS'::app_role])
        AND is_active = true
    )
  );
