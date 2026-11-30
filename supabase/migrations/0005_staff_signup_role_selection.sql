-- 0005_staff_signup_role_selection.sql
-- Allows staff to choose an operational role during Register Staff signup
-- (SUPERVISOR, QA_NDT_ENGINEER, STORE_DISPATCH, OPERATOR, ACCOUNTS).
-- First registered user is still automatically promoted to ADMIN;
-- subsequent ADMIN promotions are performed by an existing ADMIN via RLS.

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_has_admin BOOLEAN;
    v_requested TEXT;
    v_role public.app_role;
BEGIN
    SELECT EXISTS (SELECT 1 FROM public.user_profiles WHERE role = 'ADMIN') INTO v_has_admin;
    v_requested := UPPER(TRIM(COALESCE(NEW.raw_user_meta_data->>'requested_role', '')));

    IF NOT v_has_admin THEN
        v_role := 'ADMIN'::public.app_role;
    ELSIF v_requested IN ('SUPERVISOR', 'QA_NDT_ENGINEER', 'STORE_DISPATCH', 'OPERATOR', 'ACCOUNTS') THEN
        v_role := v_requested::public.app_role;
    ELSE
        v_role := 'OPERATOR'::public.app_role;
    END IF;

    INSERT INTO public.user_profiles (id, full_name, role, is_active)
    VALUES (
        NEW.id,
        COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), SPLIT_PART(NEW.email, '@', 1)),
        v_role,
        TRUE
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
