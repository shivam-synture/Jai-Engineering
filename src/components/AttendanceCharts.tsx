"use client";

import type { WorkerRow } from "@/lib/dal/hrms";
import type { AttendanceStatusValue, DailyBreakdownRow } from "@/lib/utils/salary-calc";

export interface DailySnapshotEntry {
  worker: WorkerRow;
  status: AttendanceStatusValue;
  regularHours: number;
  overtimeHours: number;
  dayPay: number;
}

export interface MonthlyWorkerVisual {
  worker: WorkerRow;
  present: number;
  half: number;
  absent: number;
  weeklyOff: number;
  commonLeave: number;
  regHours: number;
  otHours: number;
  totalHours: number;
  monthAmount: number;
  dailyRows: DailyBreakdownRow[];
}

const STATUS_META: {
  key: AttendanceStatusValue;
  label: string;
  color: string;
  dotClass: string;
  badgeClass: string;
}[] = [
  {
    key: "PRESENT",
    label: "Present",
    color: "#10b981",
    dotClass: "bg-emerald-500",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  {
    key: "OVERTIME_WORK",
    label: "OT / Off Work",
    color: "#6366f1",
    dotClass: "bg-indigo-500",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  {
    key: "HALF_DAY",
    label: "Half Day",
    color: "#f59e0b",
    dotClass: "bg-amber-500",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  {
    key: "COMMON_LEAVE",
    label: "Common Leave",
    color: "#3b82f6",
    dotClass: "bg-blue-500",
    badgeClass: "bg-blue-50 text-blue-800 border-blue-200",
  },
  {
    key: "WEEKLY_OFF",
    label: "Weekly Off",
    color: "#94a3b8",
    dotClass: "bg-slate-400",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  {
    key: "ABSENT",
    label: "Absent",
    color: "#f43f5e",
    dotClass: "bg-rose-500",
    badgeClass: "bg-rose-50 text-rose-800 border-rose-200",
  },
];

function getHeatmapCellStyle(d: DailyBreakdownRow) {
  if (d.status === "PRESENT") {
    return d.overtimeHours > 0
      ? "bg-emerald-600 text-white border-emerald-700"
      : "bg-emerald-400 text-emerald-950 border-emerald-500";
  }
  if (d.status === "OVERTIME_WORK") {
    return "bg-indigo-500 text-white border-indigo-600";
  }
  if (d.status === "HALF_DAY") {
    return "bg-amber-400 text-amber-950 border-amber-500";
  }
  if (d.status === "COMMON_LEAVE") {
    return "bg-blue-400 text-white border-blue-500";
  }
  if (d.status === "WEEKLY_OFF") {
    return "bg-slate-200 text-slate-600 border-slate-300";
  }
  if (d.status === "ABSENT") {
    return "bg-rose-500 text-white border-rose-600";
  }
  return "bg-slate-50 text-slate-300 border-slate-200 border-dashed";
}

function shortStatusCode(d: DailyBreakdownRow) {
  if (d.totalWorkedHours > 0) {
    return Number.isInteger(d.totalWorkedHours)
      ? String(d.totalWorkedHours)
      : d.totalWorkedHours.toFixed(1);
  }
  if (d.status === "WEEKLY_OFF") return "O";
  if (d.status === "ABSENT") return "A";
  if (d.status === "COMMON_LEAVE") return "L";
  return "";
}

export function AttendanceCharts({
  attDate,
  targetMonth,
  dailyEntries,
  monthlyAnalysis,
  onSelectDate,
  onOpenWorkerSheet,
}: {
  attDate: string;
  targetMonth: string;
  dailyEntries: DailySnapshotEntry[];
  monthlyAnalysis: MonthlyWorkerVisual[];
  onSelectDate: (dateStr: string) => void;
  onOpenWorkerSheet: (workerId: string) => void;
}) {
  const totalWorkers = dailyEntries.length;
  const statusCounts = new Map<AttendanceStatusValue, number>();
  let totalDayRegHrs = 0;
  let totalDayOtHrs = 0;
  let totalDayPay = 0;

  for (const e of dailyEntries) {
    statusCounts.set(e.status, (statusCounts.get(e.status) ?? 0) + 1);
    totalDayRegHrs += e.regularHours;
    totalDayOtHrs += e.overtimeHours;
    totalDayPay += e.dayPay;
  }

  const workingCount =
    (statusCounts.get("PRESENT") ?? 0) +
    (statusCounts.get("OVERTIME_WORK") ?? 0) +
    (statusCounts.get("HALF_DAY") ?? 0) * 0.5;
  const activePct = totalWorkers > 0 ? Math.round((workingCount / totalWorkers) * 100) : 0;

  // SVG Donut ring geometry
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  let runningOffset = 0;
  const donutSegments =
    totalWorkers > 0
      ? STATUS_META.map((m) => {
          const count = statusCounts.get(m.key) ?? 0;
          const length = (count / totalWorkers) * circumference;
          const seg = {
            ...m,
            count,
            length,
            offset: runningOffset,
          };
          runningOffset += length;
          return seg;
        }).filter((s) => s.count > 0)
      : [];

  const maxDailyHrs = Math.max(
    12,
    ...dailyEntries.map((e) => e.regularHours + e.overtimeHours)
  );
  const maxMonthlyHrs = Math.max(
    1,
    ...monthlyAnalysis.map((m) => m.totalHours)
  );

  const daysHeader = monthlyAnalysis[0]?.dailyRows ?? [];

  return (
    <div className="space-y-4">
      {/* Row 1: Daily Snapshot Donut + Per-Worker Daily Hours Bar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Card 1: Daily Status Mix Donut */}
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Daily Attendance Snapshot
              </h3>
              <p className="text-[11px] text-slate-500 font-mono">{attDate}</p>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-500">Est. Day Wage</div>
              <div className="text-sm font-bold num text-emerald-700">
                ₹{Math.round(totalDayPay).toLocaleString("en-IN")}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            {/* SVG Donut */}
            <div className="relative h-32 w-32 shrink-0">
              <svg viewBox="0 0 120 120" className="h-32 w-32 -rotate-90">
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="16"
                />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.key}
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="16"
                    strokeDasharray={`${seg.length} ${circumference}`}
                    strokeDashoffset={-seg.offset}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <div className="text-lg font-bold num text-slate-900">{activePct}%</div>
                <div className="text-[10px] text-slate-500">
                  {totalWorkers} Workers
                </div>
              </div>
            </div>

            {/* Legend & Totals */}
            <div className="flex-1 min-w-[170px] space-y-2">
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {STATUS_META.map((m) => {
                  const cnt = statusCounts.get(m.key) ?? 0;
                  return (
                    <div
                      key={m.key}
                      className={`flex items-center justify-between rounded border px-2 py-1 ${m.badgeClass}`}
                    >
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <span className={`h-2 w-2 rounded-full shrink-0 ${m.dotClass}`} />
                        {m.label}
                      </span>
                      <strong className="num ml-1">{cnt}</strong>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between rounded bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-[11px]">
                <span className="text-slate-600">Day Hours:</span>
                <span className="font-semibold num text-slate-900">
                  {totalDayRegHrs.toFixed(1)}h Reg +{" "}
                  <span className="text-indigo-700">{totalDayOtHrs.toFixed(1)}h OT</span> ={" "}
                  <strong>{(totalDayRegHrs + totalDayOtHrs).toFixed(1)}h</strong>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Daily Worker Hours Horizontal Stacked Bar Chart */}
        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Worker Hours &amp; Earnings ({attDate})
              </h3>
              <p className="text-[11px] text-slate-500">
                Stacked regular + overtime hours per worker (updates live as you edit)
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" /> Regular Hrs
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" /> OT Hrs
              </span>
            </div>
          </div>

          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {dailyEntries.map((e) => {
              const tot = e.regularHours + e.overtimeHours;
              const regPct = (e.regularHours / maxDailyHrs) * 100;
              const otPct = (e.overtimeHours / maxDailyHrs) * 100;
              return (
                <div key={e.worker.id} className="grid grid-cols-12 items-center gap-2 text-xs">
                  <div className="col-span-4 sm:col-span-3 truncate font-medium text-slate-800">
                    <span className="font-mono text-[11px] text-slate-500">
                      {e.worker.worker_code}
                    </span>{" "}
                    {e.worker.full_name}
                  </div>
                  <div className="col-span-5 sm:col-span-6">
                    <div className="relative h-4 w-full rounded bg-slate-100 overflow-hidden flex">
                      {regPct > 0 && (
                        <div
                          style={{ width: `${regPct}%` }}
                          className="h-full bg-blue-500 transition-all"
                          title={`Regular: ${e.regularHours}h`}
                        />
                      )}
                      {otPct > 0 && (
                        <div
                          style={{ width: `${otPct}%` }}
                          className="h-full bg-indigo-500 transition-all"
                          title={`OT: ${e.overtimeHours}h`}
                        />
                      )}
                      {/* 8h shift marker */}
                      <div
                        style={{ left: `${(8 / maxDailyHrs) * 100}%` }}
                        className="absolute top-0 bottom-0 w-px bg-slate-400/70"
                        title="8h Shift Mark"
                      />
                    </div>
                  </div>
                  <div className="col-span-3 text-right num text-[11px] whitespace-nowrap">
                    <span className="font-semibold text-slate-900">{tot.toFixed(1)}h</span>{" "}
                    <span className="text-emerald-700 font-medium">
                      (₹{Math.round(e.dayPay)})
                    </span>
                  </div>
                </div>
              );
            })}
            {dailyEntries.length === 0 && (
              <div className="py-6 text-center text-xs text-slate-500">
                No active workers to visualize.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Monthly Attendance Heatmap + Monthly Hours Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Card 3: Monthly Worker × Day Attendance Heatmap */}
        <div className="xl:col-span-8 rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Monthly Attendance Calendar Heatmap ({targetMonth})
              </h3>
              <p className="text-[11px] text-slate-500">
                Numbers show worked hours per day · Click any cell to inspect or mark that date
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400 border border-emerald-500" /> Shift
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600 border border-emerald-700" /> Shift+OT
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" /> Off Work
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> Half
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> Absent
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-slate-200 border border-slate-300" /> Tue Off
              </span>
            </div>
          </div>

          <div className="overflow-x-auto pb-1">
            <table className="w-full border-collapse text-[10px]">
              <thead>
                <tr>
                  <th className="py-1 pr-2 text-left font-semibold text-slate-600 whitespace-nowrap sticky left-0 bg-white">
                    Worker
                  </th>
                  {daysHeader.map((d) => (
                    <th
                      key={d.dateStr}
                      className={`px-0.5 py-1 text-center font-mono ${
                        d.dateStr === attDate
                          ? "text-blue-700 font-bold underline"
                          : d.isWeeklyOffDay
                            ? "text-amber-700"
                            : "text-slate-500"
                      }`}
                      title={`${d.dateStr} (${d.dayShort})`}
                    >
                      <div>{d.day}</div>
                      <div className="text-[8px]">{d.dayShort[0]}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyAnalysis.map((m) => (
                  <tr key={m.worker.id}>
                    <td className="py-1 pr-2 font-medium text-slate-800 whitespace-nowrap sticky left-0 bg-white">
                      <button
                        type="button"
                        onClick={() => onOpenWorkerSheet(m.worker.id)}
                        className="hover:text-blue-700 hover:underline text-left"
                        title="Open Worker-Wise Sheet"
                      >
                        <span className="font-mono text-[10px] text-slate-500">
                          {m.worker.worker_code}
                        </span>{" "}
                        {m.worker.full_name.split(" ")[0]}
                      </button>
                    </td>
                    {m.dailyRows.map((d) => (
                      <td key={d.dateStr} className="p-0.5 text-center">
                        <button
                          type="button"
                          onClick={() => onSelectDate(d.dateStr)}
                          title={`${d.dateStr} (${d.dayShort}) · ${m.worker.full_name} · ${d.status} · ${d.totalWorkedHours}h · ₹${d.dayEarningInr.toFixed(0)}`}
                          className={`h-5 w-5 rounded border text-[9px] font-mono font-semibold flex items-center justify-center transition-transform hover:scale-110 ${getHeatmapCellStyle(d)} ${
                            d.dateStr === attDate ? "ring-2 ring-blue-600 ring-offset-1" : ""
                          }`}
                        >
                          {shortStatusCode(d)}
                        </button>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Card 4: Monthly Worked Hours & Earnings Bar Chart */}
        <div className="xl:col-span-4 rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Monthly Worked Hours ({targetMonth})
            </h3>
            <p className="text-[11px] text-slate-500">
              Total hours &amp; gross daily-basis earnings per worker
            </p>
          </div>
          <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
            {monthlyAnalysis.map((m) => {
              const regPct = (m.regHours / maxMonthlyHrs) * 100;
              const otPct = (m.otHours / maxMonthlyHrs) * 100;
              return (
                <div key={m.worker.id} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-slate-800">
                      <span className="font-mono text-[11px] text-slate-500">
                        {m.worker.worker_code}
                      </span>{" "}
                      {m.worker.full_name}
                    </span>
                    <span className="num text-[11px] font-semibold text-slate-900 whitespace-nowrap">
                      {m.totalHours.toFixed(1)}h ·{" "}
                      <span className="text-emerald-700">
                        ₹{Math.round(m.monthAmount).toLocaleString("en-IN")}
                      </span>
                    </span>
                  </div>
                  <div className="h-3 w-full rounded bg-slate-100 overflow-hidden flex">
                    {regPct > 0 && (
                      <div
                        style={{ width: `${regPct}%` }}
                        className="h-full bg-emerald-500"
                        title={`Regular: ${m.regHours.toFixed(1)}h`}
                      />
                    )}
                    {otPct > 0 && (
                      <div
                        style={{ width: `${otPct}%` }}
                        className="h-full bg-indigo-500"
                        title={`OT: ${m.otHours.toFixed(1)}h`}
                      />
                    )}
                  </div>
                </div>
              );
            })}
            {monthlyAnalysis.length === 0 && (
              <div className="py-6 text-center text-xs text-slate-500">
                No active workers to display.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
