import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getPurchaseOrderWorkspace, listComponentParamsByIds } from "@/lib/dal/operations";
import { listAllComponentsForSelection } from "@/lib/dal/components";
import { PoWorkspaceClient } from "./PoWorkspaceClient";

async function PoWorkspaceContent({ poId }: { poId: string }) {
  await connection();
  const [workspace, allComponents] = await Promise.all([
    getPurchaseOrderWorkspace(poId),
    listAllComponentsForSelection(),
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
      reports={workspace.reports}
      hydroCerts={workspace.hydroCerts}
      lptCerts={workspace.lptCerts}
      challans={workspace.challans}
      invoices={workspace.invoices}
      catalogComponents={allComponents}
      paramsByComponent={paramsByComponent}
    />
  );
}

export default async function PoWorkspacePage({
  params,
}: {
  params: Promise<{ poId: string }>;
}) {
  const { poId } = await params;
  return (
    <Suspense fallback={<div className="h-64 rounded-lg bg-slate-200 animate-pulse" />}>
      <PoWorkspaceContent poId={poId} />
    </Suspense>
  );
}
