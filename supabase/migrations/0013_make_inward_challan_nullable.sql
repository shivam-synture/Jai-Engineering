-- 0013_make_inward_challan_nullable.sql
-- Makes inward_challan_no and inward_challan_date optional (nullable) on inward_batches
-- since Log Inward no longer requires entering Inward Challan No. or Inward Challan Date.

ALTER TABLE public.inward_batches
  ALTER COLUMN inward_challan_no DROP NOT NULL,
  ALTER COLUMN inward_challan_date DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.log_inward_batch_with_pieces(
    p_po_line_item_id uuid,
    p_inward_challan_no text DEFAULT NULL,
    p_inward_challan_date date DEFAULT NULL,
    p_received_date date DEFAULT CURRENT_DATE,
    p_pieces jsonb DEFAULT '[]'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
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
    )
    VALUES (
        p_po_line_item_id, NULLIF(btrim(p_inward_challan_no), ''), p_inward_challan_date, p_received_date, v_qty, (SELECT auth.uid())
    )
    RETURNING id INTO v_batch_id;
    FOR v_piece IN SELECT * FROM jsonb_array_elements(p_pieces) LOOP
        INSERT INTO public.casting_pieces (
            inward_batch_id, po_line_item_id, jai_serial_no, heat_no, rt_no,
            raw_code_actual, pattern_code_actual, flange_standard_actual, flange_confirmed, current_status
        )
        VALUES (
            v_batch_id, p_po_line_item_id,
            COALESCE(v_piece->>'jai_serial_no', 'JAI/001'), COALESCE(v_piece->>'heat_no', 'UNASSIGNED'),
            NULLIF(v_piece->>'rt_no', ''), NULLIF(v_piece->>'raw_code_actual', ''), NULLIF(v_piece->>'pattern_code_actual', ''),
            NULLIF(v_piece->>'flange_standard_actual', ''), COALESCE((v_piece->>'flange_confirmed')::BOOLEAN, TRUE),
            CASE WHEN COALESCE((v_piece->>'flange_confirmed')::BOOLEAN, TRUE) = FALSE THEN 'FLANGE_HOLD'::public.piece_status ELSE 'RECEIVED'::public.piece_status END
        );
    END LOOP;
    RETURN v_batch_id;
END;
$function$;
