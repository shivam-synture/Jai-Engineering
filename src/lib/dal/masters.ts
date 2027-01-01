import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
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

async function fetchCachedMasterLookups(): Promise<MasterLookupRow[]> {
  "use cache";
  cacheTag("master-lookups");
  cacheLife("hours");

  const admin = createSupabaseAdminClient();
  if (!admin) return [];

  const { data } = await admin
    .from("master_lookups")
    .select("*")
    .order("category", { ascending: true })
    .order("sort_order", { ascending: true })
    .order("code", { ascending: true });

  return (data ?? []) as MasterLookupRow[];
}

export async function listMasterLookups(opts?: {
  category?: string;
  activeOnly?: boolean;
}): Promise<{ items: MasterLookupRow[]; source: "supabase" | "preview" }> {
  if (!isSupabaseConfigured()) {
    return { items: [], source: "preview" };
  }

  if (createSupabaseAdminClient()) {
    let items = await fetchCachedMasterLookups();
    if (opts?.category) {
      items = items.filter((r) => r.category === opts.category);
    }
    if (opts?.activeOnly) {
      items = items.filter((r) => r.is_active);
    }
    return { items, source: "supabase" };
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
