import { Suspense } from "react";
import { connection } from "next/server";
import {
  getOperationalSummary,
  listComponentParamsByIds,
  listHydroCertificates,
  listInspectionReports,
  listLptCertificates,
  listPurchaseOrderOptions,
} from "@/lib/dal/operations";
import { listCustomers } from "@/lib/dal/customers";
import { QualityClient } from "./QualityClient";

async function QualityContent() {
  await connection();
  const [ops, reports, hydroCerts, lptCerts, custRes, poOptions] = await Promise.all([
    getOperationalSummary({
      includeCounts: false,
      includeBalances: false,
      includeLineDetails: false,
      includeInstruments: true,
      includeInwardBatches: false,
      includePieces: true,
    }),
    listInspectionReports(),
    listHydroCertificates(),
    listLptCertificates(),
    listCustomers(),
    listPurchaseOrderOptions(),
  ]);

  const compIds = ops.pieces
    .map((p) => p.po_line?.component?.id)
    .filter((id): id is string => Boolean(id));
  const paramsByComponent = await listComponentParamsByIds(compIds);

  return (
    <QualityClient
      pieces={ops.pieces}
      pdiReports={reports.filter((r) => r.report_kind === "PDI")}
      hydroCerts={hydroCerts}
      lptCerts={lptCerts}
      instruments={ops.instruments}
      customers={custRes.customers}
      paramsByComponent={paramsByComponent}
      poOptions={poOptions}
      source={ops.source}
    />
  );
}

export default function QualityPage() {
  return (
    <Suspense fallback={<div className="h-64 rounded-lg bg-slate-200 animate-pulse" />}>
      <QualityContent />
    </Suspense>
  );
}
