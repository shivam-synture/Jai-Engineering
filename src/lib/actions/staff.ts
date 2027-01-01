"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAuthorizedStaff } from "@/lib/dal/auth";

export type StaffActionResult = { ok: true } | { ok: false; error: string };

const updateStaffSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum([
    "ADMIN",
    "SUPERVISOR",
    "QA_NDT_ENGINEER",
    "STORE_DISPATCH",
    "OPERATOR",
    "ACCOUNTS",
  ]),
  isActive: z.boolean(),
});

export async function updateStaffRoleAction(
  input: z.infer<typeof updateStaffSchema>
): Promise<StaffActionResult> {
  try {
    const viewer = await requireAuthorizedStaff(["ADMIN"]);
    const parsed = updateStaffSchema.parse(input);

    if (parsed.userId === viewer.userId && (!parsed.isActive || parsed.role !== "ADMIN")) {
      return {
        ok: false,
        error: "You cannot remove your own ADMIN role or deactivate your own active session.",
      };
    }

    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return { ok: false, error: "Supabase is not configured." };
    }

    const { error } = await supabase
      .from("user_profiles")
      .update({ role: parsed.role, is_active: parsed.isActive })
      .eq("id", parsed.userId);

    if (error) {
      return { ok: false, error: error.message };
    }

    updateTag("staff-profiles");
    updateTag(`staff-profile:${parsed.userId}`);
    revalidatePath("/login");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to update staff role.",
    };
  }
}
