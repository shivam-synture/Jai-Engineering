# Supabase Backend Architecture, RLS & Setup Guide

> **Document ID:** `DOC-07`  
> **Stack:** Next.js `16.4.6` (`cacheComponents: true`, `reactCompiler: true`, `src/proxy.ts`) · `@supabase/supabase-js` · `@supabase/ssr` · Zod  
> **Migrations:** [0001_initial_erp_schema.sql](file:///d:/Jai%20Engineering/jai-engineering/supabase/migrations/0001_initial_erp_schema.sql) · [0002_seed_customers_and_pdi_catalog.sql](file:///d:/Jai%20Engineering/jai-engineering/supabase/migrations/0002_seed_customers_and_pdi_catalog.sql) · [0003_bulk_rpc_and_helpers.sql](file:///d:/Jai%20Engineering/jai-engineering/supabase/migrations/0003_bulk_rpc_and_helpers.sql)

---

## 1. Supabase Security & Backend Design

1. **Zero-Trust Data Access Layer (`src/lib/dal/*`)**:
   - Every server read/write passes through `createSupabaseServerClient()` (`@supabase/ssr` with `await cookies()`) and role validation (`requireAuthorizedStaff([...])`).
   - All user inputs (Customer Companies, Department Contacts, Single/Multiple Components, Material Variants, Inspection Parameters, Purchase Orders) are strictly validated with **Zod** (`src/lib/validation/schemas.ts`) before any SQL mutation.
2. **Row-Level Security (`RLS`) + Triggers in PostgreSQL**:
   - All 24 tables have `ENABLE ROW LEVEL SECURITY`.
   - `public.current_app_role()` and `public.is_active_staff()` run as `SECURITY DEFINER STABLE` functions for fast, non-recursive RLS evaluation.
   - Hardware/Quality integrity is enforced at the database layer via triggers:
     - `tr_hydro_calibration_gate` blocks `REJECT` or expired pressure gauges (`JAI/PRE/*`) and snapshots calibration dates.
     - `tr_lpt_consumable_gate` blocks expired `P-Met Flawcheck` chemical batches.
     - `delivery_challan_pieces` enforces `UNIQUE(casting_piece_id)` to prevent double dispatch.
3. **Concurrency-Safe FY Document Numbering (`next_fy_doc_no`)**:
   - Atomic row-level lock in `document_sequences` issues `JAI/HYD/YYYY-YY/NNN`, `JAI/LPT/YYYY-YY/NNN`, `YYYY-YY/NNN`, `YY/NNN`, `NB-YY/NNN`, and `JAI/INPIR/NNN`.
4. **Next.js 16 Compatibility (`cacheComponents: true`)**:
   - Cookie session rotation runs in [src/proxy.ts](file:///d:/Jai%20Engineering/jai-engineering/src/proxy.ts) (replacing legacy `middleware.ts`).
   - Every dynamic server read (`cookies()`, `searchParams`, Supabase queries) is cleanly isolated inside `<Suspense>` boundaries.

---

## 2. Connecting Your Live Supabase Project

1. Copy [`.env.example`](file:///d:/Jai%20Engineering/jai-engineering/.env.example) to `.env.local` in the repository root and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
2. Open Supabase Dashboard → **SQL Editor** and run in order:
   1. `supabase/migrations/0001_initial_erp_schema.sql`
   2. `supabase/migrations/0002_seed_customers_and_pdi_catalog.sql` *(seeds all 5 Customer/Foundry entities, 12 Categories, and 388 normalized PDI 2026-2027 components with material variants & dimensional parameters)*
   3. `supabase/migrations/0003_bulk_rpc_and_helpers.sql`
3. Visit `/settings/supabase` to verify live connection & schema readiness, then register your first admin account on `/login`.
