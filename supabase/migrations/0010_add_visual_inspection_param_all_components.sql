-- 0010_add_visual_inspection_param_all_components.sql
-- Ensures every component in public.components has a "Visual Inspection" parameter
-- at the end of its inspection parameter sequence.

INSERT INTO public.component_inspection_params (
  component_id,
  seq_no,
  param_name,
  feature_group,
  nominal_value,
  tol_plus,
  tol_minus,
  fit_class,
  spec_text,
  instrument_code,
  applies_to_first_piece,
  applies_to_pdi
)
SELECT
  c.id,
  COALESCE((
    SELECT MAX(p.seq_no) + 1
    FROM public.component_inspection_params p
    WHERE p.component_id = c.id
  ), 1) AS seq_no,
  'Visual Inspection' AS param_name,
  'VISUAL_NDT'::public.param_feature_group AS feature_group,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  'VISUAL' AS instrument_code,
  TRUE,
  TRUE
FROM public.components c
WHERE NOT EXISTS (
  SELECT 1
  FROM public.component_inspection_params p
  WHERE p.component_id = c.id
    AND p.param_name ILIKE '%visual%'
);
