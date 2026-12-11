import { Suspense } from "react";
import { connection } from "next/server";
import { listMasterLookups } from "@/lib/dal/masters";
import { MastersClient } from "./MastersClient";

async function MastersContent() {
  await connection();
  const { items, source } = await listMasterLookups();
  return <MastersClient items={items} source={source} />;
}

export default function MastersPage() {
  return (
    <Suspense fallback={<div className="h-64 rounded-lg bg-slate-200 animate-pulse" />}>
      <MastersContent />
    </Suspense>
  );
}
