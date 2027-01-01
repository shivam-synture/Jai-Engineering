import "server-only";
import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { AppRole, ViewerContext } from "@/types/erp";

async function getCachedProfileById(userId: string): Promise<{
  full_name: string | null;
  role: AppRole;
  is_active: boolean;
} | null> {
  "use cache";
  cacheTag("staff-profiles", `staff-profile:${userId}`);
  cacheLife("minutes");

  const admin = createSupabaseAdminClient();
  if (!admin) return null;

  const { data } = await admin
    .from("user_profiles")
    .select("full_name, role, is_active")
    .eq("id", userId)
    .maybeSingle();

  return data as { full_name: string | null; role: AppRole; is_active: boolean } | null;
}

export const getViewerContext = cache(async (): Promise<ViewerContext> => {
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      authenticated: false,
      userId: null,
      email: null,
      fullName: "Setup Required",
      role: "ADMIN",
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      configured: false,
      authenticated: false,
      userId: null,
      email: null,
      fullName: "Setup Required",
      role: "ADMIN",
    };
  }

  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  const userId = claims?.sub ?? null;

  if (!userId) {
    return {
      configured: true,
      authenticated: false,
      userId: null,
      email: null,
      fullName: "Guest",
      role: "OPERATOR",
    };
  }

  const email = typeof claims?.email === "string" ? claims.email : null;
  const hasAdmin = Boolean(createSupabaseAdminClient());
  const profile = hasAdmin
    ? await getCachedProfileById(userId)
    : ((
        await supabase
          .from("user_profiles")
          .select("full_name, role, is_active")
          .eq("id", userId)
          .maybeSingle()
      ).data as { full_name: string | null; role: AppRole; is_active: boolean } | null);

  if (profile && profile.is_active === false) {
    return {
      configured: true,
      authenticated: false,
      userId: null,
      email: null,
      fullName: "Inactive Account",
      role: "OPERATOR",
    };
  }

  return {
    configured: true,
    authenticated: true,
    userId,
    email,
    fullName: profile?.full_name ?? email ?? "Staff User",
    role: (profile?.role as AppRole) ?? "OPERATOR",
  };
});

export async function requireAuthorizedStaff(allowedRoles: AppRole[]): Promise<ViewerContext> {
  const viewer = await getViewerContext();
  if (!viewer.configured) {
    throw new Error("Supabase environment variables are not configured in .env.local.");
  }
  if (!viewer.authenticated) {
    throw new Error("Authentication required. Please sign in first.");
  }
  if (!allowedRoles.includes(viewer.role)) {
    throw new Error(`Permission denied for role ${viewer.role}.`);
  }
  return viewer;
}

export interface StaffProfileRow {
  id: string;
  full_name: string;
  employee_code: string | null;
  role: AppRole;
  is_active: boolean;
  created_at: string;
}

export async function listStaffProfiles(): Promise<StaffProfileRow[]> {
  const viewer = await getViewerContext();
  if (!viewer.configured || !viewer.authenticated || viewer.role !== "ADMIN") {
    return [];
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("user_profiles")
    .select("id, full_name, employee_code, role, is_active, created_at")
    .order("created_at", { ascending: true });

  return (data ?? []) as StaffProfileRow[];
}
