import { Suspense } from "react";
import { connection } from "next/server";
import {
  getOperationalSummary,
  listDispatchDocuments,
  listPurchaseOrderOptions,
} from "@/lib/dal/operations";
import { listCustomers } from "@/lib/dal/customers";
import { DispatchClient } from "./DispatchClient";

async function DispatchContent() {
  await connection();
  const [ops, docs, custRes, poOptions] = await Promise.all([
    getOperationalSummary({
      includeCounts: false,
      includeBalances: false,
      includeLineDetails: false,
      includeInstruments: false,
      includeInwardBatches: false,
      includePieces: true,
    }),
    listDispatchDocuments(),
    listCustomers(),
    listPurchaseOrderOptions(),
  ]);

  return (
    <DispatchClient
      pieces={ops.pieces}
      challans={docs.challans}
      invoices={docs.invoices}
      customers={custRes.customers}
      poOptions={poOptions}
      source={ops.source}
    />
  );
}

export default function DispatchPage() {
  return (
    <Suspense fallback={<div className="h-64 rounded-lg bg-slate-200 animate-pulse" />}>
      <DispatchContent />
    </Suspense>
  );
}
