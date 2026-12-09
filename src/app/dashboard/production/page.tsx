import { Suspense } from "react";
import { connection } from "next/server";
import {
  getOperationalSummary,
  listComponentParamsByIds,
  listInspectionReports,
  listPurchaseOrderOptions,
} from "@/lib/dal/operations";
import { listCustomers } from "@/lib/dal/customers";
import { ProductionClient } from "./ProductionClient";

async function ProductionContent() {
  await connection();
  const [ops, reports, custRes, poOptions] = await Promise.all([
    getOperationalSummary(),
    listInspectionReports(),
    listCustomers(),
    listPurchaseOrderOptions(),
  ]);

  const compIds = ops.pieces
    .map((p) => p.po_line?.component?.id)
    .filter((id): id is string => Boolean(id));
  const paramsByComponent = await listComponentParamsByIds(compIds);

  return (
    <ProductionClient
      pieces={ops.pieces}
      inpirReports={reports.filter((r) => r.report_kind === "INPIR")}
      customers={custRes.customers}
      paramsByComponent={paramsByComponent}
      poOptions={poOptions}
      source={ops.source}
    />
  );
}

export default function ProductionPage() {
  return (
    <Suspense fallback={<div className="h-64 rounded-lg bg-slate-200 animate-pulse" />}>
      <ProductionContent />
    </Suspense>
  );
}
