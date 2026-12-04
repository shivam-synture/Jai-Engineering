import { Suspense } from "react";
import { connection } from "next/server";
import { getViewerContext, listStaffProfiles } from "@/lib/dal/auth";
import { LoginClient } from "./LoginClient";

async function LoginContent() {
  await connection();
  const viewer = await getViewerContext();
  const staffList =
    viewer.authenticated && viewer.role === "ADMIN"
      ? await listStaffProfiles()
      : [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Staff Authentication</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Supabase Auth &amp; Role-Based Access Control (Admin, Supervisor, QA/NDT, Stores, Operator, Accounts).
        </p>
      </div>
      <LoginClient
        configured={viewer.configured}
        currentUserId={viewer.userId}
        currentEmail={viewer.email}
        currentRole={viewer.authenticated ? viewer.role : null}
        staffList={staffList}
      />
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4">
      <div className="mx-auto w-full max-w-2xl">
        <Suspense fallback={<div className="text-sm text-slate-500">Checking session…</div>}>
          <LoginContent />
        </Suspense>
      </div>
    </div>
  );
}
