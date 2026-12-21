"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { updateStaffRoleAction } from "@/lib/actions/staff";
import type { AppRole } from "@/types/erp";
import type { StaffProfileRow } from "@/lib/dal/auth";
import { Check, Eye, EyeOff, HomeIcon, KeyRound, LogOut, ShieldCheck, UserPlus, Users } from "lucide-react";

const SIGNUP_ROLES: { value: Exclude<AppRole, "ADMIN">; label: string; summary: string }[] = [
  {
    value: "OPERATOR",
    label: "OPERATOR — Shop-Floor CNC / VMC",
    summary: "View assigned jobs, log piece machining & rework progress.",
  },
  {
    value: "SUPERVISOR",
    label: "SUPERVISOR — Production & PO Planning",
    summary: "Manage Customers, PDI Catalog, POs, Inward & Machining schedules.",
  },
  {
    value: "QA_NDT_ENGINEER",
    label: "QA_NDT_ENGINEER — Quality, Hydro, LPT & Calibration",
    summary: "Run INPIR / PDI inspection matrices, Hydro/LPT certificates & gauge calibration.",
  },
  {
    value: "STORE_DISPATCH",
    label: "STORE_DISPATCH — Inward & Delivery Challans",
    summary: "Log Foundry/KSB inward batches, WR/Throttle kits & Delivery Challans.",
  },
  {
    value: "ACCOUNTS",
    label: "ACCOUNTS — Billing & Challan Reconciliation",
    summary: "Review PO dual-balances, WIP valuations & billable Delivery Challans.",
  },
];

const ALL_ROLES: AppRole[] = [
  "ADMIN",
  "SUPERVISOR",
  "QA_NDT_ENGINEER",
  "STORE_DISPATCH",
  "OPERATOR",
  "ACCOUNTS",
];

export function LoginClient({
  configured,
  currentUserId,
  currentEmail,
  currentRole,
  staffList,
}: {
  configured: boolean;
  currentUserId: string | null;
  currentEmail: string | null;
  currentRole: AppRole | null;
  staffList: StaffProfileRow[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [selectedRole, setSelectedRole] = useState<Exclude<AppRole, "ADMIN">>("OPERATOR");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [roleDrafts, setRoleDrafts] = useState<Record<string, { role: AppRole; isActive: boolean }>>(
    () =>
      Object.fromEntries(
        staffList.map((s) => [s.id, { role: s.role, isActive: s.is_active }])
      )
  );
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [adminBanner, setAdminBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!configured) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
        Supabase Auth is disabled until{" "}
        <code className="font-mono bg-amber-100 px-1 rounded">.env.local</code> is configured with
        your Supabase Project URL and Anon Key.
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError("Supabase client unavailable.");
      setLoading(false);
      return;
    }

    if (mode === "signin") {
      const { error: err } = await supabase.auth.signInWithPassword({ email, password });
      if (err) {
        setError(err.message);
      } else {
        const nextPath = searchParams.get("next");
        const safeNext =
          nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
            ? nextPath
            : "/dashboard";
        router.push(safeNext);
        router.refresh();
      }
    } else {
      const { error: err } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            requested_role: selectedRole,
          },
        },
      });
      if (err) {
        setError(err.message);
      } else {
        setMessage(
          `Staff account created with requested role ${selectedRole} (Note: the very first account in a fresh database automatically receives ADMIN). If email confirmation is enabled in Supabase, confirm your email then sign in.`
        );
        setMode("signin");
      }
    }
    setLoading(false);
  }

  async function handleSignOut() {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  async function handleDashboardRoute() {
    router.push("/dashboard");
    router.refresh();
  }

  function handleSaveStaffRole(userId: string) {
    const draft = roleDrafts[userId];
    if (!draft) return;
    setSavingUserId(userId);
    setAdminBanner(null);
    startTransition(async () => {
      const res = await updateStaffRoleAction({
        userId,
        role: draft.role,
        isActive: draft.isActive,
      });
      setSavingUserId(null);
      if (res.ok) {
        setAdminBanner({ ok: true, text: "Staff role updated." });
        router.refresh();
      } else {
        setAdminBanner({ ok: false, text: res.error });
      }
    });
  }

  if (currentEmail) {
    return (
      <div className="space-y-6">
        <div className="rounded-lg bg-white border border-slate-200 p-6 max-w-md space-y-4">
          <div className="text-sm font-semibold text-slate-900">Signed In Staff Session</div>
          <div className="text-sm text-slate-600 space-y-1">
            <div>
              Email: <span className="font-mono text-slate-900">{currentEmail}</span>
            </div>
            <div>
              Role:{" "}
              <span className="inline-flex rounded bg-blue-50 border border-blue-200 px-2 py-0.5 text-xs font-semibold text-blue-800">
                {currentRole}
              </span>
            </div>
          </div>
          <button
            onClick={handleDashboardRoute}
            className="inline-flex items-center gap-2 mr-4 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <HomeIcon className="h-4 w-4" />
            Dashbaord
          </button>
          <button
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>

        {currentRole === "ADMIN" && (
          <div className="rounded-lg bg-white border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Users className="h-4 w-4 text-blue-600" />
                  Staff &amp; Role Management (Admin)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Promote a user to ADMIN, assign operational roles, or deactivate a staff account.
                </p>
              </div>
            </div>

            {adminBanner && (
              <div
                className={`rounded-md border px-3 py-2 text-xs ${adminBanner.ok
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-800"
                  }`}
              >
                {adminBanner.text}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                    <th className="py-2 pr-4 font-medium">Staff Name</th>
                    <th className="py-2 pr-4 font-medium">Assigned Role</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staffList.map((member) => {
                    const draft = roleDrafts[member.id] ?? {
                      role: member.role,
                      isActive: member.is_active,
                    };
                    const isSelf = member.id === currentUserId;
                    const changed =
                      draft.role !== member.role || draft.isActive !== member.is_active;

                    return (
                      <tr key={member.id}>
                        <td className="py-2.5 pr-4">
                          <div className="font-medium text-slate-900">
                            {member.full_name}
                            {isSelf && (
                              <span className="ml-2 text-[11px] font-normal text-slate-400">
                                (You)
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 pr-4">
                          <select
                            disabled={isSelf || isPending}
                            value={draft.role}
                            onChange={(e) =>
                              setRoleDrafts((prev) => ({
                                ...prev,
                                [member.id]: {
                                  ...draft,
                                  role: e.target.value as AppRole,
                                },
                              }))
                            }
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 disabled:bg-slate-100 disabled:text-slate-500"
                          >
                            {ALL_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 pr-4">
                          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                            <input
                              type="checkbox"
                              disabled={isSelf || isPending}
                              checked={draft.isActive}
                              onChange={(e) =>
                                setRoleDrafts((prev) => ({
                                  ...prev,
                                  [member.id]: {
                                    ...draft,
                                    isActive: e.target.checked,
                                  },
                                }))
                              }
                              className="rounded border-slate-300"
                            />
                            {draft.isActive ? "Active" : "Disabled"}
                          </label>
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            disabled={isSelf || !changed || savingUserId === member.id}
                            onClick={() => handleSaveStaffRole(member.id)}
                            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {savingUserId === member.id ? "Saving…" : "Save"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      <div className="rounded-lg bg-white border border-slate-200 p-6 max-w-md w-full">
        <div className="flex border-b border-slate-200 mb-5">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setShowPassword(false);
            }}
            className={`pb-2.5 px-3 text-sm font-medium border-b-2 ${mode === "signin"
              ? "border-blue-600 text-blue-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setShowPassword(false);
            }}
            className={`pb-2.5 px-3 text-sm font-medium border-b-2 ${mode === "signup"
              ? "border-blue-600 text-blue-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
          >
            Register Staff
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-md bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
            {error}
          </div>
        )}
        {message && (
          <div className="mb-4 rounded-md bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Rajesh Patil"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Staff Role
                </label>
                <select
                  value={selectedRole}
                  onChange={(e) =>
                    setSelectedRole(e.target.value as Exclude<AppRole, "ADMIN">)
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  {SIGNUP_ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  {SIGNUP_ROLES.find((r) => r.value === selectedRole)?.summary}
                </p>
              </div>
            </>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Work Email
            </label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@jaiengineering.in"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="block text-xs font-medium text-slate-700 mb-1">
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                required
                type={showPassword ? "text" : "password"}
                minLength={6}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-md border border-slate-300 px-3 py-2 pr-10 text-sm focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                title={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-700 focus:text-slate-700 focus:outline-none"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            disabled={loading}
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {mode === "signin" ? (
              <KeyRound className="h-4 w-4" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            {loading
              ? "Processing…"
              : mode === "signin"
                ? "Sign In to ERP"
                : "Create Staff Account"}
          </button>
        </form>
      </div>

      {/* Role Flow Guide */}
      <div className="rounded-lg bg-white border border-slate-200 p-6 space-y-3 text-xs text-slate-600">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <ShieldCheck className="h-4 w-4 text-blue-600" />
          How Staff Registration &amp; Roles Work
        </div>
        <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
          <li>
            <strong>First User = Automatic ADMIN:</strong> If no <code className="font-mono bg-slate-100 px-1 rounded">ADMIN</code> exists in the database yet, the first staff member who registers is automatically granted <code className="font-mono bg-slate-100 px-1 rounded">ADMIN</code>.
          </li>
          <li>
            <strong>Operational Role Selection:</strong> Subsequent staff members can choose <code className="font-mono bg-slate-100 px-1 rounded">OPERATOR</code>, <code className="font-mono bg-slate-100 px-1 rounded">SUPERVISOR</code>, <code className="font-mono bg-slate-100 px-1 rounded">QA_NDT_ENGINEER</code>, <code className="font-mono bg-slate-100 px-1 rounded">STORE_DISPATCH</code>, or <code className="font-mono bg-slate-100 px-1 rounded">ACCOUNTS</code> during registration.
          </li>
          <li>
            <strong>Admin Role Management:</strong> For security, public signup cannot self-grant <code className="font-mono bg-slate-100 px-1 rounded">ADMIN</code> once an Admin exists. An existing <code className="font-mono bg-slate-100 px-1 rounded">ADMIN</code> can sign in here to promote or change any staff member&apos;s role anytime.
          </li>
        </ol>
      </div>
    </div>
  );
}
