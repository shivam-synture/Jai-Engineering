import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Customer, CustomerContact } from "@/types/erp";

export const PREVIEW_CUSTOMERS: Customer[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    code: "KSB_GROUP",
    company_name: "M/s K.S.B. Limited",
    short_name: "KSB Ltd.",
    division_name: "Corporate OEM",
    party_type: "DIRECT_CUSTOMER",
    flow_type: "DIRECT",
    parent_company_id: null,
    default_oem_id: null,
    gstin: null,
    pan: null,
    vendor_code: null,
    address_line1: "Mumbai-Pune Road, Pimpri",
    address_line2: null,
    city: "Pune",
    state: "Maharashtra",
    pincode: "411018",
    primary_contact: null,
    contact_phone: null,
    contact_email: null,
    payment_terms: "30 Days",
    color_tag: "blue",
    notes: "Parent OEM entity for Shirwal and Chinchwad divisions",
    is_active: true,
    contacts: [],
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    code: "KSB_SHIRWAL",
    company_name: "M/s K.S.B. Limited - Energy Projects Division",
    short_name: "KSB Shirwal",
    division_name: "Energy Projects Division (EPD)",
    party_type: "CUSTOMER_PLANT",
    flow_type: "DIRECT",
    parent_company_id: "00000000-0000-4000-8000-000000000001",
    default_oem_id: null,
    gstin: null,
    pan: null,
    vendor_code: null,
    address_line1: "Khandala MIDC, Shirwal",
    address_line2: null,
    city: "Shirwal",
    state: "Maharashtra",
    pincode: "412802",
    primary_contact: null,
    contact_phone: null,
    contact_email: null,
    payment_terms: "30 Days",
    color_tag: "indigo",
    notes: "Direct PO-to-Dispatch across all 18 component families",
    is_active: true,
    contacts: [],
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    code: "KSB_CHINCHWAD",
    company_name: "M/s K.S.B. Limited - Power Project Division",
    short_name: "KSB Chinchwad",
    division_name: "Power Project Division (PPD)",
    party_type: "CUSTOMER_PLANT",
    flow_type: "DIRECT",
    parent_company_id: "00000000-0000-4000-8000-000000000001",
    default_oem_id: null,
    gstin: null,
    pan: null,
    vendor_code: null,
    address_line1: "D-II Block, MIDC, Chinchwad",
    address_line2: null,
    city: "Pune",
    state: "Maharashtra",
    pincode: "411019",
    primary_contact: null,
    contact_phone: null,
    contact_email: null,
    payment_terms: "30 Days",
    color_tag: "cyan",
    notes: "Direct POs (Bearing Housing & Suction) + End OEM for JSONS & Maind Flow",
    is_active: true,
    contacts: [],
  },
  {
    id: "00000000-0000-4000-8000-000000000004",
    code: "JSONS",
    company_name: "M/s JSONS Foundry Pvt. Ltd.",
    short_name: "JSONS Foundry",
    division_name: "Foundry Partner (KSB Chinchwad Flow)",
    party_type: "FOUNDRY_INTERMEDIARY",
    flow_type: "FOUNDRY_MEDIATED",
    parent_company_id: null,
    default_oem_id: "00000000-0000-4000-8000-000000000003",
    gstin: null,
    pan: null,
    vendor_code: null,
    address_line1: "G12/1, G13, G2/B, Kupwad Block, MIDC",
    address_line2: null,
    city: "Sangli",
    state: "Maharashtra",
    pincode: "416436",
    primary_contact: null,
    contact_phone: null,
    contact_email: null,
    payment_terms: "30 Days",
    color_tag: "amber",
    notes: "3-Party Dual-Balance flow for HDA 50/65/80/100 Suction & Discharge Casings",
    is_active: true,
    contacts: [],
  },
  {
    id: "00000000-0000-4000-8000-000000000005",
    code: "MAIND_FLOW",
    company_name: "M/s Maind Flow Controls Pvt. Ltd.",
    short_name: "Maind Flow",
    division_name: "Foundry Partner (WL/WK Flow)",
    party_type: "FOUNDRY_INTERMEDIARY",
    flow_type: "FOUNDRY_MEDIATED",
    parent_company_id: null,
    default_oem_id: "00000000-0000-4000-8000-000000000003",
    gstin: null,
    pan: null,
    vendor_code: null,
    address_line1: "MIDC Industrial Area",
    address_line2: null,
    city: "Kolhapur",
    state: "Maharashtra",
    pincode: "416122",
    primary_contact: null,
    contact_phone: null,
    contact_email: null,
    payment_terms: "30 Days",
    color_tag: "orange",
    notes: "Foundry-mediated flow for Discharge Casing WL 80 / WK series",
    is_active: true,
    contacts: [],
  },
];

async function fetchCachedActiveCustomers(): Promise<Customer[]> {
  "use cache";
  cacheTag("customers");
  cacheLife("hours");

  const admin = createSupabaseAdminClient();
  if (!admin) return [];

  const { data, error } = await admin
    .from("customers")
    .select("*, contacts:customer_contacts(*)")
    .eq("is_active", true)
    .order("party_type", { ascending: true })
    .order("short_name", { ascending: true });

  if (error) {
    throw new Error(`Failed to load customers: ${error.message}`);
  }
  return (data ?? []) as Customer[];
}

export async function listCustomers(filters?: {
  query?: string;
  flowType?: string;
  partyType?: string;
  includeInactive?: boolean;
}): Promise<{ customers: Customer[]; source: "supabase" | "preview" }> {
  if (!isSupabaseConfigured()) {
    let rows = [...PREVIEW_CUSTOMERS];
    if (filters?.flowType && filters.flowType !== "ALL") {
      rows = rows.filter((c) => c.flow_type === filters.flowType);
    }
    if (filters?.partyType && filters.partyType !== "ALL") {
      rows = rows.filter((c) => c.party_type === filters.partyType);
    }
    if (filters?.query) {
      const q = filters.query.toLowerCase();
      rows = rows.filter(
        (c) =>
          c.company_name.toLowerCase().includes(q) ||
          c.short_name.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q)
      );
    }
    return { customers: rows, source: "preview" };
  }

  const canUseCache =
    Boolean(createSupabaseAdminClient()) &&
    !filters?.includeInactive &&
    !filters?.query;

  if (canUseCache) {
    let rows = await fetchCachedActiveCustomers();
    if (filters?.flowType && filters.flowType !== "ALL") {
      rows = rows.filter((c) => c.flow_type === filters.flowType);
    }
    if (filters?.partyType && filters.partyType !== "ALL") {
      rows = rows.filter((c) => c.party_type === filters.partyType);
    }
    return { customers: rows, source: "supabase" };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { customers: PREVIEW_CUSTOMERS, source: "preview" };

  let req = supabase
    .from("customers")
    .select("*, contacts:customer_contacts(*)")
    .order("party_type", { ascending: true })
    .order("short_name", { ascending: true });

  if (!filters?.includeInactive) {
    req = req.eq("is_active", true);
  }
  if (filters?.flowType && filters.flowType !== "ALL") {
    req = req.eq("flow_type", filters.flowType);
  }
  if (filters?.partyType && filters.partyType !== "ALL") {
    req = req.eq("party_type", filters.partyType);
  }
  if (filters?.query) {
    const q = filters.query.trim();
    req = req.or(
      `company_name.ilike.%${q}%,short_name.ilike.%${q}%,code.ilike.%${q}%,city.ilike.%${q}%`
    );
  }

  const { data, error } = await req;
  if (error) {
    throw new Error(`Failed to load customers: ${error.message}`);
  }

  return {
    customers: (data ?? []) as Customer[],
    source: "supabase",
  };
}

export async function getCustomerById(
  id: string
): Promise<{ customer: Customer | null; source: "supabase" | "preview" }> {
  if (!isSupabaseConfigured()) {
    const found = PREVIEW_CUSTOMERS.find((c) => c.id === id) ?? null;
    return { customer: found, source: "preview" };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { customer: null, source: "preview" };

  const { data, error } = await supabase
    .from("customers")
    .select("*, contacts:customer_contacts(*)")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return {
    customer: (data as Customer & { contacts?: CustomerContact[] }) ?? null,
    source: "supabase",
  };
}
