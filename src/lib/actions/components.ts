"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { requireAuthorizedStaff } from "@/lib/dal/auth";
import {
  bulkComponentsSchema,
  componentInputSchema,
  type ComponentInput,
} from "@/lib/validation/schemas";
import type { ActionResult, ComponentRecord } from "@/types/erp";

function formatComponentDbError(err: { code?: string; message: string }): string {
  if (err.code === "23505") {
    return "Catalog Code or Material/IN Code variant combination already exists.";
  }
  if (err.code === "23503") {
    return "Component is linked to active Purchase Orders. Archive it instead of deleting.";
  }
  return err.message;
}

function buildInspectionParamRows(
  componentId: string,
  params: ComponentInput["inspection_params"]
) {
  const regular = params.filter((p) => !/visual/i.test(p.param_name || ""));
  const visual = params.filter((p) => /visual/i.test(p.param_name || ""));
  return [...regular, ...visual].map((p, i) => ({
    component_id: componentId,
    seq_no: i + 1,
    param_name: p.param_name,
    feature_group: p.feature_group,
    nominal_value: p.nominal_value ?? null,
    tol_plus: p.tol_plus ?? null,
    tol_minus: p.tol_minus ?? null,
    fit_class: p.fit_class || null,
    spec_text: p.spec_text || null,
    instrument_code: p.instrument_code || "VC",
    applies_to_first_piece: p.applies_to_first_piece,
    applies_to_pdi: p.applies_to_pdi,
  }));
}

async function insertSingleComponentTx(
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>,
  input: ComponentInput,
  actorId: string | null
): Promise<ComponentRecord> {
  const { variants, inspection_params, ...master } = input;

  const { data: comp, error: compErr } = await supabase
    .from("components")
    .insert({
      ...master,
      primary_customer_id: master.primary_customer_id || null,
      created_by: actorId,
    })
    .select("*")
    .single();

  if (compErr || !comp) {
    throw new Error(formatComponentDbError(compErr ?? { message: "Component insert failed" }));
  }

  if (variants.length > 0) {
    const { error: varErr } = await supabase.from("component_variants").insert(
      variants.map((v) => ({
        component_id: comp.id,
        variant_label: v.variant_label || `${v.material_grade} / ${v.flange_standard || "Standard"}`,
        material_grade: v.material_grade,
        quality_class: v.quality_class || null,
        in_code: v.in_code || null,
        raw_code: v.raw_code || null,
        pattern_code: v.pattern_code || null,
        flange_standard: v.flange_standard || null,
        hydro_pressure_kgcm2: v.hydro_pressure_kgcm2 ?? null,
        job_work_rate_inr: v.job_work_rate_inr ?? 0,
        is_active: v.is_active,
      }))
    );
    if (varErr) {
      await supabase.from("components").delete().eq("id", comp.id);
      throw new Error(formatComponentDbError(varErr));
    }
  }

  if (inspection_params.length > 0) {
    const { error: pErr } = await supabase
      .from("component_inspection_params")
      .insert(buildInspectionParamRows(comp.id, inspection_params));
    if (pErr) {
      await supabase.from("components").delete().eq("id", comp.id);
      throw new Error(pErr.message);
    }
  }

  return comp as ComponentRecord;
}

function formatComponentZodIssues(issues: { path: PropertyKey[]; message: string }[]): {
  summary: string;
  fieldErrors: Record<string, string[]>;
} {
  const fieldErrors: Record<string, string[]> = {};
  const details: string[] = [];

  for (const issue of issues) {
    const topKey = String(issue.path[0] ?? "general");
    let msg = issue.message;
    if (issue.path.length > 1) {
      const idx = typeof issue.path[1] === "number" ? `#${issue.path[1] + 1}` : String(issue.path[1]);
      const sub = issue.path.slice(2).map(String).join(".");
      const prefix =
        topKey === "variants"
          ? `Variant ${idx}`
          : topKey === "inspection_params"
            ? `Param ${idx}`
            : `${topKey} ${idx}`;
      msg = sub ? `${prefix} (${sub}): ${issue.message}` : `${prefix}: ${issue.message}`;
    } else {
      msg = `${topKey}: ${issue.message}`;
    }
    if (!fieldErrors[topKey]) fieldErrors[topKey] = [];
    fieldErrors[topKey].push(msg);
    if (details.length < 4) details.push(msg);
  }

  return {
    summary:
      details.length > 0
        ? `Please fix highlighted component specification errors: ${details.join(" | ")}`
        : "Please fix highlighted component specification errors.",
    fieldErrors,
  };
}

export async function createComponentAction(
  payload: unknown
): Promise<ActionResult<ComponentRecord>> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Supabase is not configured. Add credentials to .env.local to save catalog items.",
    };
  }

  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff([
      "ADMIN",
      "SUPERVISOR",
      "QA_NDT_ENGINEER",
    ]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = componentInputSchema.safeParse(payload);
  if (!parsed.success) {
    const formatted = formatComponentZodIssues(parsed.error.issues);
    return {
      ok: false,
      error: formatted.summary,
      fieldErrors: formatted.fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  try {
    const created = await insertSingleComponentTx(supabase, parsed.data, actorId);
    updateTag("catalog-components");
    revalidatePath("/dashboard/components");
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/orders");
    return { ok: true, data: created };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function createBulkComponentsAction(
  payload: unknown
): Promise<ActionResult<{ createdCount: number; ids: string[] }>> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Supabase is not configured. Add credentials to .env.local to batch create components.",
    };
  }

  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff([
      "ADMIN",
      "SUPERVISOR",
      "QA_NDT_ENGINEER",
    ]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = bulkComponentsSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "One or more components in the batch have invalid fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const createdIds: string[] = [];
  try {
    for (const item of parsed.data.items) {
      const comp = await insertSingleComponentTx(supabase, item, actorId);
      createdIds.push(comp.id);
    }
    updateTag("catalog-components");
    revalidatePath("/dashboard/components");
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/orders");
    return { ok: true, data: { createdCount: createdIds.length, ids: createdIds } };
  } catch (e) {
    // Clean up partial batch if failure occurred mid-batch
    if (createdIds.length > 0) {
      await supabase.from("components").delete().in("id", createdIds);
    }
    return { ok: false, error: `Batch rolled back: ${(e as Error).message}` };
  }
}

export async function updateComponentAction(
  id: string,
  payload: unknown
): Promise<ActionResult<ComponentRecord>> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Supabase is not configured. Add credentials to .env.local to update catalog items.",
    };
  }

  try {
    await requireAuthorizedStaff(["ADMIN", "SUPERVISOR", "QA_NDT_ENGINEER"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = componentInputSchema.safeParse(payload);
  if (!parsed.success) {
    const formatted = formatComponentZodIssues(parsed.error.issues);
    return {
      ok: false,
      error: formatted.summary,
      fieldErrors: formatted.fieldErrors,
    };
  }

  const { variants, inspection_params, ...master } = parsed.data;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { data: updated, error } = await supabase
    .from("components")
    .update({
      ...master,
      primary_customer_id: master.primary_customer_id || null,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error || !updated) {
    return { ok: false, error: formatComponentDbError(error ?? { message: "Update failed" }) };
  }

  // Replace variants safely
  await supabase.from("component_variants").delete().eq("component_id", id);
  if (variants.length > 0) {
    const { error: vErr } = await supabase.from("component_variants").insert(
      variants.map((v) => ({
        component_id: id,
        variant_label: v.variant_label || `${v.material_grade} / ${v.flange_standard || "Standard"}`,
        material_grade: v.material_grade,
        quality_class: v.quality_class || null,
        in_code: v.in_code || null,
        raw_code: v.raw_code || null,
        pattern_code: v.pattern_code || null,
        flange_standard: v.flange_standard || null,
        hydro_pressure_kgcm2: v.hydro_pressure_kgcm2 ?? null,
        job_work_rate_inr: v.job_work_rate_inr ?? 0,
        is_active: v.is_active,
      }))
    );
    if (vErr) return { ok: false, error: formatComponentDbError(vErr) };
  }

  // Replace inspection parameters safely
  await supabase.from("component_inspection_params").delete().eq("component_id", id);
  if (inspection_params.length > 0) {
    const { error: pErr } = await supabase
      .from("component_inspection_params")
      .insert(buildInspectionParamRows(id, inspection_params));
    if (pErr) return { ok: false, error: pErr.message };
  }

  updateTag("catalog-components");
  revalidatePath("/dashboard/components");
  revalidatePath(`/dashboard/components/${id}`);
  revalidatePath("/dashboard/orders");
  return { ok: true, data: updated as ComponentRecord };
}

export async function deleteComponentAction(id: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }
  try {
    await requireAuthorizedStaff(["ADMIN", "SUPERVISOR"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { error } = await supabase.from("components").delete().eq("id", id);
  if (error) return { ok: false, error: formatComponentDbError(error) };

  updateTag("catalog-components");
  revalidatePath("/dashboard/components");
  revalidatePath("/dashboard/orders");
  return { ok: true };
}
