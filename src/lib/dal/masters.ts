import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export interface MasterLookupRow {
  id: string;
  category: string;
  code: string;
  label: string;
  details: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export async function listMasterLookups(opts?: {
  category?: string;
  activeOnly?: boolean;
}): Promise<{ items: MasterLookupRow[]; source: "supabase" | "preview" }> {
  if (!isSupabaseConfigured()) {
    return { items: [], source: "preview" };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { items: [], source: "preview" };
  }

  let query = supabase
    .from("master_lookups")
    .select("*")
    .order("category", { ascending: true })
    .order("sort_order", { ascending: true })
    .order("code", { ascending: true });

  if (opts?.category) {
    query = query.eq("category", opts.category);
  }
  if (opts?.activeOnly) {
    query = query.eq("is_active", true);
  }

  const { data } = await query;
  return {
    items: (data ?? []) as MasterLookupRow[],
    source: "supabase",
  };
}
