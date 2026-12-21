import { Suspense } from "react";
import { connection } from "next/server";
import { getOperationalSummary, listComponentParamsByIds } from "@/lib/dal/operations";
import { listCustomers } from "@/lib/dal/customers";
import { listAllComponentsForSelection } from "@/lib/dal/components";
import { OrdersClient } from "./OrdersClient";

async function OrdersContent() {
  await connection();
  const [ops, custRes, allComponents] = await Promise.all([
    getOperationalSummary(),
    listCustomers(),
    listAllComponentsForSelection(),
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
      components={allComponents}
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
