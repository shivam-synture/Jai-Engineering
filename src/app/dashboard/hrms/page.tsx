import { Suspense } from "react";
import { connection } from "next/server";
import { getHrmsDashboardData, getTodayBirthdayWorkers } from "@/lib/dal/hrms";
import { listMasterLookups } from "@/lib/dal/masters";
import { HrmsClient } from "./HrmsClient";

async function HrmsContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const sp = await searchParamsPromise;
  const monthParam = typeof sp.month === "string" ? sp.month : undefined;

  const [data, birthdays, machineRes] = await Promise.all([
    getHrmsDashboardData(monthParam),
    getTodayBirthdayWorkers(),
    listMasterLookups({ category: "MACHINE", activeOnly: true }),
  ]);

  return (
    <HrmsClient
      source={data.source}
      targetMonth={data.targetMonth}
      todayDate={data.todayDate}
      workers={data.workers}
      deletedWorkers={data.deletedWorkers}
      commonLeaves={data.commonLeaves}
      attendance={data.attendance}
      salaryRecords={data.salaryRecords}
      todayBirthdays={birthdays}
      machineOptions={machineRes.items}
    />
  );
}

export default function HrmsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<div className="h-64 rounded-lg bg-slate-200 animate-pulse" />}>
      <HrmsContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
