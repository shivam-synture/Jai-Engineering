import { Suspense } from "react";
import { connection } from "next/server";
import { listCustomers } from "@/lib/dal/customers";
import { CustomersClient } from "./CustomersClient";

async function CustomersContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const sp = await searchParamsPromise;
  const { customers, source } = await listCustomers({ includeInactive: true });
  return (
    <CustomersClient
      initialCustomers={customers}
      source={source}
      openNewDefault={sp.new === "1"}
    />
  );
}

export default function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-8 w-64 bg-slate-200 rounded animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-44 bg-slate-200 rounded-lg animate-pulse" />
            ))}
          </div>
        </div>
      }
    >
      <CustomersContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
