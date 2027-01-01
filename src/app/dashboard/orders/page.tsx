import { Suspense } from "react";
import { connection } from "next/server";
import { getOperationalSummary, listRegisterParamHints } from "@/lib/dal/operations";
import { listCustomers } from "@/lib/dal/customers";
import { listAllComponentsForSelection } from "@/lib/dal/components";
import { OrdersClient } from "./OrdersClient";

async function OrdersContent() {
  await connection();
  const [ops, custRes, allComponents, paramsByComponent] = await Promise.all([
    getOperationalSummary({
      includeCounts: false,
      includeBalances: true,
      includeLineDetails: true,
      includeInstruments: false,
      includeInwardBatches: true,
      includePieces: true,
    }),
    listCustomers(),
    listAllComponentsForSelection(),
    listRegisterParamHints(),
  ]);

  return (
    <OrdersClient
      rows={ops.poBalances}
      poLineDetails={ops.poLineDetails}
      inwardBatches={ops.inwardBatches}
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
