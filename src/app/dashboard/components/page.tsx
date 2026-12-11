import { Suspense } from "react";
import { connection } from "next/server";
import { listComponents } from "@/lib/dal/components";
import { listCustomers } from "@/lib/dal/customers";
import { listMasterLookups } from "@/lib/dal/masters";
import { ComponentsClient } from "./ComponentsClient";

async function ComponentsContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const sp = await searchParamsPromise;
  const query = typeof sp.q === "string" ? sp.q : undefined;
  const categoryId = typeof sp.category === "string" && sp.category ? Number(sp.category) : undefined;
  const series = typeof sp.series === "string" ? sp.series : undefined;
  const onlyHydro = sp.hydro === "1";
  const page = typeof sp.page === "string" ? Math.max(1, Number(sp.page)) : 1;
  const pageSize = 25;

  const [catalog, custRes, flangeRes] = await Promise.all([
    listComponents({ query, categoryId, series, onlyHydro, page, pageSize }),
    listCustomers(),
    listMasterLookups({ category: "FLANGE_STANDARD", activeOnly: true }),
  ]);

  return (
    <ComponentsClient
      items={catalog.items}
      total={catalog.total}
      page={page}
      pageSize={pageSize}
      categories={catalog.categories}
      seriesList={catalog.seriesList}
      customers={custRes.customers}
      flangeStandards={flangeRes.items}
      source={catalog.source}
      openNewDefault={sp.new === "1"}
    />
  );
}

export default function ComponentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-8 w-80 bg-slate-200 rounded animate-pulse" />
          <div className="h-12 bg-slate-200 rounded animate-pulse" />
          <div className="h-96 bg-slate-200 rounded animate-pulse" />
        </div>
      }
    >
      <ComponentsContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
