import { Suspense } from "react";
import { connection } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CheckCircle2, Database, Terminal, XCircle } from "lucide-react";

async function SupabaseDiagnosticContent() {
  await connection();
  const configured = isSupabaseConfigured();
  let schemaReady = false;
  let customerCount = 0;
  let componentCount = 0;
  let dbError: string | null = null;

  if (configured) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const [custRes, compRes] = await Promise.all([
        supabase.from("customers").select("*", { count: "exact", head: true }),
        supabase.from("components").select("*", { count: "exact", head: true }),
      ]);
      if (custRes.error || compRes.error) {
        dbError = custRes.error?.message || compRes.error?.message || "Schema not initialized";
      } else {
        schemaReady = true;
        customerCount = custRes.count ?? 0;
        componentCount = compRes.count ?? 0;
      }
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Supabase Database &amp; Schema Setup</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Verify connection health and run the 3 SQL migrations to activate live PostgreSQL storage + RLS.
        </p>
      </div>

      {/* Live Status Card */}
      <div className="rounded-lg bg-white border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <Database className="h-5 w-5 text-blue-600" />
            <span>Connection Diagnostic</span>
          </div>
          {configured && schemaReady ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" /> Connected &amp; Ready
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-800">
              <XCircle className="h-3.5 w-3.5" /> Action Needed
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-sm">
          <div className="rounded border border-slate-200 p-3">
            <div className="text-xs text-slate-500">.env.local Credentials</div>
            <div className="mt-1 font-semibold text-slate-900">
              {configured ? "Present" : "Not Configured"}
            </div>
          </div>
          <div className="rounded border border-slate-200 p-3">
            <div className="text-xs text-slate-500">Live Customers</div>
            <div className="mt-1 font-semibold text-slate-900 num">{customerCount}</div>
          </div>
          <div className="rounded border border-slate-200 p-3">
            <div className="text-xs text-slate-500">Live PDI Components</div>
            <div className="mt-1 font-semibold text-slate-900 num">{componentCount}</div>
          </div>
        </div>

        {dbError && (
          <div className="rounded-md bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 font-mono">
            {dbError}
          </div>
        )}
      </div>

      {/* Step-by-Step Guide */}
      <div className="rounded-lg bg-white border border-slate-200 p-5 space-y-4">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <Terminal className="h-4 w-4 text-slate-700" />
          <span>Activation Steps</span>
        </div>
        <ol className="list-decimal list-inside space-y-3 text-sm text-slate-700">
          <li>
            Copy <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">.env.example</code> to{" "}
            <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">.env.local</code> and add{" "}
            <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
            <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and{" "}
            <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">SUPABASE_SERVICE_ROLE_KEY</code> from Supabase Project Settings → API.
          </li>
          <li>
            Run the three SQL migrations in order in the Supabase SQL Editor (or via Supabase CLI <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">supabase db push</code>):
            <ul className="mt-2 ml-5 list-disc space-y-1 font-mono text-xs text-slate-800">
              <li>supabase/migrations/0001_initial_erp_schema.sql</li>
              <li>supabase/migrations/0002_seed_customers_and_pdi_catalog.sql</li>
              <li>supabase/migrations/0003_bulk_rpc_and_helpers.sql</li>
            </ul>
          </li>
          <li>
            Sign up your first user on <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">/login</code> — the database trigger automatically assigns the first registered account as <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">ADMIN</code>.
          </li>
        </ol>
      </div>
    </div>
  );
}

export default function SupabaseSetupPage() {
  return (
    <Suspense fallback={<div className="text-sm text-slate-500">Checking Supabase status…</div>}>
      <SupabaseDiagnosticContent />
    </Suspense>
  );
}
