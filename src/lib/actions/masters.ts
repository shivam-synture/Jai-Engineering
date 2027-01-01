"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { requireAuthorizedStaff } from "@/lib/dal/auth";
import { masterLookupInputSchema } from "@/lib/validation/schemas";
import type { ActionResult } from "@/types/erp";

function revalidateMasterPaths() {
  updateTag("master-lookups");
  revalidatePath("/dashboard/masters");
  revalidatePath("/dashboard/components");
  revalidatePath("/dashboard/production");
  revalidatePath("/dashboard/orders");
}

export async function createMasterLookupAction(
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }

  try {
    await requireAuthorizedStaff(["ADMIN", "SUPERVISOR"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = masterLookupInputSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { data, error } = await supabase
    .from("master_lookups")
    .insert({
      category: d.category,
      code: d.code,
      label: d.label,
      details: d.details || null,
      sort_order: d.sort_order,
      is_active: d.is_active,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, error: error?.message ?? "Failed to create master item." };
  }

  revalidateMasterPaths();
  return { ok: true, data: { id: data.id } };
}

export async function updateMasterLookupAction(
  id: string,
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }

  try {
    await requireAuthorizedStaff(["ADMIN", "SUPERVISOR"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = masterLookupInputSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { error } = await supabase
    .from("master_lookups")
    .update({
      category: d.category,
      code: d.code,
      label: d.label,
      details: d.details || null,
      sort_order: d.sort_order,
      is_active: d.is_active,
    })
    .eq("id", id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidateMasterPaths();
  return { ok: true, data: { id } };
}

export async function deleteMasterLookupAction(id: string): Promise<ActionResult> {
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

  const { error } = await supabase.from("master_lookups").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };

  revalidateMasterPaths();
  return { ok: true };
}
