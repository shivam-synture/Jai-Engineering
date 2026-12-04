import { Suspense } from "react";
import { connection } from "next/server";
import { getOperationalSummary } from "@/lib/dal/operations";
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

  return (
    <OrdersClient
      rows={ops.poBalances}
      poLineDetails={ops.poLineDetails}
      pieces={ops.pieces}
      customers={custRes.customers}
      components={compRes.items}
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
