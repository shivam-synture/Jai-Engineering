import { Suspense } from "react";
import { connection } from "next/server";
import {
  getOperationalSummary,
  listComponentParamsByIds,
  listInspectionReports,
  listPurchaseOrderOptions,
} from "@/lib/dal/operations";
import { listCustomers } from "@/lib/dal/customers";
import { listMasterLookups } from "@/lib/dal/masters";
import { listActiveOperators } from "@/lib/dal/hrms";
import { ProductionClient } from "./ProductionClient";

async function ProductionContent() {
  await connection();
  const [ops, reports, custRes, poOptions, machineRes, operatorOptions] = await Promise.all([
    getOperationalSummary({
      includeCounts: false,
      includeBalances: false,
      includeLineDetails: false,
      includeInstruments: false,
      includeInwardBatches: false,
      includePieces: true,
    }),
    listInspectionReports(),
    listCustomers(),
    listPurchaseOrderOptions(),
    listMasterLookups({ category: "MACHINE", activeOnly: true }),
    listActiveOperators(),
  ]);

  const compIds = Array.from(
    new Set([
      ...ops.pieces
        .map((p) => p.po_line?.component?.id)
        .filter((id): id is string => Boolean(id)),
      ...poOptions.flatMap((po) => po.lines.map((l) => l.component_id)),
    ])
  );
  const paramsByComponent = await listComponentParamsByIds(compIds);

  return (
    <ProductionClient
      pieces={ops.pieces}
      inpirReports={reports.filter((r) => r.report_kind === "INPIR")}
      customers={custRes.customers}
      paramsByComponent={paramsByComponent}
      poOptions={poOptions}
      machineOptions={machineRes.items}
      operatorOptions={operatorOptions}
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
