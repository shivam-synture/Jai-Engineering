-- ============================================================================
-- Migration 0003: Auth Auto-Profile Trigger, FY Document Sequences & Atomic RPCs
-- ============================================================================

-- 1. Automatically provision public.user_profiles when a user signs up in Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_has_admin BOOLEAN;
    v_role public.app_role;
BEGIN
    SELECT EXISTS (SELECT 1 FROM public.user_profiles WHERE role = 'ADMIN') INTO v_has_admin;
    v_role := CASE WHEN v_has_admin THEN 'OPERATOR'::public.app_role ELSE 'ADMIN'::public.app_role END;

    INSERT INTO public.user_profiles (id, full_name, role, is_active)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', SPLIT_PART(NEW.email, '@', 1)),
        v_role,
        TRUE
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- 2. Concurrency-safe Indian Financial Year document sequence generator
-- Note: Validates caller authentication & active staff inside SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.next_fy_doc_no(
    p_doc_type TEXT,
    p_fy TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_uid UUID;
    v_fy TEXT;
    v_short_yy TEXT;
    v_next INT;
BEGIN
    v_uid := (SELECT auth.uid());
    IF v_uid IS NULL OR NOT (SELECT internal.is_active_staff()) THEN
        RAISE EXCEPTION 'Unauthorized: Active authenticated staff session required.';
    END IF;

    IF p_fy IS NULL OR TRIM(p_fy) = '' THEN
        IF EXTRACT(MONTH FROM CURRENT_DATE) >= 4 THEN
            v_fy := TO_CHAR(CURRENT_DATE, 'YYYY') || '-' || TO_CHAR(CURRENT_DATE + INTERVAL '1 year', 'YY');
            v_short_yy := TO_CHAR(CURRENT_DATE, 'YY');
        ELSE
            v_fy := TO_CHAR(CURRENT_DATE - INTERVAL '1 year', 'YYYY') || '-' || TO_CHAR(CURRENT_DATE, 'YY');
            v_short_yy := TO_CHAR(CURRENT_DATE - INTERVAL '1 year', 'YY');
        END IF;
    ELSE
        v_fy := p_fy;
        v_short_yy := SUBSTRING(p_fy FROM 3 FOR 2);
    END IF;

    INSERT INTO public.document_sequences (doc_type, financial_year, last_number)
    VALUES (p_doc_type, v_fy, 1)
    ON CONFLICT (doc_type, financial_year)
    DO UPDATE SET last_number = public.document_sequences.last_number + 1
    RETURNING last_number INTO v_next;

    CASE p_doc_type
        WHEN 'HYD' THEN RETURN 'JAI/HYD/' || v_fy || '/' || LPAD(v_next::TEXT, 3, '0');
        WHEN 'LPT' THEN RETURN 'JAI/LPT/' || v_fy || '/' || LPAD(v_next::TEXT, 3, '0');
        WHEN 'PDI' THEN RETURN v_fy || '/' || LPAD(v_next::TEXT, 3, '0');
        WHEN 'DC' THEN RETURN v_short_yy || '/' || LPAD(v_next::TEXT, 3, '0');
        WHEN 'NB_DC' THEN RETURN 'NB-' || v_short_yy || '/' || LPAD(v_next::TEXT, 3, '0');
        WHEN 'INPIR' THEN RETURN 'JAI/INPIR/' || LPAD(v_next::TEXT, 3, '0');
        ELSE RETURN p_doc_type || '-' || v_fy || '-' || LPAD(v_next::TEXT, 3, '0');
    END CASE;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.next_fy_doc_no(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.next_fy_doc_no(TEXT, TEXT) TO authenticated, service_role;

-- 3. Atomic Inward Batch + Casting Piece Serialization RPC
CREATE OR REPLACE FUNCTION public.log_inward_batch_with_pieces(
    p_po_line_item_id UUID,
    p_inward_challan_no TEXT,
    p_inward_challan_date DATE,
    p_received_date DATE,
    p_pieces JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_batch_id UUID;
    v_qty INT;
    v_piece JSONB;
BEGIN
    v_qty := COALESCE(jsonb_array_length(p_pieces), 0);
    IF v_qty <= 0 THEN
        RAISE EXCEPTION 'At least one serialized piece is required.';
    END IF;

    INSERT INTO public.inward_batches (
        po_line_item_id, inward_challan_no, inward_challan_date, received_date, received_qty, entered_by
    ) VALUES (
        p_po_line_item_id, p_inward_challan_no, p_inward_challan_date, p_received_date, v_qty, (SELECT auth.uid())
    )
    RETURNING id INTO v_batch_id;

    FOR v_piece IN SELECT * FROM jsonb_array_elements(p_pieces)
    LOOP
        INSERT INTO public.casting_pieces (
            inward_batch_id,
            po_line_item_id,
            jai_serial_no,
            heat_no,
            rt_no,
            raw_code_actual,
            pattern_code_actual,
            flange_standard_actual,
            flange_confirmed,
            current_status
        ) VALUES (
            v_batch_id,
            p_po_line_item_id,
            COALESCE(v_piece->>'jai_serial_no', 'JAI/001'),
            COALESCE(v_piece->>'heat_no', 'UNASSIGNED'),
            NULLIF(v_piece->>'rt_no', ''),
            NULLIF(v_piece->>'raw_code_actual', ''),
            NULLIF(v_piece->>'pattern_code_actual', ''),
            NULLIF(v_piece->>'flange_standard_actual', ''),
            COALESCE((v_piece->>'flange_confirmed')::BOOLEAN, TRUE),
            CASE
                WHEN COALESCE((v_piece->>'flange_confirmed')::BOOLEAN, TRUE) = FALSE THEN 'FLANGE_HOLD'::public.piece_status
                ELSE 'RECEIVED'::public.piece_status
            END
        );
    END LOOP;

    RETURN v_batch_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.log_inward_batch_with_pieces(UUID, TEXT, DATE, DATE, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_inward_batch_with_pieces(UUID, TEXT, DATE, DATE, JSONB) TO authenticated, service_role;
