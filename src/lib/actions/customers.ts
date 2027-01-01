"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { requireAuthorizedStaff } from "@/lib/dal/auth";
import { customerInputSchema } from "@/lib/validation/schemas";
import type { ActionResult, Customer } from "@/types/erp";

function formatDbError(err: { code?: string; message: string }): string {
  if (err.code === "23505") {
    return "A customer with this unique Customer Code already exists.";
  }
  if (err.code === "23503") {
    return "This customer is referenced by existing Purchase Orders or Components and cannot be deleted. Archive/Deactivate it instead.";
  }
  return err.message;
}

export async function createCustomerAction(
  payload: unknown
): Promise<ActionResult<Customer>> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Supabase is not configured. Add credentials to .env.local to save changes.",
    };
  }

  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff(["ADMIN", "SUPERVISOR", "ACCOUNTS"]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = customerInputSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted validation errors.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { contacts, ...fields } = parsed.data;
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return { ok: false, error: "Supabase client unavailable." };

    const { data: created, error } = await supabase
      .from("customers")
      .insert({
        ...fields,
        parent_company_id: fields.parent_company_id || null,
        default_oem_id: fields.default_oem_id || null,
        contact_email: fields.contact_email || null,
        created_by: actorId,
      })
      .select("*")
      .single();

    if (error || !created) {
      return { ok: false, error: formatDbError(error ?? { message: "Insert failed" }) };
    }

    if (contacts && contacts.length > 0) {
      const { error: contactErr } = await supabase.from("customer_contacts").insert(
        contacts.map((c) => ({
          customer_id: created.id,
          contact_name: c.contact_name,
          department: c.department,
          designation: c.designation || null,
          phone: c.phone || null,
          email: c.email || null,
          is_primary: c.is_primary,
        }))
      );
      if (contactErr) {
        return { ok: false, error: `Customer created, but contacts failed: ${contactErr.message}` };
      }
    }

    updateTag("customers");
    revalidatePath("/dashboard/customers");
    revalidatePath("/dashboard");
    return { ok: true, data: created as Customer };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Unexpected server error while creating customer.",
    };
  }
}

export async function updateCustomerAction(
  id: string,
  payload: unknown
): Promise<ActionResult<Customer>> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Supabase is not configured. Add credentials to .env.local to save changes.",
    };
  }

  try {
    await requireAuthorizedStaff(["ADMIN", "SUPERVISOR", "ACCOUNTS"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = customerInputSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted validation errors.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { contacts, ...fields } = parsed.data;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { data: updated, error } = await supabase
    .from("customers")
    .update({
      ...fields,
      parent_company_id: fields.parent_company_id || null,
      default_oem_id: fields.default_oem_id || null,
      contact_email: fields.contact_email || null,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error || !updated) {
    return { ok: false, error: formatDbError(error ?? { message: "Update failed" }) };
  }

  if (contacts) {
    await supabase.from("customer_contacts").delete().eq("customer_id", id);
    if (contacts.length > 0) {
      const { error: cErr } = await supabase.from("customer_contacts").insert(
        contacts.map((c) => ({
          customer_id: id,
          contact_name: c.contact_name,
          department: c.department,
          designation: c.designation || null,
          phone: c.phone || null,
          email: c.email || null,
          is_primary: c.is_primary,
        }))
      );
      if (cErr) return { ok: false, error: cErr.message };
    }
  }

  updateTag("customers");
  revalidatePath("/dashboard/customers");
  revalidatePath(`/dashboard/customers/${id}`);
  revalidatePath("/dashboard");
  return { ok: true, data: updated as Customer };
}

export async function toggleCustomerActiveAction(
  id: string,
  nextState: boolean
): Promise<ActionResult> {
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

  const { error } = await supabase
    .from("customers")
    .update({ is_active: nextState })
    .eq("id", id);

  if (error) return { ok: false, error: formatDbError(error) };

  updateTag("customers");
  revalidatePath("/dashboard/customers");
  return { ok: true };
}

export async function deleteCustomerAction(id: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }
  try {
    await requireAuthorizedStaff(["ADMIN"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { error } = await supabase.from("customers").delete().eq("id", id);
  if (error) return { ok: false, error: formatDbError(error) };

  updateTag("customers");
  revalidatePath("/dashboard/customers");
  return { ok: true };
}
