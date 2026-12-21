import { Suspense } from "react";
import { connection } from "next/server";
import { getOperationalSummary, listComponentParamsByIds } from "@/lib/dal/operations";
import { listCustomers } from "@/lib/dal/customers";
import { listComponents } from "@/lib/dal/components";
import { OrdersClient } from "./OrdersClient";

async function OrdersContent() {
  await connection();
  const [ops, custRes, compRes] = await Promise.all([
    getOperationalSummary(),
    listCustomers(),
    listComponents({ page: 1, pageSize: 100 }),
  ]);

  const compIds = Array.from(
    new Set(ops.poLineDetails.map((d) => d.component_id).filter(Boolean))
  );
  const paramsByComponent = await listComponentParamsByIds(compIds);

  return (
    <OrdersClient
      rows={ops.poBalances}
      poLineDetails={ops.poLineDetails}
      pieces={ops.pieces}
      customers={custRes.customers}
      components={compRes.items}
      paramsByComponent={paramsByComponent}
      source={ops.source}
    />
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<div className="h-64 rounded-lg bg-slate-200 animate-pulse" />}>
      <OrdersContent />
    </Suspense>
  );
}
