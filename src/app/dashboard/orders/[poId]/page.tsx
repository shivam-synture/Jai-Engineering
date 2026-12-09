import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getPurchaseOrderWorkspace } from "@/lib/dal/operations";
import { listComponents } from "@/lib/dal/components";
import { PoWorkspaceClient } from "./PoWorkspaceClient";

async function PoWorkspaceContent({ poId }: { poId: string }) {
  await connection();
  const [workspace, compRes] = await Promise.all([
    getPurchaseOrderWorkspace(poId),
    listComponents(),
  ]);

  if (!workspace) {
    notFound();
  }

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
      catalogComponents={compRes.items}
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
