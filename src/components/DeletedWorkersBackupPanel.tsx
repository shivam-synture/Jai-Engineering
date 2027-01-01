"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  getDeletedWorkerHistoryAction,
  restoreWorkerAction,
} from "@/lib/actions/hrms";
import type {
  WorkerAttendanceRow,
  WorkerRow,
  WorkerSalaryRecordRow,
} from "@/lib/dal/hrms";
import {
  Archive,
  CalendarDays,
  Eye,
  FileText,
  Landmark,
  Loader2,
  Printer,
  RotateCcw,
  Search,
  User,
  Wallet,
  X,
} from "lucide-react";

function formatIstDateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

const ATT_BADGE: Record<string, string> = {
  PRESENT: "bg-emerald-50 text-emerald-800 border-emerald-200",
  HALF_DAY: "bg-sky-50 text-sky-800 border-sky-200",
  ABSENT: "bg-rose-50 text-rose-800 border-rose-200",
  WEEKLY_OFF: "bg-amber-50 text-amber-800 border-amber-200",
  COMMON_LEAVE: "bg-green-50 text-green-800 border-green-200",
  OVERTIME_WORK: "bg-indigo-50 text-indigo-800 border-indigo-200",
};

export function DeletedWorkersBackupPanel({
  deletedWorkers,
  onViewProfile,
  onPrintHistoricalSlip,
  onSuccessMessage,
  onErrorMessage,
}: {
  deletedWorkers: WorkerRow[];
  onViewProfile: (w: WorkerRow) => void;
  onPrintHistoricalSlip: (
    rec: WorkerSalaryRecordRow,
    workerAttendance: WorkerAttendanceRow[]
  ) => void;
  onSuccessMessage: (msg: string) => void;
  onErrorMessage: (msg: string) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [restoringWorker, setRestoringWorker] = useState<WorkerRow | null>(null);

  const [historyWorker, setHistoryWorker] = useState<WorkerRow | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyData, setHistoryData] = useState<{
    attendance: WorkerAttendanceRow[];
    salaryRecords: WorkerSalaryRecordRow[];
  } | null>(null);
  const [attMonthFilter, setAttMonthFilter] = useState<string>("ALL");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return deletedWorkers;
    return deletedWorkers.filter((w) =>
      [
        w.worker_code,
        w.full_name,
        w.phone,
        w.designation,
        w.assigned_machine,
        w.aadhar_no,
        w.pan_no,
        w.deletion_reason,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [deletedWorkers, search]);

  const attMonths = useMemo(() => {
    if (!historyData) return [];
    return Array.from(
      new Set(historyData.attendance.map((a) => a.attendance_date.slice(0, 7)))
    ).sort((a, b) => b.localeCompare(a));
  }, [historyData]);

  const filteredAttendance = useMemo(() => {
    if (!historyData) return [];
    if (attMonthFilter === "ALL") return historyData.attendance;
    return historyData.attendance.filter((a) =>
      a.attendance_date.startsWith(attMonthFilter)
    );
  }, [historyData, attMonthFilter]);

  async function openHistory(w: WorkerRow) {
    setHistoryWorker(w);
    setHistoryLoading(true);
    setHistoryError(null);
    setHistoryData(null);
    setAttMonthFilter("ALL");
    const res = await getDeletedWorkerHistoryAction(w.id);
    setHistoryLoading(false);
    if (!res.ok || !res.data) {
      setHistoryError(res.error || "Failed to load archived worker records.");
      return;
    }
    setHistoryData(res.data);
  }

  function confirmRestore() {
    if (!restoringWorker) return;
    const target = restoringWorker;
    startTransition(async () => {
      const res = await restoreWorkerAction(target.id);
      setRestoringWorker(null);
      if (!res.ok) {
        onErrorMessage(res.error || "Failed to restore worker.");
        return;
      }
      if (historyWorker?.id === target.id) setHistoryWorker(null);
      onSuccessMessage(`Restored ${target.full_name} (${target.worker_code}) back to active workers.`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5">
          <Archive className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" />
          <div>
            <div className="font-semibold text-amber-950">
              Deleted Workers Backup Archive ({deletedWorkers.length})
            </div>
            <div className="text-amber-800 mt-0.5">
              All deleted worker profiles, bank details, daily attendance logs, and historical salary slips are safely preserved here for future Admin reference.
            </div>
          </div>
        </div>
        <div className="relative min-w-[240px]">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, code, Aadhar, PAN..."
            className="w-full rounded-md border border-amber-300 bg-white pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/30"
          />
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider">
              <th className="py-2.5 px-3">Code</th>
              <th className="py-2.5 px-3">Worker &amp; Contact</th>
              <th className="py-2.5 px-3">Role / Joined</th>
              <th className="py-2.5 px-3">Deleted On &amp; Reason</th>
              <th className="py-2.5 px-3">Bank Account</th>
              <th className="py-2.5 px-3 text-right">Backup Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filtered.map((w) => (
              <tr
                key={w.id}
                onClick={() => onViewProfile(w)}
                className="cursor-pointer hover:bg-slate-50 transition-colors"
              >
                <td className="py-2.5 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                  <div>{w.worker_code}</div>
                  <span className="mt-1 inline-block rounded bg-rose-50 border border-rose-200 px-1.5 py-0.5 text-[10px] font-sans font-semibold text-rose-700">
                    ARCHIVED
                  </span>
                </td>
                <td className="py-2.5 px-3">
                  <div className="flex items-center gap-2.5">
                    {w.photo_url ? (
                      <Image
                        src={w.photo_url}
                        alt={w.full_name}
                        width={36}
                        height={36}
                        unoptimized
                        className="h-9 w-9 rounded-full object-cover border border-slate-200 shrink-0 grayscale"
                      />
                    ) : (
                      <div className="h-9 w-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                    <div>
                      <div className="font-semibold text-slate-900">{w.full_name}</div>
                      <div className="text-[11px] text-slate-500">
                        {w.phone ?? "No phone"} · Aadhar: {w.aadhar_no || "—"}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="py-2.5 px-3">
                  <div className="font-medium text-slate-800">{w.designation}</div>
                  <div className="text-[11px] text-slate-500">
                    Joined: {w.joining_date ?? "—"} · Machine: {w.assigned_machine ?? "—"}
                  </div>
                </td>
                <td className="py-2.5 px-3">
                  <div className="font-medium text-slate-800">
                    {formatIstDateTime(w.deleted_at)}
                  </div>
                  <div className="text-[11px] text-slate-500 max-w-[220px] truncate" title={w.deletion_reason ?? ""}>
                    {w.deletion_reason ? `Reason: ${w.deletion_reason}` : "No reason logged"}
                  </div>
                </td>
                <td className="py-2.5 px-3">
                  {w.bank ? (
                    <div className="text-[11px]">
                      <div className="font-semibold text-slate-800 flex items-center gap-1">
                        <Landmark className="h-3 w-3 text-emerald-600" />
                        {w.bank.bank_name}
                      </div>
                      <div className="font-mono text-slate-600">
                        A/C {w.bank.account_number} · {w.bank.ifsc_code}
                      </div>
                    </div>
                  ) : (
                    <span className="text-slate-400">Not added</span>
                  )}
                </td>
                <td
                  className="py-2.5 px-3 text-right"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => onViewProfile(w)}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      title="View complete profile & bank backup"
                    >
                      <Eye className="h-3.5 w-3.5" /> Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => void openHistory(w)}
                      className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                      title="View full attendance & salary slips backup"
                    >
                      <FileText className="h-3.5 w-3.5" /> Records &amp; Slips
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setRestoringWorker(w)}
                      className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                      title="Restore worker back to active list"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Restore
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  {deletedWorkers.length === 0
                    ? "No deleted workers in backup archive."
                    : "No archived workers match your search."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* BACKUP RECORDS & SLIPS MODAL */}
      {historyWorker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-hidden"
          onClick={() => setHistoryWorker(null)}
        >
          <div
            className="w-full max-w-5xl rounded-xl bg-white shadow-xl flex flex-col max-h-[90vh] overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 shrink-0">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Archived Worker Records &amp; Salary Slips — {historyWorker.full_name} (
                  <span className="font-mono">{historyWorker.worker_code}</span>)
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Deleted on {formatIstDateTime(historyWorker.deleted_at)}
                  {historyWorker.deletion_reason ? ` · Reason: ${historyWorker.deletion_reason}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onViewProfile(historyWorker)}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Eye className="h-3.5 w-3.5" /> Full Profile
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryWorker(null)}
                  className="rounded border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
            {historyLoading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading archived attendance and salary slips...
              </div>
            ) : historyError ? (
              <div className="rounded border border-rose-200 bg-rose-50 p-3 text-rose-800">
                {historyError}
              </div>
            ) : historyData ? (
              <div className="space-y-5">
                {/* 1. Saved Salary Records & Slips */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Wallet className="h-3.5 w-3.5 text-emerald-600" />
                    Monthly Salary History &amp; Printable Date-Wise Slips (
                    {historyData.salaryRecords.length})
                  </h3>
                  {historyData.salaryRecords.length === 0 ? (
                    <div className="rounded border border-slate-200 bg-slate-50 p-4 text-slate-500">
                      No monthly salary slips were saved for this worker before deletion.
                    </div>
                  ) : (
                    <div className="rounded border border-slate-200 overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                            <th className="py-2 px-3">Month</th>
                            <th className="py-2 px-3 text-right">P / HD / WO / CL</th>
                            <th className="py-2 px-3 text-right">Reg + OT Hrs</th>
                            <th className="py-2 px-3 text-right">Gross (₹)</th>
                            <th className="py-2 px-3 text-right">ESIC / Adv (₹)</th>
                            <th className="py-2 px-3 text-right">Net Payable (₹)</th>
                            <th className="py-2 px-3">Status</th>
                            <th className="py-2 px-3 text-right">Salary Slip</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {historyData.salaryRecords.map((rec) => {
                            const gross =
                              Number(rec.base_earned_inr) +
                              Number(rec.overtime_pay_inr) +
                              Number(rec.allowances_inr);
                            return (
                              <tr key={rec.id} className="hover:bg-slate-50">
                                <td className="py-2 px-3 font-mono font-bold text-slate-900">
                                  {rec.salary_month}
                                </td>
                                <td className="py-2 px-3 text-right num">
                                  {rec.present_days} / {rec.half_days} / {rec.weekly_off_days} /{" "}
                                  {rec.common_leave_days}
                                </td>
                                <td className="py-2 px-3 text-right num">
                                  {rec.regular_hours}h + {rec.overtime_hours}h
                                </td>
                                <td className="py-2 px-3 text-right num">
                                  ₹{Math.round(gross).toLocaleString("en-IN")}
                                </td>
                                <td className="py-2 px-3 text-right num text-slate-600">
                                  ₹{Math.round(Number(rec.esic_inr || 0)).toLocaleString("en-IN")} / ₹
                                  {Math.round(Number(rec.deductions_inr || 0)).toLocaleString("en-IN")}
                                </td>
                                <td className="py-2 px-3 text-right num font-bold text-emerald-700">
                                  ₹{Math.round(Number(rec.net_payable_inr)).toLocaleString("en-IN")}
                                </td>
                                <td className="py-2 px-3">
                                  <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold">
                                    {rec.payment_status}
                                    {rec.payment_date ? ` · ${rec.payment_date}` : ""}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onPrintHistoricalSlip(rec, historyData.attendance)
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                                  >
                                    <Printer className="h-3.5 w-3.5" /> Date-Wise Slip
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* 2. Date-Wise Attendance Log */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5 text-blue-600" />
                      Daily Attendance Backup ({filteredAttendance.length} records)
                    </h3>
                    {attMonths.length > 0 && (
                      <select
                        value={attMonthFilter}
                        onChange={(e) => setAttMonthFilter(e.target.value)}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
                      >
                        <option value="ALL">All Months ({historyData.attendance.length})</option>
                        {attMonths.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  {filteredAttendance.length === 0 ? (
                    <div className="rounded border border-slate-200 bg-slate-50 p-4 text-slate-500">
                      No daily attendance records stored for this worker.
                    </div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto rounded border border-slate-200">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                          <tr>
                            <th className="py-2 px-3">Date</th>
                            <th className="py-2 px-3">Status</th>
                            <th className="py-2 px-3 text-right">Regular Hrs</th>
                            <th className="py-2 px-3 text-right">OT Hrs</th>
                            <th className="py-2 px-3">Remarks</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredAttendance.map((a) => (
                            <tr key={a.id} className="hover:bg-slate-50">
                              <td className="py-1.5 px-3 font-mono font-semibold text-slate-900">
                                {a.attendance_date}
                              </td>
                              <td className="py-1.5 px-3">
                                <span
                                  className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                    ATT_BADGE[a.status] ?? "bg-slate-100 text-slate-700 border-slate-200"
                                  }`}
                                >
                                  {a.status}
                                </span>
                              </td>
                              <td className="py-1.5 px-3 text-right num">{a.regular_hours}</td>
                              <td className="py-1.5 px-3 text-right num font-semibold text-indigo-700">
                                {a.overtime_hours}
                              </td>
                              <td className="py-1.5 px-3 text-slate-600">{a.remarks || "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ) : null}
            </div>
          </div>
        </div>
      )}

      {/* RESTORE WORKER CONFIRMATION MODAL */}
      {restoringWorker && (
        <div
          className="fixed inset-0 z-50 overflow-hidden bg-slate-900/50 p-4 flex items-center justify-center"
          onClick={() => !isPending && setRestoringWorker(null)}
        >
          <div
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-xl bg-white p-5 shadow-xl space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <RotateCcw className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">Restore Worker?</h3>
                <p className="text-slate-600 leading-relaxed">
                  Restore{" "}
                  <strong className="text-slate-900">{restoringWorker.full_name}</strong> (
                  <span className="font-mono">{restoringWorker.worker_code}</span>) back to the
                  active workers roster? All their historical attendance and salary records will remain linked.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setRestoringWorker(null)}
                className="rounded border border-slate-300 bg-white px-3.5 py-2 font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={confirmRestore}
                className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-3.5 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {isPending ? "Restoring..." : "Restore Worker"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
