import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getPurchaseOrderWorkspace, listComponentParamsByIds } from "@/lib/dal/operations";
import { listAllComponentsForSelection } from "@/lib/dal/components";
import { listCustomers } from "@/lib/dal/customers";
import { listMasterLookups } from "@/lib/dal/masters";
import { listActiveOperators } from "@/lib/dal/hrms";
import { PoWorkspaceClient } from "./PoWorkspaceClient";

async function PoWorkspaceContent({
  params,
}: {
  params: Promise<{ poId: string }>;
}) {
  await connection();
  const { poId } = await params;
  const [workspace, allComponents, custRes, machineRes, operatorOptions] = await Promise.all([
    getPurchaseOrderWorkspace(poId),
    listAllComponentsForSelection(),
    listCustomers(),
    listMasterLookups({ category: "MACHINE", activeOnly: true }),
    listActiveOperators(),
  ]);

  if (!workspace) {
    notFound();
  }

  const compIds = Array.from(
    new Set(workspace.lineItems.map((l) => l.component_id).filter(Boolean))
  );
  const paramsByComponent = await listComponentParamsByIds(compIds);

  return (
    <PoWorkspaceClient
      po={workspace.po}
      lineItems={workspace.lineItems}
      balances={Array.from(workspace.balancesByLine.values())}
      inwardBatches={workspace.inwardBatches}
      pieces={workspace.pieces}
      instruments={workspace.instruments}
      reports={workspace.reports}
      hydroCerts={workspace.hydroCerts}
      lptCerts={workspace.lptCerts}
      challans={workspace.challans}
      invoices={workspace.invoices}
      existingDocNos={workspace.existingDocNos}
      customers={custRes.customers}
      machineOptions={machineRes.items}
      operatorOptions={operatorOptions}
      catalogComponents={allComponents}
      paramsByComponent={paramsByComponent}
    />
  );
}

export default function PoWorkspacePage({
  params,
}: {
  params: Promise<{ poId: string }>;
}) {
  return (
    <Suspense fallback={<div className="h-64 rounded-lg bg-slate-200 animate-pulse" />}>
      <PoWorkspaceContent params={params} />
    </Suspense>
  );
}
