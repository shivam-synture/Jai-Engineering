import "server-only";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { AppRole, ViewerContext } from "@/types/erp";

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

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      configured: true,
      authenticated: false,
      userId: null,
      email: null,
      fullName: "Guest",
      role: "OPERATOR",
    };
  }

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("full_name, role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  return {
    configured: true,
    authenticated: true,
    userId: user.id,
    email: user.email ?? null,
    fullName: profile?.full_name ?? user.email ?? "Staff User",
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
