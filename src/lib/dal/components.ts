import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import previewCatalogRaw from "@/lib/seed/pdi-preview.json";
import type { ComponentCategory, ComponentRecord } from "@/types/erp";

export const DEFAULT_CATEGORIES: ComponentCategory[] = [
  { id: 1, code: "SUCTION_CASING", name: "Suction Casing", default_pdi_format: "JAI/IR/021", is_pressure_part: true, supports_wr: false, supports_throttle: false, supports_conn_drilling: false, supports_stage_exe: false, sort_order: 10 },
  { id: 2, code: "DISCHARGE_CASING", name: "Discharge Casing", default_pdi_format: "JAI/IR/016", is_pressure_part: true, supports_wr: false, supports_throttle: false, supports_conn_drilling: false, supports_stage_exe: false, sort_order: 20 },
  { id: 3, code: "VOLUTE_CASING", name: "Volute Casing", default_pdi_format: "JAI/IR/049", is_pressure_part: true, supports_wr: true, supports_throttle: true, supports_conn_drilling: true, supports_stage_exe: false, sort_order: 30 },
  { id: 4, code: "STAGE_CASING", name: "Stage Casing", default_pdi_format: "JAI/TE/003", is_pressure_part: false, supports_wr: false, supports_throttle: false, supports_conn_drilling: false, supports_stage_exe: true, sort_order: 40 },
  { id: 5, code: "BEARING_HOUSING", name: "Bearing Housing", default_pdi_format: "JAI/IR/004", is_pressure_part: false, supports_wr: false, supports_throttle: false, supports_conn_drilling: false, supports_stage_exe: false, sort_order: 50 },
  { id: 6, code: "BEARING_BRACKET", name: "Bearing Bracket", default_pdi_format: "JAI/IR/058", is_pressure_part: false, supports_wr: false, supports_throttle: false, supports_conn_drilling: false, supports_stage_exe: false, sort_order: 60 },
  { id: 7, code: "BEARING_END_COVER", name: "Bearing End Cover", default_pdi_format: "JAI/IR/001", is_pressure_part: false, supports_wr: false, supports_throttle: false, supports_conn_drilling: false, supports_stage_exe: false, sort_order: 70 },
  { id: 8, code: "THRUST_BRG_HSG", name: "Thrust Bearing Housing", default_pdi_format: "JAI/IR/027", is_pressure_part: false, supports_wr: false, supports_throttle: false, supports_conn_drilling: false, supports_stage_exe: false, sort_order: 80 },
  { id: 9, code: "CASING_COVER", name: "Casing Cover", default_pdi_format: "JAI/IR/048", is_pressure_part: true, supports_wr: true, supports_throttle: true, supports_conn_drilling: false, supports_stage_exe: false, sort_order: 90 },
  { id: 10, code: "DIFFUSER_PLATE", name: "Diffuser Plate", default_pdi_format: "JAI/IR/056", is_pressure_part: false, supports_wr: false, supports_throttle: false, supports_conn_drilling: false, supports_stage_exe: false, sort_order: 100 },
  { id: 11, code: "GUIDE_CASING", name: "Guide Casing", default_pdi_format: "JAI/IR/025", is_pressure_part: false, supports_wr: false, supports_throttle: false, supports_conn_drilling: false, supports_stage_exe: false, sort_order: 110 },
  { id: 12, code: "PUMP_FOOT", name: "Pump Foot", default_pdi_format: "JAI/IR/002", is_pressure_part: false, supports_wr: false, supports_throttle: false, supports_conn_drilling: false, supports_stage_exe: false, sort_order: 120 },
];

const PREVIEW_COMPONENTS = previewCatalogRaw as unknown as ComponentRecord[];

async function fetchCachedCategories(): Promise<ComponentCategory[]> {
  "use cache";
  cacheTag("catalog-categories", "catalog-components");
  cacheLife("days");

  const admin = createSupabaseAdminClient();
  if (!admin) return DEFAULT_CATEGORIES;

  const { data, error } = await admin
    .from("component_categories")
    .select("*")
    .order("sort_order", { ascending: true });

  if (error || !data?.length) return DEFAULT_CATEGORIES;
  return data as ComponentCategory[];
}

export async function listComponentCategories(): Promise<ComponentCategory[]> {
  if (!isSupabaseConfigured()) {
    return DEFAULT_CATEGORIES;
  }
  if (createSupabaseAdminClient()) {
    return fetchCachedCategories();
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return DEFAULT_CATEGORIES;

  const { data, error } = await supabase
    .from("component_categories")
    .select("*")
    .order("sort_order", { ascending: true });

  if (error || !data?.length) return DEFAULT_CATEGORIES;
  return data as ComponentCategory[];
}

async function fetchCachedSeriesList(): Promise<string[]> {
  "use cache";
  cacheTag("catalog-components");
  cacheLife("hours");

  const admin = createSupabaseAdminClient();
  if (!admin) return [];

  const { data } = await admin
    .from("components")
    .select("pump_series")
    .eq("is_active", true);

  return Array.from(
    new Set((data ?? []).map((r) => r.pump_series as string))
  ).sort();
}

export async function listComponents(filters?: {
  query?: string;
  categoryId?: number;
  series?: string;
  material?: string;
  onlyHydro?: boolean;
  page?: number;
  pageSize?: number;
}): Promise<{
  items: ComponentRecord[];
  total: number;
  categories: ComponentCategory[];
  seriesList: string[];
  source: "supabase" | "preview";
}> {
  const categories = await listComponentCategories();
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const page = Math.max(1, filters?.page ?? 1);
  const pageSize = Math.min(100, Math.max(10, filters?.pageSize ?? 24));

  if (!isSupabaseConfigured()) {
    let list = PREVIEW_COMPONENTS.map((item) => ({
      ...item,
      category: catMap.get(item.category_id),
    }));

    if (filters?.categoryId) {
      list = list.filter((i) => i.category_id === filters.categoryId);
    }
    if (filters?.series && filters.series !== "ALL") {
      list = list.filter((i) => i.pump_series === filters.series);
    }
    if (filters?.onlyHydro) {
      list = list.filter((i) => i.requires_hydro);
    }
    if (filters?.material && filters.material !== "ALL") {
      const m = filters.material.toUpperCase();
      list = list.filter((i) =>
        i.variants?.some((v) => v.material_grade.toUpperCase().includes(m))
      );
    }
    if (filters?.query) {
      const q = filters.query.toLowerCase();
      list = list.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.catalog_code.toLowerCase().includes(q) ||
          i.base_drawing_no.toLowerCase().includes(q) ||
          i.size_label.toLowerCase().includes(q) ||
          i.pdi_format_code.toLowerCase().includes(q) ||
          (i.variants ?? []).some((v) =>
            (v.in_code ?? "").toLowerCase().includes(q) ||
            v.material_grade.toLowerCase().includes(q)
          )
      );
    }

    const seriesList = Array.from(new Set(PREVIEW_COMPONENTS.map((c) => c.pump_series))).sort();
    const start = (page - 1) * pageSize;
    return {
      items: list.slice(start, start + pageSize),
      total: list.length,
      categories,
      seriesList,
      source: "preview",
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      items: [],
      total: 0,
      categories,
      seriesList: [],
      source: "preview",
    };
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let req = supabase
    .from("components")
    .select(
      "*, category:component_categories(*), variants:component_variants(*), inspection_params:component_inspection_params(*)",
      { count: "exact" }
    )
    .eq("is_active", true)
    .order("pump_series", { ascending: true })
    .order("name", { ascending: true })
    .range(from, to);

  if (filters?.categoryId) {
    req = req.eq("category_id", filters.categoryId);
  }
  if (filters?.series && filters.series !== "ALL") {
    req = req.eq("pump_series", filters.series);
  }
  if (filters?.onlyHydro) {
    req = req.eq("requires_hydro", true);
  }
  if (filters?.query) {
    const q = filters.query.replace(/[(),]/g, " ").trim();
    if (q) {
      const { data: varMatches } = await supabase
        .from("component_variants")
        .select("component_id")
        .or(`in_code.ilike.%${q}%,raw_code.ilike.%${q}%,material_grade.ilike.%${q}%`)
        .limit(100);
      const matchedCompIds = Array.from(
        new Set(
          (varMatches ?? [])
            .map((v) => v.component_id as string)
            .filter(Boolean)
        )
      );
      const textOr = `name.ilike.%${q}%,catalog_code.ilike.%${q}%,base_drawing_no.ilike.%${q}%,size_label.ilike.%${q}%,pdi_format_code.ilike.%${q}%`;
      req = req.or(
        matchedCompIds.length > 0
          ? `${textOr},id.in.(${matchedCompIds.join(",")})`
          : textOr
      );
    }
  }

  const seriesPromise = createSupabaseAdminClient()
    ? fetchCachedSeriesList()
    : supabase
        .from("components")
        .select("pump_series")
        .eq("is_active", true)
        .then(({ data: sr }) =>
          Array.from(new Set((sr ?? []).map((r) => r.pump_series as string))).sort()
        );

  const [{ data, count, error }, seriesList] = await Promise.all([req, seriesPromise]);
  if (error) throw new Error(`Failed to load component catalog: ${error.message}`);

  return {
    items: (data ?? []) as ComponentRecord[],
    total: count ?? 0,
    categories,
    seriesList,
    source: "supabase",
  };
}

async function fetchCachedComponentsForSelection(): Promise<ComponentRecord[]> {
  "use cache";
  cacheTag("catalog-components");
  cacheLife("hours");

  const admin = createSupabaseAdminClient();
  if (!admin) return [];

  const all: ComponentRecord[] = [];
  const chunkSize = 500;
  let from = 0;

  while (true) {
    const { data, error } = await admin
      .from("components")
      .select("*, category:component_categories(*), variants:component_variants(*)")
      .eq("is_active", true)
      .order("name", { ascending: true })
      .order("size_label", { ascending: true })
      .range(from, from + chunkSize - 1);

    if (error) {
      throw new Error(`Failed to load component selection list: ${error.message}`);
    }

    const batch = (data ?? []) as ComponentRecord[];
    all.push(...batch);
    if (batch.length < chunkSize) break;
    from += chunkSize;
  }

  return all;
}

export async function listAllComponentsForSelection(): Promise<ComponentRecord[]> {
  if (!isSupabaseConfigured()) {
    const categories = await listComponentCategories();
    const catMap = new Map(categories.map((c) => [c.id, c]));
    return PREVIEW_COMPONENTS.map((item) => ({
      ...item,
      category: catMap.get(item.category_id),
    }));
  }

  if (createSupabaseAdminClient()) {
    return fetchCachedComponentsForSelection();
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const all: ComponentRecord[] = [];
  const chunkSize = 500;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("components")
      .select("*, category:component_categories(*), variants:component_variants(*)")
      .eq("is_active", true)
      .order("name", { ascending: true })
      .order("size_label", { ascending: true })
      .range(from, from + chunkSize - 1);

    if (error) {
      throw new Error(`Failed to load component selection list: ${error.message}`);
    }

    const batch = (data ?? []) as ComponentRecord[];
    all.push(...batch);
    if (batch.length < chunkSize) break;
    from += chunkSize;
  }

  return all;
}

export async function getComponentById(
  id: string
): Promise<{ component: ComponentRecord | null; source: "supabase" | "preview" }> {
  if (!isSupabaseConfigured()) {
    const categories = await listComponentCategories();
    const catMap = new Map(categories.map((c) => [c.id, c]));
    const found = PREVIEW_COMPONENTS.find((c) => c.id === id) ?? null;
    return {
      component: found ? { ...found, category: catMap.get(found.category_id) } : null,
      source: "preview",
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { component: null, source: "preview" };

  const { data, error } = await supabase
    .from("components")
    .select(
      "*, category:component_categories(*), variants:component_variants(*), inspection_params:component_inspection_params(*)"
    )
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (data && Array.isArray(data.inspection_params)) {
    data.inspection_params.sort((a: { seq_no: number }, b: { seq_no: number }) => a.seq_no - b.seq_no);
  }
  return {
    component: (data as ComponentRecord) ?? null,
    source: "supabase",
  };
}
