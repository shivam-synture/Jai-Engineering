"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  createCommonLeaveAction,
  createWorkerAction,
  deleteCommonLeaveAction,
  deleteOvertimeEntryAction,
  deleteSalaryRecordAction,
  deleteWorkerAction,
  generateMonthlySalariesAction,
  logOvertimeEntryAction,
  saveBulkAttendanceAction,
  updateSalaryRecordAction,
  updateWorkerAction,
} from "@/lib/actions/hrms";
import type {
  BirthdayWorker,
  CommonLeaveRow,
  WorkerAttendanceRow,
  WorkerRow,
  WorkerSalaryRecordRow,
} from "@/lib/dal/hrms";
import type { MasterLookupRow } from "@/lib/dal/masters";
import { PrintFrame } from "@/components/PrintFrame";
import { CompanyStamp } from "@/components/CompanyStamp";
import { AttendanceCharts } from "@/components/AttendanceCharts";
import { DeletedWorkersBackupPanel } from "@/components/DeletedWorkersBackupPanel";
import { DismissibleBanner } from "@/components/DismissibleBanner";
import { inrAmountToWords } from "@/lib/utils/number-to-words";
import {
  calculateWorkerMonthSalary,
  getWorkerRates,
} from "@/lib/utils/salary-calc";
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Cake,
  CalendarDays,
  Camera,
  Clock,
  Edit3,
  FileSpreadsheet,
  GraduationCap,
  Landmark,
  Plus,
  Printer,
  Shirt,
  Trash2,
  Upload,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react";

type HrmsTab =
  | "workers"
  | "attendance"
  | "worker-sheet"
  | "overtime"
  | "leaves"
  | "salary"
  | "deleted-backup";
type AttStatus =
  | "PRESENT"
  | "HALF_DAY"
  | "ABSENT"
  | "WEEKLY_OFF"
  | "COMMON_LEAVE"
  | "OVERTIME_WORK";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function HrmsClient({
  source,
  targetMonth,
  todayDate,
  workers,
  deletedWorkers = [],
  commonLeaves,
  attendance,
  salaryRecords,
  todayBirthdays,
  machineOptions,
}: {
  source: "supabase" | "preview";
  targetMonth: string;
  todayDate: string;
  workers: WorkerRow[];
  deletedWorkers?: WorkerRow[];
  commonLeaves: CommonLeaveRow[];
  attendance: WorkerAttendanceRow[];
  salaryRecords: WorkerSalaryRecordRow[];
  todayBirthdays: BirthdayWorker[];
  machineOptions: MasterLookupRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [tab, setTab] = useState<HrmsTab>("workers");
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [printSlip, setPrintSlip] = useState<WorkerSalaryRecordRow | null>(null);
  const [printSlipAttendance, setPrintSlipAttendance] = useState<WorkerAttendanceRow[] | null>(null);
  const [printAcSheet, setPrintAcSheet] = useState(false);

  const activeWorkers = useMemo(() => workers.filter((w) => w.is_active), [workers]);
  const [sheetWorkerId, setSheetWorkerId] = useState<string>(
    () => activeWorkers[0]?.id ?? workers[0]?.id ?? ""
  );
  const [sheetEdits, setSheetEdits] = useState<
    Record<string, { status: AttStatus; regular_hours: string; overtime_hours: string; remarks: string }>
  >({});

  // 1. Worker + Bank Modal State
  const [workerModalOpen, setWorkerModalOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState<WorkerRow | null>(null);
  const [viewingWorker, setViewingWorker] = useState<WorkerRow | null>(null);
  const [deletingWorker, setDeletingWorker] = useState<WorkerRow | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [wForm, setWForm] = useState({
    worker_code: "",
    full_name: "",
    photo_url: "",
    phone: "",
    alternate_phone: "",
    emergency_contact_name: "",
    date_of_birth: "",
    joining_date: todayDate,
    designation: "Operator",
    assigned_machine: "",
    address: "",
    permanent_address: "",
    aadhar_no: "",
    pan_no: "",
    shoes_size: "",
    shirt_size: "",
    pant_size: "",
    education: "",
    work_experience: "",
    salary_type: "DAILY" as "DAILY" | "HOURLY" | "MONTHLY",
    base_salary_inr: "750",
    standard_shift_hours: "8",
    overtime_rate_per_hour: "0",
    weekly_off_day: "2",
    esic_applicable: false,
    advance_balance_inr: "0",
    is_active: true,
    notes: "",
    include_bank: true,
    account_holder_name: "",
    bank_name: "",
    branch_name: "",
    account_number: "",
    account_type: "SAVING" as "SAVING" | "CURRENT",
    ifsc_code: "",
    upi_id: "",
  });

  function openNewWorker() {
    setEditingWorker(null);
    setErr(null);
    setPhotoError(null);
    const maxCodeNum = [...workers, ...deletedWorkers].reduce((max, item) => {
      const m = item.worker_code.match(/(\d+)$/);
      return m ? Math.max(max, parseInt(m[1], 10)) : max;
    }, 0);
    const nextCodeNum = Math.max(workers.length + deletedWorkers.length + 1, maxCodeNum + 1);
    setWForm({
      worker_code: `JAI-W-${String(nextCodeNum).padStart(2, "0")}`,
      full_name: "",
      photo_url: "",
      phone: "",
      alternate_phone: "",
      emergency_contact_name: "",
      date_of_birth: "",
      joining_date: todayDate,
      designation: "Operator",
      assigned_machine: "",
      address: "",
      permanent_address: "",
      aadhar_no: "",
      pan_no: "",
      shoes_size: "",
      shirt_size: "",
      pant_size: "",
      education: "",
      work_experience: "",
      salary_type: "DAILY",
      base_salary_inr: "750",
      standard_shift_hours: "8",
      overtime_rate_per_hour: "0",
      weekly_off_day: "2",
      esic_applicable: false,
      advance_balance_inr: "0",
      is_active: true,
      notes: "",
      include_bank: true,
      account_holder_name: "",
      bank_name: "",
      branch_name: "",
      account_number: "",
      account_type: "SAVING",
      ifsc_code: "",
      upi_id: "",
    });
    setWorkerModalOpen(true);
  }

  function openEditWorker(w: WorkerRow) {
    setEditingWorker(w);
    setErr(null);
    setPhotoError(null);
    setWForm({
      worker_code: w.worker_code,
      full_name: w.full_name,
      photo_url: w.photo_url ?? "",
      phone: w.phone ?? "",
      alternate_phone: w.alternate_phone ?? "",
      emergency_contact_name: w.emergency_contact_name ?? "",
      date_of_birth: w.date_of_birth ?? "",
      joining_date: w.joining_date ?? "",
      designation: w.designation,
      assigned_machine: w.assigned_machine ?? "",
      address: w.address ?? "",
      permanent_address: w.permanent_address ?? "",
      aadhar_no: w.aadhar_no ?? "",
      pan_no: w.pan_no ?? "",
      shoes_size: w.shoes_size ?? "",
      shirt_size: w.shirt_size ?? "",
      pant_size: w.pant_size ?? "",
      education: w.education ?? "",
      work_experience: w.work_experience ?? "",
      salary_type: w.salary_type,
      base_salary_inr: String(w.base_salary_inr),
      standard_shift_hours: String(w.standard_shift_hours),
      overtime_rate_per_hour: String(w.overtime_rate_per_hour),
      weekly_off_day: String(w.weekly_off_day ?? 2),
      esic_applicable: Boolean(w.esic_applicable),
      advance_balance_inr: String(w.advance_balance_inr ?? 0),
      is_active: w.is_active,
      notes: w.notes ?? "",
      include_bank: Boolean(w.bank),
      account_holder_name: w.bank?.account_holder_name ?? w.full_name,
      bank_name: w.bank?.bank_name ?? "",
      branch_name: w.bank?.branch_name ?? "",
      account_number: w.bank?.account_number ?? "",
      account_type: w.bank?.account_type ?? "SAVING",
      ifsc_code: w.bank?.ifsc_code ?? "",
      upi_id: w.bank?.upi_id ?? "",
    });
    setWorkerModalOpen(true);
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setPhotoError(null);
    if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(file.type.toLowerCase())) {
      setPhotoError("Please select a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError("Photo must be smaller than 5 MB.");
      return;
    }

    setPhotoUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/hrms/worker-photo", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as { ok?: boolean; url?: string; error?: string };
      if (!res.ok || !json.ok || !json.url) {
        setPhotoError(json.error || "Failed to upload worker photo.");
        return;
      }
      setWForm((p) => ({ ...p, photo_url: json.url ?? "" }));
    } catch {
      setPhotoError("Network error while uploading worker photo.");
    } finally {
      setPhotoUploading(false);
    }
  }

  function handleSaveWorker(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setOkMsg(null);
    const hasBank =
      wForm.include_bank &&
      Boolean(
        wForm.bank_name.trim() ||
        wForm.branch_name.trim() ||
        wForm.account_number.trim() ||
        wForm.ifsc_code.trim() ||
        wForm.upi_id.trim()
      );
    const payload = {
      worker_code: wForm.worker_code,
      full_name: wForm.full_name,
      photo_url: wForm.photo_url || null,
      phone: wForm.phone || null,
      alternate_phone: wForm.alternate_phone || null,
      emergency_contact_name: wForm.emergency_contact_name || null,
      date_of_birth: wForm.date_of_birth || null,
      joining_date: wForm.joining_date || null,
      designation: wForm.designation,
      assigned_machine: wForm.assigned_machine || null,
      address: wForm.address || null,
      permanent_address: wForm.permanent_address || null,
      aadhar_no: wForm.aadhar_no || null,
      pan_no: wForm.pan_no || null,
      shoes_size: wForm.shoes_size || null,
      shirt_size: wForm.shirt_size || null,
      pant_size: wForm.pant_size || null,
      education: wForm.education || null,
      work_experience: wForm.work_experience || null,
      salary_type: wForm.salary_type,
      base_salary_inr: Number(wForm.base_salary_inr) || 0,
      standard_shift_hours: Number(wForm.standard_shift_hours) || 8,
      overtime_rate_per_hour: Number(wForm.overtime_rate_per_hour) || 0,
      weekly_off_day: Number(wForm.weekly_off_day),
      esic_applicable: wForm.esic_applicable,
      advance_balance_inr: Number(wForm.advance_balance_inr) || 0,
      is_active: wForm.is_active,
      notes: wForm.notes || null,
      bank: hasBank
        ? {
          account_holder_name: wForm.account_holder_name || wForm.full_name,
          bank_name: wForm.bank_name,
          branch_name: wForm.branch_name || null,
          account_number: wForm.account_number,
          account_type: wForm.account_type,
          ifsc_code: wForm.ifsc_code,
          upi_id: wForm.upi_id || null,
        }
        : null,
    };

    startTransition(async () => {
      const res = editingWorker
        ? await updateWorkerAction(editingWorker.id, payload)
        : await createWorkerAction(payload);
      if (!res.ok) {
        setErr(res.error || "Failed to save worker.");
        return;
      }
      setWorkerModalOpen(false);
      setEditingWorker(null);
      setOkMsg(editingWorker ? `Updated worker ${wForm.full_name}.` : `Added worker ${wForm.full_name}.`);
      router.refresh();
    });
  }

  function handleDeleteWorker(w: WorkerRow) {
    setErr(null);
    setOkMsg(null);
    setDeleteReason("");
    setDeletingWorker(w);
  }

  function confirmDeleteWorker() {
    if (!deletingWorker) return;
    const target = deletingWorker;
    const reasonText = deleteReason.trim();
    setErr(null);
    startTransition(async () => {
      const res = await deleteWorkerAction(target.id, reasonText || undefined);
      setDeletingWorker(null);
      setDeleteReason("");
      if (!res.ok) {
        setErr(res.error || "Failed to delete worker.");
        return;
      }
      if (viewingWorker?.id === target.id) setViewingWorker(null);
      if (editingWorker?.id === target.id) {
        setEditingWorker(null);
        setWorkerModalOpen(false);
      }
      setOkMsg(
        `Archived ${target.full_name} (${target.worker_code}) to Deleted Backup. All profile, bank, attendance, and salary records are preserved.`
      );
      router.refresh();
    });
  }

  // 2. Daily Attendance State
  const [attDate, setAttDate] = useState(todayDate);
  const leaveOnAttDate = useMemo(
    () => commonLeaves.find((l) => l.leave_date === attDate) ?? null,
    [commonLeaves, attDate]
  );
  const attDow = new Date(`${attDate}T00:00:00`).getDay();
  const isTuesdayAtt = attDow === 2;

  const [attEdits, setAttEdits] = useState<
    Record<string, { status: AttStatus; regular_hours: string; overtime_hours: string; remarks: string }>
  >({});

  function getWorkerAttRow(w: WorkerRow) {
    const edited = attEdits[w.id];
    if (edited) return edited;
    const saved = attendance.find((a) => a.worker_id === w.id && a.attendance_date === attDate);
    if (saved) {
      return {
        status: saved.status,
        regular_hours: String(saved.regular_hours),
        overtime_hours: String(saved.overtime_hours),
        remarks: saved.remarks ?? "",
      };
    }
    if (leaveOnAttDate) {
      return {
        status: "COMMON_LEAVE" as AttStatus,
        regular_hours: leaveOnAttDate.is_paid ? String(w.standard_shift_hours || 8) : "0",
        overtime_hours: "0",
        remarks: `Common Leave: ${leaveOnAttDate.title}`,
      };
    }
    if (attDow === (w.weekly_off_day ?? 2)) {
      return {
        status: "WEEKLY_OFF" as AttStatus,
        regular_hours: "0",
        overtime_hours: "0",
        remarks: "Tuesday Weekly Off",
      };
    }
    return {
      status: "PRESENT" as AttStatus,
      regular_hours: String(w.standard_shift_hours || 8),
      overtime_hours: "0",
      remarks: "",
    };
  }

  function handleSaveAttendance() {
    setErr(null);
    setOkMsg(null);
    const entries = activeWorkers.map((w) => {
      const r = getWorkerAttRow(w);
      return {
        worker_id: w.id,
        attendance_date: attDate,
        status: r.status,
        regular_hours: Number(r.regular_hours) || 0,
        overtime_hours: Number(r.overtime_hours) || 0,
        is_tuesday_work: isTuesdayAtt && (r.status === "OVERTIME_WORK" || Number(r.overtime_hours) > 0),
        remarks: r.remarks || null,
      };
    });
    startTransition(async () => {
      const res = await saveBulkAttendanceAction({ attendance_date: attDate, entries });
      if (!res.ok) {
        setErr(res.error || "Failed to save attendance.");
        return;
      }
      setAttEdits({});
      setOkMsg(`Saved attendance for ${attDate} (${entries.length} workers).`);
      router.refresh();
    });
  }

  // Monthly Attendance & Daily-Basis Earnings Analysis per worker
  const monthlyAnalysis = useMemo(() => {
    return activeWorkers.map((w) => {
      const calc = calculateWorkerMonthSalary({
        worker: w,
        salaryMonth: targetMonth,
        todayIst: todayDate,
        attendance,
        commonLeaves,
      });
      const workingDays = Math.max(
        1,
        calc.totalDaysInMonth - calc.weeklyOffDays - calc.commonLeaveDays
      );
      const pct = Math.min(
        100,
        Math.round(((calc.presentDays + calc.halfDays * 0.5) / workingDays) * 100)
      );
      return {
        worker: w,
        present: calc.presentDays,
        half: calc.halfDays,
        absent: calc.absentDays,
        weeklyOff: calc.weeklyOffDays,
        commonLeave: calc.commonLeaveDays,
        regHours: calc.regularHours,
        otHours: calc.overtimeHours,
        totalHours: calc.totalWorkedHours,
        perDayRate: calc.perDayRate,
        ratePerHour: calc.ratePerHour,
        monthAmount: calc.monthAmountInr,
        dailyRows: calc.dailyRows,
        pct,
      };
    });
  }, [activeWorkers, attendance, commonLeaves, targetMonth, todayDate]);

  // 2B. Worker-Wise Attendance & Payment Sheet (matches individual worker Excel sheets)
  const selectedSheetWorker = useMemo(
    () =>
      workers.find((w) => w.id === sheetWorkerId) ??
      activeWorkers[0] ??
      workers[0] ??
      null,
    [workers, activeWorkers, sheetWorkerId]
  );

  const sheetAttendanceMerged = useMemo(() => {
    if (!selectedSheetWorker) return attendance;
    const base = attendance.filter((a) => a.worker_id === selectedSheetWorker.id);
    const byDate = new Map(base.map((a) => [a.attendance_date, a]));
    for (const [dateStr, ed] of Object.entries(sheetEdits)) {
      const dow = new Date(`${dateStr}T00:00:00`).getDay();
      const isTue = dow === (selectedSheetWorker.weekly_off_day ?? 2);
      const reg = Number(ed.regular_hours) || 0;
      const ot = Number(ed.overtime_hours) || 0;
      byDate.set(dateStr, {
        id: byDate.get(dateStr)?.id ?? `draft-${dateStr}`,
        worker_id: selectedSheetWorker.id,
        attendance_date: dateStr,
        status: ed.status,
        regular_hours: reg,
        overtime_hours: ot,
        is_tuesday_work: isTue && (ed.status === "OVERTIME_WORK" || ot > 0),
        remarks: ed.remarks || null,
      });
    }
    return Array.from(byDate.values());
  }, [attendance, selectedSheetWorker, sheetEdits]);

  const sheetCalc = useMemo(() => {
    if (!selectedSheetWorker) return null;
    return calculateWorkerMonthSalary({
      worker: selectedSheetWorker,
      salaryMonth: targetMonth,
      todayIst: todayDate,
      attendance: sheetAttendanceMerged,
      commonLeaves,
    });
  }, [selectedSheetWorker, targetMonth, todayDate, sheetAttendanceMerged, commonLeaves]);

  const sheetSavedSalary = useMemo(
    () =>
      selectedSheetWorker
        ? salaryRecords.find((s) => s.worker_id === selectedSheetWorker.id) ?? null
        : null,
    [salaryRecords, selectedSheetWorker]
  );

  function handleSaveWorkerSheet() {
    if (!selectedSheetWorker || !sheetCalc) return;
    const entriesToSave = Object.entries(sheetEdits).map(([dateStr, ed]) => {
      const dow = new Date(`${dateStr}T00:00:00`).getDay();
      const isTue = dow === (selectedSheetWorker.weekly_off_day ?? 2);
      const ot = Number(ed.overtime_hours) || 0;
      return {
        worker_id: selectedSheetWorker.id,
        attendance_date: dateStr,
        status: ed.status,
        regular_hours: Number(ed.regular_hours) || 0,
        overtime_hours: ot,
        is_tuesday_work: isTue && (ed.status === "OVERTIME_WORK" || ot > 0),
        remarks: ed.remarks || null,
      };
    });

    if (entriesToSave.length === 0) {
      setOkMsg("No date changes pending in this worker sheet.");
      return;
    }

    setErr(null);
    setOkMsg(null);
    startTransition(async () => {
      const res = await saveBulkAttendanceAction({
        attendance_date: `${targetMonth}-01`,
        entries: entriesToSave,
      });
      if (!res.ok) {
        setErr(res.error || "Failed to save worker attendance sheet.");
        return;
      }
      setSheetEdits({});
      setOkMsg(
        `Saved ${entriesToSave.length} day(s) for ${selectedSheetWorker.full_name} (${targetMonth}). Click Generate / Recalculate Salaries to update A/C Payment.`
      );
      router.refresh();
    });
  }

  // 3. Overtime / Tuesday Work State
  const [editingOtEntry, setEditingOtEntry] = useState<WorkerAttendanceRow | null>(null);
  const [otForm, setOtForm] = useState({
    worker_id: activeWorkers[0]?.id ?? "",
    attendance_date: todayDate,
    overtime_hours: "4",
    remarks: "",
  });

  function handleEditOvertime(o: WorkerAttendanceRow) {
    setEditingOtEntry(o);
    setOtForm({
      worker_id: o.worker_id,
      attendance_date: o.attendance_date,
      overtime_hours: String(o.overtime_hours || 0),
      remarks: o.remarks ?? "",
    });
    setErr(null);
    setOkMsg(null);
  }

  function handleCancelEditOvertime() {
    setEditingOtEntry(null);
    setOtForm({
      worker_id: activeWorkers[0]?.id ?? "",
      attendance_date: todayDate,
      overtime_hours: "4",
      remarks: "",
    });
  }

  function handleDeleteOvertime(o: WorkerAttendanceRow) {
    const w = workers.find((x) => x.id === o.worker_id);
    if (
      !confirm(
        `Delete overtime entry (${Number(o.overtime_hours).toFixed(1)} hrs) for ${w?.full_name ?? "worker"} on ${o.attendance_date}?`
      )
    ) {
      return;
    }
    setErr(null);
    setOkMsg(null);
    startTransition(async () => {
      const res = await deleteOvertimeEntryAction(o.id);
      if (!res.ok) {
        setErr(res.error || "Failed to delete overtime entry.");
        return;
      }
      if (editingOtEntry?.id === o.id) handleCancelEditOvertime();
      setOkMsg(`Deleted overtime entry for ${w?.full_name ?? "worker"} on ${o.attendance_date}.`);
      router.refresh();
    });
  }

  function handleSaveOvertime(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setOkMsg(null);
    const workerId = otForm.worker_id || activeWorkers[0]?.id;
    const worker = activeWorkers.find((w) => w.id === workerId);
    if (!workerId || !worker) return;

    const dow = new Date(`${otForm.attendance_date}T00:00:00`).getDay();
    const isTue = dow === (worker.weekly_off_day ?? 2);
    const existing = attendance.find(
      (a) => a.worker_id === workerId && a.attendance_date === otForm.attendance_date
    );

    startTransition(async () => {
      if (
        editingOtEntry &&
        (editingOtEntry.worker_id !== workerId ||
          editingOtEntry.attendance_date !== otForm.attendance_date)
      ) {
        const delRes = await deleteOvertimeEntryAction(editingOtEntry.id);
        if (!delRes.ok) {
          setErr(delRes.error || "Failed to move overtime entry.");
          return;
        }
      }
      const res = await logOvertimeEntryAction({
        worker_id: workerId,
        attendance_date: otForm.attendance_date,
        status: isTue ? "OVERTIME_WORK" : existing?.status ?? "PRESENT",
        regular_hours: isTue ? 0 : existing?.regular_hours ?? worker.standard_shift_hours ?? 8,
        overtime_hours: Number(otForm.overtime_hours) || 0,
        is_tuesday_work: isTue,
        remarks:
          otForm.remarks || (isTue ? "Tuesday Weekly-Off Hourly Work" : "Extra Overtime Hours"),
      });
      if (!res.ok) {
        setErr(res.error || "Failed to log overtime.");
        return;
      }
      setOkMsg(
        `${editingOtEntry ? "Updated" : "Logged"} ${otForm.overtime_hours} OT hrs for ${worker.full_name} on ${otForm.attendance_date}.`
      );
      setEditingOtEntry(null);
      setOtForm((p) => ({ ...p, remarks: "" }));
      router.refresh();
    });
  }

  // 4. Common Leaves State
  const [leaveForm, setLeaveForm] = useState({
    leave_date: todayDate,
    title: "",
    is_paid: true,
    notes: "",
  });

  function handleAddLeave(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setOkMsg(null);
    startTransition(async () => {
      const res = await createCommonLeaveAction(leaveForm);
      if (!res.ok) {
        setErr(res.error || "Failed to add Common Leave.");
        return;
      }
      setOkMsg(
        `Common Leave "${leaveForm.title}" added for ${leaveForm.leave_date} and assigned to all active workers.`
      );
      setLeaveForm((p) => ({ ...p, title: "", notes: "" }));
      router.refresh();
    });
  }

  // 5. Salary & AC Payment Edits State
  const [salEdits, setSalEdits] = useState<
    Record<
      string,
      {
        allowances_inr: string;
        esic_inr: string;
        deductions_inr: string;
        advance_balance_inr: string;
        payment_status: "DRAFT" | "APPROVED" | "PAID";
        payment_date: string;
        payment_ref: string;
        notes: string;
      }
    >
  >({});

  function handleGenerateSalaries() {
    setErr(null);
    setOkMsg(null);
    startTransition(async () => {
      const res = await generateMonthlySalariesAction(targetMonth);
      if (!res.ok) {
        setErr(res.error || "Failed to generate salaries.");
        return;
      }
      setSalEdits({});
      setOkMsg(`Calculated & saved Daily-Basis salary records for ${res.data?.count ?? 0} workers (${targetMonth}).`);
      router.refresh();
    });
  }

  function handleSaveSalaryRow(r: WorkerSalaryRecordRow) {
    const ed = salEdits[r.id];
    setErr(null);
    setOkMsg(null);
    startTransition(async () => {
      const res = await updateSalaryRecordAction({
        worker_id: r.worker_id,
        salary_month: r.salary_month,
        allowances_inr: Number(ed?.allowances_inr ?? r.allowances_inr) || 0,
        esic_inr: Number(ed?.esic_inr ?? r.esic_inr) || 0,
        deductions_inr: Number(ed?.deductions_inr ?? r.deductions_inr) || 0,
        advance_balance_inr: Number(ed?.advance_balance_inr ?? r.advance_balance_inr) || 0,
        payment_status: ed?.payment_status ?? r.payment_status,
        payment_date: (ed?.payment_date ?? r.payment_date) || null,
        payment_ref: (ed?.payment_ref ?? r.payment_ref) || null,
        notes: (ed?.notes ?? r.notes) || null,
      });
      if (!res.ok) {
        setErr(res.error || "Failed to update salary record.");
        return;
      }
      setOkMsg(`Updated payment details for ${r.worker?.full_name ?? "worker"}.`);
      router.refresh();
    });
  }

  function handleDeleteSalaryRow(r: WorkerSalaryRecordRow) {
    const workerName = r.worker?.full_name ?? "this worker";
    if (!confirm(`Delete salary record for ${workerName} (${r.salary_month})?`)) return;
    setErr(null);
    setOkMsg(null);
    startTransition(async () => {
      const res = await deleteSalaryRecordAction(r.id);
      if (!res.ok) {
        setErr(res.error || "Failed to delete salary record.");
        return;
      }
      setSalEdits((prev) => {
        const next = { ...prev };
        delete next[r.id];
        return next;
      });
      if (printSlip?.id === r.id) setPrintSlip(null);
      setOkMsg(`Deleted salary record for ${workerName} (${r.salary_month}).`);
      router.refresh();
    });
  }

  const otEntries = attendance.filter((a) => Number(a.overtime_hours) > 0 || a.status === "OVERTIME_WORK");

  return (
    <div className="space-y-5">
      {/* Header & Month Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Users className="h-6 w-6 text-blue-600" />
            HRMS: Workers, Attendance, Common Leaves, Overtime &amp; Salary Slips
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Weekly Off: <strong>Tuesday</strong> (hourly overtime when worked) · Admin Common Leaves auto-assigned · IST Today: {todayDate}
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <label className="font-semibold text-slate-700">Month:</label>
          <input
            type="month"
            value={targetMonth}
            onChange={(e) => router.push(`/dashboard/hrms?month=${e.target.value}`)}
            className="rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
          />
        </div>
      </div>

      {/* Birthday Card if any today */}
      {todayBirthdays.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 flex items-center gap-2.5">
          <Cake className="h-4 w-4 text-amber-700 shrink-0" />
          <div>
            <strong>Today&apos;s Worker Birthday(s):</strong>{" "}
            {todayBirthdays.map((b) => `${b.full_name} (${b.worker_code})`).join(", ")}
          </div>
        </div>
      )}

      {source === "preview" && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          Connect Supabase to manage live HRMS data.
        </div>
      )}
      <DismissibleBanner
        variant="error"
        message={err}
        onClose={() => setErr(null)}
      />
      <DismissibleBanner
        variant="success"
        message={okMsg}
        onClose={() => setOkMsg(null)}
      />

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "workers" as const, label: `Workers & Bank (${workers.length})`, icon: Users },
          { id: "attendance" as const, label: "Daily Attendance", icon: BarChart3 },
          { id: "worker-sheet" as const, label: "Worker-Wise Sheet", icon: FileSpreadsheet },
          { id: "overtime" as const, label: `Overtime & Tuesday Work (${otEntries.length})`, icon: Clock },
          { id: "leaves" as const, label: `Common Leaves (${commonLeaves.length})`, icon: CalendarDays },
          { id: "salary" as const, label: `A/C Payment & Slips (${salaryRecords.length})`, icon: Wallet },
          { id: "deleted-backup" as const, label: `Deleted Backup (${deletedWorkers.length})`, icon: Archive },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium border ${tab === t.id
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: WORKERS & BANK DETAILS */}
      {tab === "workers" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              Click any worker row to view their complete profile details.
            </p>
            <button
              type="button"
              onClick={openNewWorker}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" /> Add Worker &amp; Bank Details
            </button>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider">
                  <th className="py-2.5 px-3">Code</th>
                  <th className="py-2.5 px-3">Worker &amp; Mobile</th>
                  <th className="py-2.5 px-3">Designation / Machine</th>
                  <th className="py-2.5 px-3">Salary Basis</th>
                  <th className="py-2.5 px-3">Weekly Off</th>
                  <th className="py-2.5 px-3">Bank Account</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {workers.map((w) => (
                  <tr
                    key={w.id}
                    onClick={() => setViewingWorker(w)}
                    className="cursor-pointer hover:bg-blue-50/40 transition-colors"
                  >
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                      <div>{w.worker_code}</div>
                      {!w.is_active && (
                        <span className="mt-1 inline-block rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-sans font-semibold text-slate-700">
                          INACTIVE
                        </span>
                      )}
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
                            className="h-9 w-9 rounded-full object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="h-9 w-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                            <User className="h-4 w-4" />
                          </div>
                        )}
                        <div>
                          <div className="font-semibold text-slate-900">{w.full_name}</div>
                          <div className="text-[11px] text-slate-500">
                            {w.phone ?? "No phone"} · DOB: {w.date_of_birth ?? "—"}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-800">{w.designation}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        Machine: {w.assigned_machine ?? "—"}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold num">
                        ₹{Number(w.base_salary_inr).toLocaleString("en-IN")}{" "}
                        <span className="text-[11px] font-normal text-slate-600">
                          ({w.salary_type === "DAILY" ? "Per Day" : w.salary_type === "HOURLY" ? "Per Hr" : "Monthly"})
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {(() => {
                          const { perDayRate, ratePerHour } = getWorkerRates(w, 30);
                          return `₹${perDayRate.toFixed(0)}/day · ₹${ratePerHour.toFixed(2)}/hr`;
                        })()}
                        {w.esic_applicable && (
                          <span className="ml-1.5 rounded bg-amber-50 border border-amber-200 px-1 text-[10px] text-amber-800">
                            ESIC 0.75%
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="rounded bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-medium text-blue-800">
                        {DAY_NAMES[w.weekly_off_day ?? 2]}
                      </span>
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
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditWorker(w)}
                          className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700"
                          title="Edit Worker & Bank"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteWorker(w)}
                          disabled={isPending}
                          className="rounded border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                          title="Delete Worker"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {workers.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      No workers added yet. Click <strong>Add Worker &amp; Bank Details</strong> to begin.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: ATTENDANCE & ANALYSIS */}
      {tab === "attendance" && (
        <div className="space-y-5">
          {/* Visual Attendance Dashboard */}
          <AttendanceCharts
            attDate={attDate}
            targetMonth={targetMonth}
            dailyEntries={activeWorkers.map((w) => {
              const row = getWorkerAttRow(w);
              const reg = Number(row.regular_hours) || 0;
              const ot = Number(row.overtime_hours) || 0;
              const { ratePerHour, otRatePerHour } = getWorkerRates(w, 30);
              return {
                worker: w,
                status: row.status,
                regularHours: reg,
                overtimeHours: ot,
                dayPay: reg * ratePerHour + ot * otRatePerHour,
              };
            })}
            monthlyAnalysis={monthlyAnalysis}
            onSelectDate={(dStr) => {
              setAttDate(dStr);
              setAttEdits({});
            }}
            onOpenWorkerSheet={(wId) => {
              setSheetWorkerId(wId);
              setSheetEdits({});
              setTab("worker-sheet");
            }}
          />

          {/* Daily Attendance Marker */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Daily Attendance Sheet ({DAY_NAMES[attDow]})
                </h2>
                <p className="text-xs text-slate-500">
                  {leaveOnAttDate
                    ? `Common Leave Active: ${leaveOnAttDate.title} (${leaveOnAttDate.is_paid ? "Paid" : "Unpaid"})`
                    : isTuesdayAtt
                      ? "Tuesday Weekly Off — workers working today can be marked Overtime Work (hours basis)."
                      : "Standard working day — mark Present, Half Day, Absent, or log Overtime Hours."}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <input
                  type="date"
                  value={attDate}
                  onChange={(e) => {
                    setAttDate(e.target.value);
                    setAttEdits({});
                  }}
                  className="rounded border border-slate-300 px-2.5 py-1.5"
                />
                <button
                  type="button"
                  onClick={handleSaveAttendance}
                  disabled={isPending || activeWorkers.length === 0}
                  className="rounded-md bg-blue-600 px-3.5 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {isPending ? "Saving..." : "Save Attendance"}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-2.5">Worker</th>
                    <th className="py-2 px-2.5">Status</th>
                    <th className="py-2 px-2.5 w-24">Total Hrs</th>
                    <th className="py-2 px-2.5 w-24">Reg. Hrs</th>
                    <th className="py-2 px-2.5 w-24">OT Hrs</th>
                    <th className="py-2 px-2.5 text-right w-24">Day Pay (₹)</th>
                    <th className="py-2 px-2.5">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeWorkers.map((w) => {
                    const row = getWorkerAttRow(w);
                    const shift = Math.max(1, Number(w.standard_shift_hours || 8));
                    const regVal = Number(row.regular_hours) || 0;
                    const otVal = Number(row.overtime_hours) || 0;
                    const totalVal = regVal + otVal;
                    const { ratePerHour, otRatePerHour } = getWorkerRates(w, 30);
                    const dayPay = regVal * ratePerHour + otVal * otRatePerHour;
                    const updateRow = (patch: Partial<typeof row>) =>
                      setAttEdits((prev) => ({
                        ...prev,
                        [w.id]: { ...row, ...patch },
                      }));
                    const isWorkerOff = attDow === (w.weekly_off_day ?? 2);
                    const isCommonLeaveRow = row.status === "COMMON_LEAVE" || Boolean(leaveOnAttDate);
                    return (
                      <tr
                        key={w.id}
                        className={
                          isCommonLeaveRow
                            ? "bg-green-100/80"
                            : isWorkerOff
                              ? "bg-amber-100/70"
                              : ""
                        }
                      >
                        <td className="py-1.5 px-2.5">
                          <span className="font-mono font-semibold">{w.worker_code}</span> ·{" "}
                          {w.full_name}
                        </td>
                        <td className="py-1.5 px-2.5">
                          <select
                            value={row.status}
                            onChange={(e) => {
                              const st = e.target.value as AttStatus;
                              updateRow({
                                status: st,
                                regular_hours:
                                  st === "PRESENT"
                                    ? String(shift)
                                    : st === "HALF_DAY"
                                      ? String(shift / 2)
                                      : st === "COMMON_LEAVE"
                                        ? String(shift)
                                        : "0",
                                overtime_hours: st === "ABSENT" || st === "WEEKLY_OFF" ? "0" : row.overtime_hours,
                              });
                            }}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            <option value="PRESENT">Present</option>
                            <option value="HALF_DAY">Half Day</option>
                            <option value="ABSENT">Absent</option>
                            <option value="WEEKLY_OFF">Tuesday Weekly Off</option>
                            <option value="COMMON_LEAVE">Common Leave</option>
                            <option value="OVERTIME_WORK">Overtime / Tuesday Work</option>
                          </select>
                        </td>
                        <td className="py-1.5 px-2.5">
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={24}
                            value={totalVal}
                            onChange={(e) => {
                              const tot = Math.max(0, Math.min(24, Number(e.target.value) || 0));
                              if (tot === 0) {
                                updateRow({
                                  status: isWorkerOff ? "WEEKLY_OFF" : "ABSENT",
                                  regular_hours: "0",
                                  overtime_hours: "0",
                                });
                              } else if (isWorkerOff) {
                                updateRow({
                                  status: "OVERTIME_WORK",
                                  regular_hours: "0",
                                  overtime_hours: String(tot),
                                });
                              } else {
                                const newReg = Math.min(shift, tot);
                                const newOt = Math.max(0, tot - shift);
                                updateRow({
                                  status: tot < shift * 0.75 ? "HALF_DAY" : "PRESENT",
                                  regular_hours: String(newReg),
                                  overtime_hours: String(newOt),
                                });
                              }
                            }}
                            className="w-20 rounded border border-blue-300 bg-blue-50/40 px-2 py-1 font-semibold num"
                          />
                        </td>
                        <td className="py-1.5 px-2.5">
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={24}
                            value={row.regular_hours}
                            onChange={(e) => updateRow({ regular_hours: e.target.value })}
                            className="w-20 rounded border border-slate-300 px-2 py-1"
                          />
                        </td>
                        <td className="py-1.5 px-2.5">
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={24}
                            value={row.overtime_hours}
                            onChange={(e) => updateRow({ overtime_hours: e.target.value })}
                            className="w-20 rounded border border-slate-300 px-2 py-1"
                          />
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-semibold num text-emerald-700">
                          ₹{dayPay.toFixed(2)}
                        </td>
                        <td className="py-1.5 px-2.5">
                          <input
                            value={row.remarks}
                            onChange={(e) => updateRow({ remarks: e.target.value })}
                            placeholder="Optional note"
                            className="w-full rounded border border-slate-300 px-2 py-1"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Monthly Attendance & Daily-Basis Earnings Summary */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Monthly Attendance &amp; Daily-Basis Earnings Summary ({targetMonth})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                    <th className="py-2 px-2.5">Worker</th>
                    <th className="py-2 px-2.5 text-right">Per Day (₹)</th>
                    <th className="py-2 px-2.5 text-right">Rate/Hr (₹)</th>
                    <th className="py-2 px-2.5 text-right">Present</th>
                    <th className="py-2 px-2.5 text-right">Half</th>
                    <th className="py-2 px-2.5 text-right">Absent</th>
                    <th className="py-2 px-2.5 text-right">Reg Hrs</th>
                    <th className="py-2 px-2.5 text-right">OT Hrs</th>
                    <th className="py-2 px-2.5 text-right">Total Hrs</th>
                    <th className="py-2 px-2.5 text-right">Earned (₹)</th>
                    <th className="py-2 px-2.5 text-right">Sheet</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {monthlyAnalysis.map((m) => (
                    <tr key={m.worker.id}>
                      <td className="py-2 px-2.5 font-medium">
                        <span className="font-mono">{m.worker.worker_code}</span> ·{" "}
                        {m.worker.full_name}
                      </td>
                      <td className="py-2 px-2.5 text-right num">₹{m.perDayRate.toFixed(0)}</td>
                      <td className="py-2 px-2.5 text-right num text-slate-600">
                        ₹{m.ratePerHour.toFixed(2)}
                      </td>
                      <td className="py-2 px-2.5 text-right num font-semibold text-emerald-700">
                        {m.present}
                      </td>
                      <td className="py-2 px-2.5 text-right num text-amber-700">{m.half}</td>
                      <td className="py-2 px-2.5 text-right num text-rose-700">{m.absent}</td>
                      <td className="py-2 px-2.5 text-right num">{m.regHours.toFixed(1)}</td>
                      <td className="py-2 px-2.5 text-right num font-semibold text-indigo-700">
                        {m.otHours.toFixed(1)}
                      </td>
                      <td className="py-2 px-2.5 text-right num font-bold text-slate-900">
                        {m.totalHours.toFixed(1)}
                      </td>
                      <td className="py-2 px-2.5 text-right num font-bold text-emerald-700">
                        ₹{Math.round(m.monthAmount).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2 px-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSheetWorkerId(m.worker.id);
                            setSheetEdits({});
                            setTab("worker-sheet");
                          }}
                          className="rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                        >
                          Open Sheet
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2B: WORKER-WISE ATTENDANCE & PAYMENT SHEET */}
      {tab === "worker-sheet" && (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                    Select Worker Sheet
                  </label>
                  <select
                    value={selectedSheetWorker?.id ?? ""}
                    onChange={(e) => {
                      setSheetWorkerId(e.target.value);
                      setSheetEdits({});
                    }}
                    className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium min-w-[240px]"
                  >
                    {workers.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.worker_code} · {w.full_name}
                      </option>
                    ))}
                  </select>
                </div>
                {selectedSheetWorker && sheetCalc && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded bg-slate-100 border border-slate-200 px-2.5 py-1">
                      Per Day Rate: <strong className="num">₹{sheetCalc.perDayRate.toFixed(0)}</strong>
                    </span>
                    <span className="rounded bg-blue-50 border border-blue-200 px-2.5 py-1 text-blue-900">
                      Rate / Hr: <strong className="num">₹{sheetCalc.ratePerHour.toFixed(3)}</strong>
                    </span>
                    <span className="rounded bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-emerald-900">
                      Total Hrs: <strong className="num">{sheetCalc.totalWorkedHours.toFixed(1)}</strong>
                    </span>
                    <span className="rounded bg-amber-50 border border-amber-200 px-2.5 py-1 text-amber-900">
                      ESIC: <strong>{selectedSheetWorker.esic_applicable ? "0.75%" : "N/A"}</strong>
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveWorkerSheet}
                  disabled={isPending || Object.keys(sheetEdits).length === 0}
                  className="rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {isPending
                    ? "Saving..."
                    : `Save Sheet Changes (${Object.keys(sheetEdits).length})`}
                </button>
                {sheetSavedSalary && (
                  <button
                    type="button"
                    onClick={() => setPrintSlip(sheetSavedSalary)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print Date-Wise Slip
                  </button>
                )}
              </div>
            </div>

            {selectedSheetWorker && sheetCalc ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                        <th className="py-2 px-2.5">Date</th>
                        <th className="py-2 px-2.5">Day</th>
                        <th className="py-2 px-2.5">Status</th>
                        <th className="py-2 px-2.5 w-28">Total Worked Hrs</th>
                        <th className="py-2 px-2.5 w-24">Reg Hrs</th>
                        <th className="py-2 px-2.5 w-24">OT Hrs</th>
                        <th className="py-2 px-2.5 text-right">Day Earning (₹)</th>
                        <th className="py-2 px-2.5">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sheetCalc.dailyRows.map((d) => {
                        const edited = sheetEdits[d.dateStr];
                        const statusVal: AttStatus =
                          edited?.status ??
                          (d.status === "UNMARKED"
                            ? d.isWeeklyOffDay
                              ? "WEEKLY_OFF"
                              : "ABSENT"
                            : d.status);
                        const regStr = edited?.regular_hours ?? String(d.regularHours);
                        const otStr = edited?.overtime_hours ?? String(d.overtimeHours);
                        const remStr = edited?.remarks ?? (d.remarks ?? "");
                        const shift = Math.max(
                          1,
                          Number(selectedSheetWorker.standard_shift_hours || 8)
                        );
                        const updateDay = (
                          patch: Partial<{
                            status: AttStatus;
                            regular_hours: string;
                            overtime_hours: string;
                            remarks: string;
                          }>
                        ) =>
                          setSheetEdits((prev) => ({
                            ...prev,
                            [d.dateStr]: {
                              status: statusVal,
                              regular_hours: regStr,
                              overtime_hours: otStr,
                              remarks: remStr,
                              ...patch,
                            },
                          }));

                        const isCommonLeaveRow = statusVal === "COMMON_LEAVE" || d.isCommonLeave;
                        return (
                          <tr
                            key={d.dateStr}
                            className={
                              isCommonLeaveRow
                                ? "bg-green-100/80"
                                : d.isWeeklyOffDay || statusVal === "WEEKLY_OFF"
                                  ? "bg-amber-100/70"
                                  : "hover:bg-slate-50"
                            }
                          >
                            <td className="py-1.5 px-2.5 font-mono font-medium text-slate-900">
                              {d.dateStr}
                            </td>
                            <td className="py-1.5 px-2.5 font-medium">
                              {d.dayShort}
                              {isCommonLeaveRow ? (
                                <span className="ml-1 rounded bg-green-200/90 px-1 py-0.2 text-[10px] text-green-900">
                                  LEAVE
                                </span>
                              ) : (
                                d.isWeeklyOffDay && (
                                  <span className="ml-1 rounded bg-amber-200/80 px-1 py-0.2 text-[10px] text-amber-900">
                                    OFF
                                  </span>
                                )
                              )}
                            </td>
                            <td className="py-1.5 px-2.5">
                              <select
                                value={statusVal}
                                onChange={(e) => {
                                  const st = e.target.value as AttStatus;
                                  updateDay({
                                    status: st,
                                    regular_hours:
                                      st === "PRESENT" || st === "COMMON_LEAVE"
                                        ? String(shift)
                                        : st === "HALF_DAY"
                                          ? String(shift / 2)
                                          : "0",
                                    overtime_hours:
                                      st === "ABSENT" || st === "WEEKLY_OFF" ? "0" : otStr,
                                  });
                                }}
                                className={`rounded border px-2 py-1 text-xs ${isCommonLeaveRow
                                  ? "border-green-400 bg-green-50 text-green-900 font-medium"
                                  : d.isWeeklyOffDay || statusVal === "WEEKLY_OFF"
                                    ? "border-amber-300 bg-amber-50 text-amber-900 font-medium"
                                    : "border-slate-300 bg-white"
                                  }`}
                              >
                                <option value="PRESENT">Present</option>
                                <option value="HALF_DAY">Half Day</option>
                                <option value="ABSENT">Absent</option>
                                <option value="WEEKLY_OFF">Tuesday Off</option>
                                <option value="COMMON_LEAVE">Common Leave</option>
                                <option value="OVERTIME_WORK">Overtime / Off Work</option>
                              </select>
                            </td>
                            <td className="py-1.5 px-2.5">
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                max={24}
                                value={d.totalWorkedHours}
                                onChange={(e) => {
                                  const tot = Math.max(
                                    0,
                                    Math.min(24, Number(e.target.value) || 0)
                                  );
                                  if (tot === 0) {
                                    updateDay({
                                      status: d.isWeeklyOffDay ? "WEEKLY_OFF" : "ABSENT",
                                      regular_hours: "0",
                                      overtime_hours: "0",
                                    });
                                  } else if (d.isWeeklyOffDay) {
                                    updateDay({
                                      status: "OVERTIME_WORK",
                                      regular_hours: "0",
                                      overtime_hours: String(tot),
                                    });
                                  } else {
                                    const newReg = Math.min(shift, tot);
                                    const newOt = Math.max(0, tot - shift);
                                    updateDay({
                                      status: tot < shift * 0.75 ? "HALF_DAY" : "PRESENT",
                                      regular_hours: String(newReg),
                                      overtime_hours: String(newOt),
                                    });
                                  }
                                }}
                                className="w-24 rounded border border-blue-300 bg-white px-2 py-1 font-semibold num"
                              />
                            </td>
                            <td className="py-1.5 px-2.5">
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                max={24}
                                value={regStr}
                                onChange={(e) => updateDay({ regular_hours: e.target.value })}
                                className="w-20 rounded border border-slate-300 bg-white px-2 py-1 num"
                              />
                            </td>
                            <td className="py-1.5 px-2.5">
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                max={24}
                                value={otStr}
                                onChange={(e) => updateDay({ overtime_hours: e.target.value })}
                                className="w-20 rounded border border-slate-300 bg-white px-2 py-1 num"
                              />
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-semibold num text-emerald-700">
                              ₹{d.dayEarningInr.toFixed(2)}
                            </td>
                            <td className="py-1.5 px-2.5">
                              <input
                                value={remStr}
                                onChange={(e) => updateDay({ remarks: e.target.value })}
                                placeholder="Note"
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Bottom Calculation Summary Block (mirrors Excel rows 38-50) */}
                {(() => {
                  const allow = Number(sheetSavedSalary?.allowances_inr ?? 0);
                  const actualAmt = sheetCalc.monthAmountInr + allow;
                  const esicAmt = selectedSheetWorker.esic_applicable
                    ? Number((actualAmt * 0.0075).toFixed(2))
                    : Number(sheetSavedSalary?.esic_inr ?? 0);
                  const deductAmt = Number(sheetSavedSalary?.deductions_inr ?? 0);
                  const finalAmt = Math.max(0, Math.round(actualAmt - esicAmt - deductAmt));
                  const advBal = Number(
                    sheetSavedSalary?.advance_balance_inr ??
                    selectedSheetWorker.advance_balance_inr ??
                    0
                  );
                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs">
                      <div className="rounded bg-white border border-slate-200 p-2.5">
                        <div className="text-[11px] text-slate-500">TOTAL HRS</div>
                        <div className="text-base font-bold num text-slate-900">
                          {sheetCalc.totalWorkedHours.toFixed(1)} hrs
                        </div>
                      </div>
                      <div className="rounded bg-white border border-slate-200 p-2.5">
                        <div className="text-[11px] text-slate-500">PER DAY RATE</div>
                        <div className="text-base font-bold num text-slate-900">
                          ₹{sheetCalc.perDayRate.toFixed(0)}
                        </div>
                      </div>
                      <div className="rounded bg-white border border-slate-200 p-2.5">
                        <div className="text-[11px] text-slate-500">RATE PER HRS</div>
                        <div className="text-base font-bold num text-slate-900">
                          ₹{sheetCalc.ratePerHour.toFixed(3)}
                        </div>
                      </div>
                      <div className="rounded bg-white border border-slate-200 p-2.5">
                        <div className="text-[11px] text-slate-500">MONTH AMT.</div>
                        <div className="text-base font-bold num text-blue-700">
                          ₹{Math.round(sheetCalc.monthAmountInr).toLocaleString("en-IN")}
                        </div>
                      </div>
                      <div className="rounded bg-white border border-slate-200 p-2.5">
                        <div className="text-[11px] text-slate-500">OLD BAL ADJ / ALLOW.</div>
                        <div className="text-base font-bold num text-slate-900">
                          ₹{allow.toLocaleString("en-IN")}
                        </div>
                      </div>
                      <div className="rounded bg-white border border-slate-200 p-2.5">
                        <div className="text-[11px] text-slate-500">ACTUAL AMT</div>
                        <div className="text-base font-bold num text-slate-900">
                          ₹{Math.round(actualAmt).toLocaleString("en-IN")}
                        </div>
                      </div>
                      <div className="rounded bg-white border border-slate-200 p-2.5">
                        <div className="text-[11px] text-slate-500">ESIC (0.75%)</div>
                        <div className="text-base font-bold num text-amber-700">
                          ₹{esicAmt.toFixed(2)}
                        </div>
                      </div>
                      <div className="rounded bg-white border border-slate-200 p-2.5">
                        <div className="text-[11px] text-slate-500">ADVANCE / LIGHT BILL</div>
                        <div className="text-base font-bold num text-rose-700">
                          ₹{deductAmt.toLocaleString("en-IN")}
                        </div>
                      </div>
                      <div className="rounded bg-emerald-50 border border-emerald-300 p-2.5">
                        <div className="text-[11px] font-semibold text-emerald-800">
                          FINAL AMOUNT (BANK)
                        </div>
                        <div className="text-base font-bold num text-emerald-700">
                          ₹{finalAmt.toLocaleString("en-IN")}
                        </div>
                      </div>
                      <div className="rounded bg-white border border-slate-200 p-2.5">
                        <div className="text-[11px] text-slate-500">ADVANCE BALANCE</div>
                        <div className="text-base font-bold num text-slate-900">
                          {advBal > 0 ? `₹${advBal.toLocaleString("en-IN")}` : "NIL"}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </>
            ) : (
              <div className="py-8 text-center text-slate-500">
                Add workers first to view their Worker-Wise Attendance &amp; Payment Sheet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: OVERTIME & TUESDAY EXTRA WORK */}
      {tab === "overtime" && (
        <div className="space-y-5">
          <form
            onSubmit={handleSaveOvertime}
            className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 text-xs"
          >
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Log Hourly Overtime / Tuesday Weekly-Off Extra Work
              </h2>
              <p className="text-slate-500">
                Tuesday is the weekly leave day. If a worker works on Tuesday or does extra hours on any day, enter exact hours worked for hourly salary calculation.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Worker *</label>
                <select
                  required
                  value={otForm.worker_id || activeWorkers[0]?.id || ""}
                  onChange={(e) => setOtForm((p) => ({ ...p, worker_id: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                >
                  {activeWorkers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.worker_code} · {w.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Work Date *{" "}
                  {new Date(`${otForm.attendance_date}T00:00:00`).getDay() === 2 && (
                    <span className="ml-1 rounded bg-amber-100 text-amber-800 px-1.5 py-0.5 text-[10px]">
                      Tuesday Weekly Off
                    </span>
                  )}
                </label>
                <input
                  required
                  type="date"
                  value={otForm.attendance_date}
                  onChange={(e) => setOtForm((p) => ({ ...p, attendance_date: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Overtime / Extra Hours *
                </label>
                <input
                  required
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={24}
                  value={otForm.overtime_hours}
                  onChange={(e) => setOtForm((p) => ({ ...p, overtime_hours: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Work / Job Remarks</label>
                <input
                  value={otForm.remarks}
                  onChange={(e) => setOtForm((p) => ({ ...p, remarks: e.target.value }))}
                  placeholder="e.g. Urgent KSB Suction Casing VTL 1"
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              {editingOtEntry && (
                <button
                  type="button"
                  onClick={handleCancelEditOvertime}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="submit"
                disabled={isPending || activeWorkers.length === 0}
                className="rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {isPending
                  ? "Saving..."
                  : editingOtEntry
                    ? "Update Overtime Hours"
                    : "Save Overtime Hours"}
              </button>
            </div>
          </form>

          <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Worker</th>
                  <th className="py-2.5 px-3">Day Type</th>
                  <th className="py-2.5 px-3 text-right">OT Hours</th>
                  <th className="py-2.5 px-3">Remarks</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {otEntries.map((o) => {
                  const w = workers.find((x) => x.id === o.worker_id);
                  return (
                    <tr key={o.id}>
                      <td className="py-2 px-3 font-mono">{o.attendance_date}</td>
                      <td className="py-2 px-3 font-medium">
                        {w?.worker_code} · {w?.full_name}
                      </td>
                      <td className="py-2 px-3">
                        {o.is_tuesday_work ? (
                          <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            Tuesday Weekly-Off Work
                          </span>
                        ) : (
                          <span className="rounded bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] text-slate-700">
                            Regular Day OT
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-bold num text-indigo-700">
                        {Number(o.overtime_hours).toFixed(1)} hrs
                      </td>
                      <td className="py-2 px-3 text-slate-600">{o.remarks ?? "—"}</td>
                      <td className="py-2 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEditOvertime(o)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Edit3 className="h-3 w-3" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteOvertime(o)}
                            disabled={isPending}
                            className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {otEntries.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      No overtime or Tuesday extra-work hours logged for {targetMonth}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: COMMON LEAVES (ADMIN) */}
      {tab === "leaves" && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddLeave}
            className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 text-xs"
          >
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Add Common Leave / Holiday (Auto-Assigned to All Active Workers)
              </h2>
              <p className="text-slate-500">
                Adding a Common Leave automatically marks `COMMON_LEAVE` for all active workers on that date and includes it in Salary calculations.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Leave Date *</label>
                <input
                  required
                  type="date"
                  value={leaveForm.leave_date}
                  onChange={(e) => setLeaveForm((p) => ({ ...p, leave_date: e.target.value }))}
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Leave / Holiday Title *</label>
                <input
                  required
                  value={leaveForm.title}
                  onChange={(e) => setLeaveForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Diwali / Republic Day"
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Notes</label>
                <input
                  value={leaveForm.notes}
                  onChange={(e) => setLeaveForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Optional"
                  className="w-full rounded border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={leaveForm.is_paid}
                    onChange={(e) => setLeaveForm((p) => ({ ...p, is_paid: e.target.checked }))}
                  />
                  Paid Leave
                </label>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-md bg-blue-600 px-3.5 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  Add Leave
                </button>
              </div>
            </div>
          </form>

          <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Holiday / Leave Title</th>
                  <th className="py-2.5 px-3">Paid?</th>
                  <th className="py-2.5 px-3">Notes</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {commonLeaves.map((lv) => (
                  <tr key={lv.id}>
                    <td className="py-2 px-3 font-mono font-semibold">{lv.leave_date}</td>
                    <td className="py-2 px-3 font-semibold text-slate-900">{lv.title}</td>
                    <td className="py-2 px-3">
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold border ${lv.is_paid
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : "bg-slate-100 text-slate-600 border-slate-200"
                          }`}
                      >
                        {lv.is_paid ? "Paid" : "Unpaid"}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-slate-600">{lv.notes ?? "—"}</td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          startTransition(async () => {
                            await deleteCommonLeaveAction(lv.id);
                            router.refresh();
                          })
                        }
                        disabled={isPending}
                        className="rounded border border-rose-200 bg-rose-50 p-1 text-rose-600 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {commonLeaves.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      No Common Leaves added yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: A/C PAYMENT DETAILS & DATE-WISE SLIPS */}
      {tab === "salary" && (() => {
        const totals = salaryRecords.reduce(
          (acc, r) => {
            const ed = salEdits[r.id];
            const allow = Number(ed?.allowances_inr ?? r.allowances_inr) || 0;
            const esic = Number(ed?.esic_inr ?? r.esic_inr) || 0;
            const deduct = Number(ed?.deductions_inr ?? r.deductions_inr) || 0;
            const advBal = Number(ed?.advance_balance_inr ?? r.advance_balance_inr) || 0;
            const gross = Number(r.base_earned_inr) + Number(r.overtime_pay_inr) + allow;
            const bankAmt = Math.max(0, Math.round(gross - esic - deduct));
            return {
              salary: acc.salary + gross,
              advBalance: acc.advBalance + advBal,
              esic: acc.esic + esic,
              deduct: acc.deduct + deduct,
              minusTotal: acc.minusTotal + esic + deduct,
              bank: acc.bank + bankAmt,
            };
          },
          { salary: 0, advBalance: 0, esic: 0, deduct: 0, minusTotal: 0, bank: 0 }
        );

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-600">
                <strong>A/C Payment Details ({targetMonth})</strong> — Calculated on{" "}
                <strong>Daily Basis</strong> (Per Day Rate ÷ Shift Hours × Total Worked Hours),
                plus Allowances/Old Bal Adj, minus ESIC (0.75%) &amp; Advance/Deductions.
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {salaryRecords.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPrintAcSheet(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print A/C Payment Sheet
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleGenerateSalaries}
                  disabled={isPending || activeWorkers.length === 0}
                  className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {isPending
                    ? "Calculating..."
                    : `Generate / Recalculate ${targetMonth} Salaries`}
                </button>
              </div>
            </div>

            {/* Monthly Payment Summary Cards */}
            {salaryRecords.length > 0 && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="text-[11px] text-slate-500 uppercase">Total Gross Salary</div>
                  <div className="text-lg font-bold num text-slate-900 mt-0.5">
                    ₹{Math.round(totals.salary).toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="text-[11px] text-slate-500 uppercase">Total Advance Balance</div>
                  <div className="text-lg font-bold num text-amber-700 mt-0.5">
                    ₹{Math.round(totals.advBalance).toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="text-[11px] text-slate-500 uppercase">
                    Total ESIC / Advance Minus
                  </div>
                  <div className="text-lg font-bold num text-rose-700 mt-0.5">
                    ₹{Math.round(totals.minusTotal).toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
                  <div className="text-[11px] text-emerald-800 font-semibold uppercase">
                    Total Bank Transfer
                  </div>
                  <div className="text-lg font-bold num text-emerald-700 mt-0.5">
                    ₹{totals.bank.toLocaleString("en-IN")}
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                    <th className="py-2.5 px-2.5">Name</th>
                    <th className="py-2.5 px-2.5">A/C Name &amp; Bank</th>
                    <th className="py-2.5 px-2.5">A/C No &amp; IFSC</th>
                    <th className="py-2.5 px-2.5 text-right">Worked Hrs</th>
                    <th className="py-2.5 px-2.5 text-right">Earned (₹)</th>
                    <th className="py-2.5 px-2.5">Allow / Adj (₹)</th>
                    <th className="py-2.5 px-2.5">Adv. Bal (₹)</th>
                    <th className="py-2.5 px-2.5">ESIC (₹)</th>
                    <th className="py-2.5 px-2.5">Adv / Deduct (₹)</th>
                    <th className="py-2.5 px-2.5 text-right">Bank Transfer (₹)</th>
                    <th className="py-2.5 px-2.5">Pay Date &amp; Status</th>
                    <th className="py-2.5 px-2.5">Remarks / Adv Notes</th>
                    <th className="py-2.5 px-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {salaryRecords.map((r) => {
                    const ed = salEdits[r.id] ?? {
                      allowances_inr: String(r.allowances_inr),
                      esic_inr: String(r.esic_inr ?? 0),
                      deductions_inr: String(r.deductions_inr),
                      advance_balance_inr: String(r.advance_balance_inr ?? 0),
                      payment_status: r.payment_status,
                      payment_date: r.payment_date ?? "",
                      payment_ref: r.payment_ref ?? "",
                      notes: r.notes ?? "",
                    };
                    const setEd = (patch: Partial<typeof ed>) =>
                      setSalEdits((prev) => ({ ...prev, [r.id]: { ...ed, ...patch } }));
                    const totalHrs = Number(r.regular_hours || 0) + Number(r.overtime_hours || 0);
                    const earnedGross = Number(r.base_earned_inr) + Number(r.overtime_pay_inr);
                    const allowNum = Number(ed.allowances_inr) || 0;
                    const esicNum = Number(ed.esic_inr) || 0;
                    const deductNum = Number(ed.deductions_inr) || 0;
                    const liveBankAmt = Math.max(
                      0,
                      Math.round(earnedGross + allowNum - esicNum - deductNum)
                    );

                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">
                            {r.worker?.full_name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {r.worker?.worker_code} · ₹{Number(r.per_day_rate_inr || 0).toFixed(0)}/day
                          </div>
                        </td>
                        <td className="py-2 px-2.5">
                          <div className="font-medium text-slate-800">
                            {r.worker?.bank?.account_holder_name ?? "—"}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {r.worker?.bank
                              ? `${r.worker.bank.bank_name}${r.worker.bank.branch_name ? ` (${r.worker.bank.branch_name})` : ""}`
                              : "Cash / No Bank"}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 font-mono text-[11px]">
                          <div className="text-slate-800">
                            {r.worker?.bank?.account_number ?? "—"}
                          </div>
                          <div className="text-slate-500">
                            {r.worker?.bank?.ifsc_code ?? "—"}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 text-right num whitespace-nowrap">
                          <div className="font-semibold text-slate-900">
                            {totalHrs.toFixed(1)} hrs
                          </div>
                          <div className="text-[10px] text-slate-500">
                            @ ₹{Number(r.rate_per_hour_inr || 0).toFixed(2)}/hr
                          </div>
                        </td>
                        <td className="py-2 px-2.5 text-right num font-semibold text-slate-800">
                          ₹{Math.round(earnedGross).toLocaleString("en-IN")}
                        </td>
                        <td className="py-2 px-2.5">
                          <input
                            type="number"
                            min={0}
                            value={ed.allowances_inr}
                            onChange={(e) => setEd({ allowances_inr: e.target.value })}
                            className="w-18 rounded border border-slate-300 px-1.5 py-1 text-right num"
                          />
                        </td>
                        <td className="py-2 px-2.5">
                          <input
                            type="number"
                            min={0}
                            value={ed.advance_balance_inr}
                            onChange={(e) => setEd({ advance_balance_inr: e.target.value })}
                            className="w-20 rounded border border-slate-300 px-1.5 py-1 text-right num"
                          />
                        </td>
                        <td className="py-2 px-2.5">
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={ed.esic_inr}
                            onChange={(e) => setEd({ esic_inr: e.target.value })}
                            className="w-18 rounded border border-slate-300 px-1.5 py-1 text-right num"
                          />
                        </td>
                        <td className="py-2 px-2.5">
                          <input
                            type="number"
                            min={0}
                            value={ed.deductions_inr}
                            onChange={(e) => setEd({ deductions_inr: e.target.value })}
                            className="w-20 rounded border border-slate-300 px-1.5 py-1 text-right num"
                          />
                        </td>
                        <td className="py-2 px-2.5 text-right num font-bold text-emerald-700 whitespace-nowrap">
                          ₹{liveBankAmt.toLocaleString("en-IN")}
                        </td>
                        <td className="py-2 px-2.5 space-y-1">
                          <input
                            type="date"
                            value={ed.payment_date}
                            onChange={(e) => setEd({ payment_date: e.target.value })}
                            className="w-32 rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                          />
                          <select
                            value={ed.payment_status}
                            onChange={(e) =>
                              setEd({
                                payment_status: e.target.value as "DRAFT" | "APPROVED" | "PAID",
                              })
                            }
                            className="w-32 rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                          >
                            <option value="DRAFT">DRAFT</option>
                            <option value="APPROVED">APPROVED</option>
                            <option value="PAID">PAID</option>
                          </select>
                        </td>
                        <td className="py-2 px-2.5">
                          <input
                            value={ed.notes}
                            onChange={(e) => setEd({ notes: e.target.value })}
                            placeholder="e.g. ADV 10,000/- DT..."
                            className="w-40 rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                          />
                        </td>
                        <td className="py-2 px-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSaveSalaryRow(r)}
                              disabled={isPending}
                              className="rounded bg-blue-50 border border-blue-200 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setPrintSlip(r)}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                              title="Print Date-Wise Salary Slip"
                            >
                              <Printer className="h-3 w-3" /> Slip
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSalaryRow(r)}
                              disabled={isPending}
                              title="Delete Salary Record"
                              className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {salaryRecords.length === 0 && (
                    <tr>
                      <td colSpan={13} className="py-8 text-center text-slate-500">
                        No salary records generated for {targetMonth}. Click{" "}
                        <strong>Generate / Recalculate</strong> above.
                      </td>
                    </tr>
                  )}
                </tbody>
                {salaryRecords.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900">
                      <td colSpan={4} className="py-2.5 px-2.5 text-right">
                        TOTAL ({salaryRecords.length} Workers):
                      </td>
                      <td colSpan={2} className="py-2.5 px-2.5 text-right num">
                        ₹{Math.round(totals.salary).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 px-2.5 text-right num text-amber-800">
                        ₹{Math.round(totals.advBalance).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 px-2.5 text-right num text-rose-700">
                        ₹{totals.esic.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right num text-rose-700">
                        ₹{Math.round(totals.deduct).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 px-2.5 text-right num text-emerald-700">
                        ₹{totals.bank.toLocaleString("en-IN")}
                      </td>
                      <td colSpan={3} />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        );
      })()}

      {/* WORKER + BANK DETAILS MODAL */}
      {workerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-hidden">
          <form
            onSubmit={handleSaveWorker}
            className="w-full max-w-5xl rounded-xl bg-white shadow-xl flex flex-col max-h-[90vh] overflow-hidden text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 shrink-0">
              <h2 className="text-sm font-bold text-slate-900">
                {editingWorker
                  ? `Edit Worker — ${editingWorker.full_name}`
                  : "Add Worker & Bank Details"}
              </h2>
              <button type="button" onClick={() => setWorkerModalOpen(false)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {err && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
                {err}
              </div>
            )}

            {/* Section 1: Photo & Core Identity */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-start">
              {/* Worker Photo Upload Card */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-col items-center text-center gap-2">
                <div className="text-[11px] font-semibold text-slate-700 flex items-center gap-1">
                  <Camera className="h-3.5 w-3.5 text-blue-600" />
                  Worker Photo
                </div>
                {wForm.photo_url ? (
                  <Image
                    src={wForm.photo_url}
                    alt={wForm.full_name || "Worker photo"}
                    width={96}
                    height={112}
                    unoptimized
                    className="h-28 w-24 rounded-md object-cover border border-slate-300 bg-white"
                  />
                ) : (
                  <div className="h-28 w-24 rounded-md border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-slate-400">
                    <User className="h-8 w-8 mb-1" />
                    <span className="text-[10px]">No Photo</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <label className="cursor-pointer inline-flex items-center gap-1 rounded border border-blue-300 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100">
                    <Upload className="h-3 w-3" />
                    {photoUploading ? "Uploading..." : wForm.photo_url ? "Change" : "Upload Photo"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={photoUploading}
                      onChange={handlePhotoUpload}
                      className="sr-only"
                    />
                  </label>
                  {wForm.photo_url && (
                    <button
                      type="button"
                      onClick={() => setWForm((p) => ({ ...p, photo_url: "" }))}
                      className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] text-rose-700 hover:bg-rose-100"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="text-[10px] text-slate-500">JPG, PNG or WebP · Max 5 MB</div>
                {photoError && <div className="text-[11px] text-rose-600">{photoError}</div>}
              </div>

              {/* Identity & Role Fields */}
              <div className="md:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Worker Code *</label>
                  <input
                    required
                    value={wForm.worker_code}
                    onChange={(e) => setWForm((p) => ({ ...p, worker_code: e.target.value }))}
                    className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono uppercase"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Full Name (In Capital Letters) *
                  </label>
                  <input
                    required
                    value={wForm.full_name}
                    placeholder="e.g. GULAB CHAND YADAV"
                    onChange={(e) =>
                      setWForm((p) => ({
                        ...p,
                        full_name: e.target.value,
                        account_holder_name:
                          !p.account_holder_name || p.account_holder_name === p.full_name
                            ? e.target.value
                            : p.account_holder_name,
                      }))
                    }
                    className="w-full rounded border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Date of Birth (DOB / Birthday Alert)
                  </label>
                  <input
                    type="date"
                    value={wForm.date_of_birth}
                    onChange={(e) => setWForm((p) => ({ ...p, date_of_birth: e.target.value }))}
                    className="w-full rounded border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Joining Date</label>
                  <input
                    type="date"
                    value={wForm.joining_date}
                    onChange={(e) => setWForm((p) => ({ ...p, joining_date: e.target.value }))}
                    className="w-full rounded border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Designation *</label>
                  <input
                    required
                    value={wForm.designation}
                    onChange={(e) => setWForm((p) => ({ ...p, designation: e.target.value }))}
                    className="w-full rounded border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Assigned Machine</label>
                  <select
                    value={wForm.assigned_machine}
                    onChange={(e) => setWForm((p) => ({ ...p, assigned_machine: e.target.value }))}
                    className="w-full rounded border border-slate-300 px-2.5 py-2 font-mono"
                  >
                    <option value="">None / General</option>
                    {machineOptions.map((m) => (
                      <option key={m.id} value={m.code}>
                        {m.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Weekly Off Day</label>
                  <select
                    value={wForm.weekly_off_day}
                    onChange={(e) => setWForm((p) => ({ ...p, weekly_off_day: e.target.value }))}
                    className="w-full rounded border border-slate-300 px-2.5 py-2"
                  >
                    {DAY_NAMES.map((d, idx) => (
                      <option key={d} value={String(idx)}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={wForm.is_active}
                      onChange={(e) => setWForm((p) => ({ ...p, is_active: e.target.checked }))}
                    />
                    Active Worker
                  </label>
                </div>
              </div>
            </div>

            {/* Section 2: Contact, KYC & Addresses (Excel Personnel Details) */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-3">
              <div className="font-semibold text-slate-800">
                Contact, KYC &amp; Address Details
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Mobile No.</label>
                  <input
                    value={wForm.phone}
                    onChange={(e) => setWForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="10-digit mobile"
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    Emergency Mobile No.
                  </label>
                  <input
                    value={wForm.alternate_phone}
                    onChange={(e) => setWForm((p) => ({ ...p, alternate_phone: e.target.value }))}
                    placeholder="Emergency contact no."
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    Emergency Relation / Name
                  </label>
                  <input
                    value={wForm.emergency_contact_name}
                    onChange={(e) =>
                      setWForm((p) => ({ ...p, emergency_contact_name: e.target.value }))
                    }
                    placeholder="e.g. Wife / Father / Brother"
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    Aadhar Card No.
                  </label>
                  <input
                    value={wForm.aadhar_no}
                    onChange={(e) => setWForm((p) => ({ ...p, aadhar_no: e.target.value }))}
                    placeholder="12-digit Aadhar No."
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">PAN Card No.</label>
                  <input
                    value={wForm.pan_no}
                    onChange={(e) =>
                      setWForm((p) => ({ ...p, pan_no: e.target.value.toUpperCase() }))
                    }
                    placeholder="ABCDE1234F"
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    Temporary Address
                  </label>
                  <textarea
                    rows={2}
                    value={wForm.address}
                    onChange={(e) => setWForm((p) => ({ ...p, address: e.target.value }))}
                    placeholder="e.g. GAT NO 505, PALASHI, SHIRWAL, KHANDALA, SATARA - 412801"
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-0.5">
                    <label className="block text-[11px] text-slate-600">Permanent Address</label>
                    <button
                      type="button"
                      onClick={() =>
                        setWForm((p) => ({ ...p, permanent_address: p.address }))
                      }
                      className="text-[10px] font-medium text-blue-600 hover:underline"
                    >
                      Same as Temporary
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={wForm.permanent_address}
                    onChange={(e) =>
                      setWForm((p) => ({ ...p, permanent_address: e.target.value }))
                    }
                    placeholder="Village / Post / Taluka / District / State / PIN"
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Uniform, Shoes, Education & Experience */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <Shirt className="h-4 w-4 text-indigo-600" />
                  Shoes Size &amp; Dress Size
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">Shoes Size</label>
                    <input
                      value={wForm.shoes_size}
                      onChange={(e) => setWForm((p) => ({ ...p, shoes_size: e.target.value }))}
                      placeholder="e.g. 8/42 or 9"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">
                      Shirt / Dress Size
                    </label>
                    <input
                      value={wForm.shirt_size}
                      onChange={(e) => setWForm((p) => ({ ...p, shirt_size: e.target.value }))}
                      placeholder="e.g. 40, L, XL"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">Pant Size</label>
                    <input
                      value={wForm.pant_size}
                      onChange={(e) => setWForm((p) => ({ ...p, pant_size: e.target.value }))}
                      placeholder="e.g. 32, 34"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <GraduationCap className="h-4 w-4 text-amber-600" />
                  Education &amp; Work Experience
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">Education</label>
                    <input
                      value={wForm.education}
                      onChange={(e) => setWForm((p) => ({ ...p, education: e.target.value }))}
                      placeholder="e.g. 12TH + ITI / 10TH / NIL"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">
                      Work Experience
                    </label>
                    <input
                      value={wForm.work_experience}
                      onChange={(e) =>
                        setWForm((p) => ({ ...p, work_experience: e.target.value }))
                      }
                      placeholder="e.g. 5 Years / NIL"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Section 4: Daily Basis Salary, ESIC & Advance Configuration */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">
                  Daily-Basis Salary, ESIC &amp; Advance Configuration
                </span>
                <span className="text-[11px] text-blue-700 font-medium">
                  Computed Hourly Rate:{" "}
                  <strong className="num">
                    ₹
                    {(() => {
                      const base = Number(wForm.base_salary_inr) || 0;
                      const shift = Math.max(1, Number(wForm.standard_shift_hours) || 8);
                      if (wForm.salary_type === "HOURLY") return base.toFixed(2);
                      if (wForm.salary_type === "MONTHLY") return (base / (30 * shift)).toFixed(2);
                      return (base / shift).toFixed(2);
                    })()}
                    /hr
                  </strong>
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Salary Basis</label>
                  <select
                    value={wForm.salary_type}
                    onChange={(e) =>
                      setWForm((p) => ({
                        ...p,
                        salary_type: e.target.value as "DAILY" | "HOURLY" | "MONTHLY",
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                  >
                    <option value="DAILY">Daily Basis (Per Day ₹)</option>
                    <option value="HOURLY">Hourly Wage (₹/hr)</option>
                    <option value="MONTHLY">Legacy Monthly (₹)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    {wForm.salary_type === "HOURLY"
                      ? "Hourly Rate (₹/hr)"
                      : wForm.salary_type === "MONTHLY"
                        ? "Monthly Base (₹)"
                        : "Per Day Rate (₹)"}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={wForm.base_salary_inr}
                    onChange={(e) => setWForm((p) => ({ ...p, base_salary_inr: e.target.value }))}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    Shift Hours / Day
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    step="0.5"
                    value={wForm.standard_shift_hours}
                    onChange={(e) =>
                      setWForm((p) => ({ ...p, standard_shift_hours: e.target.value }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    OT Rate (₹/hr, 0=Auto)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={wForm.overtime_rate_per_hour}
                    onChange={(e) =>
                      setWForm((p) => ({ ...p, overtime_rate_per_hour: e.target.value }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    Advance Balance (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={wForm.advance_balance_inr}
                    onChange={(e) =>
                      setWForm((p) => ({ ...p, advance_balance_inr: e.target.value }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 num"
                  />
                </div>
                <div className="flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={wForm.esic_applicable}
                      onChange={(e) =>
                        setWForm((p) => ({ ...p, esic_applicable: e.target.checked }))
                      }
                    />
                    ESIC (0.75%)
                  </label>
                </div>
              </div>
            </div>

            {/* Section 5: Bank Details Section */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <Landmark className="h-4 w-4 text-emerald-600" />
                  Worker Bank Account Details
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={wForm.include_bank}
                    onChange={(e) => setWForm((p) => ({ ...p, include_bank: e.target.checked }))}
                  />
                  Include Bank Details
                </label>
              </div>
              {wForm.include_bank && (
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">
                      Bank Account Name (Holder)
                    </label>
                    <input
                      value={wForm.account_holder_name}
                      onChange={(e) =>
                        setWForm((p) => ({ ...p, account_holder_name: e.target.value }))
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">Bank Name</label>
                    <input
                      value={wForm.bank_name}
                      onChange={(e) => setWForm((p) => ({ ...p, bank_name: e.target.value }))}
                      placeholder="e.g. Union Bank of India"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">Branch Name</label>
                    <input
                      value={wForm.branch_name}
                      onChange={(e) => setWForm((p) => ({ ...p, branch_name: e.target.value }))}
                      placeholder="e.g. Shirwal"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">
                      Saving / Current
                    </label>
                    <select
                      value={wForm.account_type}
                      onChange={(e) =>
                        setWForm((p) => ({
                          ...p,
                          account_type: e.target.value as "SAVING" | "CURRENT",
                        }))
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    >
                      <option value="SAVING">SAVING</option>
                      <option value="CURRENT">CURRENT</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-slate-600 mb-0.5">
                      Account Number
                    </label>
                    <input
                      value={wForm.account_number}
                      onChange={(e) => setWForm((p) => ({ ...p, account_number: e.target.value }))}
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">IFSC Code</label>
                    <input
                      value={wForm.ifsc_code}
                      onChange={(e) =>
                        setWForm((p) => ({ ...p, ifsc_code: e.target.value.toUpperCase() }))
                      }
                      placeholder="UBIN0539686"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">
                      UPI ID (Optional)
                    </label>
                    <input
                      value={wForm.upi_id}
                      onChange={(e) => setWForm((p) => ({ ...p, upi_id: e.target.value }))}
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Section 6: Notes / Remarks */}
            <div>
              <label className="block font-medium text-slate-700 mb-1">Notes / Remarks</label>
              <input
                value={wForm.notes}
                onChange={(e) => setWForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Any additional worker notes, room info, or remarks"
                className="w-full rounded border border-slate-300 px-2.5 py-2"
              />
            </div>
            </div>

            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50/70 shrink-0">
              <button
                type="button"
                onClick={() => setWorkerModalOpen(false)}
                className="rounded border border-slate-300 px-3.5 py-2"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending || photoUploading}
                className="rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {isPending ? "Saving..." : editingWorker ? "Update Worker" : "Save Worker"}
              </button>
            </div>
          </form>
        </div>
      )}

      {tab === "deleted-backup" && (
        <DeletedWorkersBackupPanel
          deletedWorkers={deletedWorkers}
          onViewProfile={(w) => setViewingWorker(w)}
          onPrintHistoricalSlip={(rec, workerAttendance) => {
            setPrintSlipAttendance(workerAttendance);
            setPrintSlip(rec);
          }}
          onSuccessMessage={(msg) => {
            setErr(null);
            setOkMsg(msg);
          }}
          onErrorMessage={(msg) => {
            setOkMsg(null);
            setErr(msg);
          }}
        />
      )}

      {/* WORKER COMPLETE PROFILE DETAILS MODAL */}
      {viewingWorker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-hidden"
          onClick={() => setViewingWorker(null)}
        >
          <div
            className="w-full max-w-4xl rounded-xl bg-white shadow-xl flex flex-col max-h-[90vh] overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 shrink-0">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Worker Complete Profile — {viewingWorker.worker_code}
                </h2>
                <p className="text-[11px] text-slate-500">
                  JAI ENGINEERING &amp; REPAIRING WORKS · Personnel &amp; Bank Details
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!viewingWorker.deleted_at && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingWorker;
                      setViewingWorker(null);
                      openEditWorker(target);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit Worker
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingWorker(null)}
                  className="rounded border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {viewingWorker.deleted_at && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong>Archived Backup Record</strong> · Deleted on{" "}
                  {new Date(viewingWorker.deleted_at).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                  })}
                  {viewingWorker.deletion_reason ? ` · Reason: ${viewingWorker.deletion_reason}` : ""}
                </div>
                <span className="rounded bg-rose-100 border border-rose-200 px-2 py-0.5 text-[10px] font-semibold text-rose-800">
                  DELETED WORKER BACKUP
                </span>
              </div>
            )}

            {/* Identity + Photo Banner */}
            <div className="flex flex-col sm:flex-row gap-4 items-start rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              {viewingWorker.photo_url ? (
                <Image
                  src={viewingWorker.photo_url}
                  alt={viewingWorker.full_name}
                  width={96}
                  height={112}
                  unoptimized
                  className="h-28 w-24 rounded-md object-cover border border-slate-300 bg-white shrink-0"
                />
              ) : (
                <div className="h-28 w-24 rounded-md border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-slate-400 shrink-0">
                  <User className="h-9 w-9 mb-1" />
                  <span className="text-[10px]">No Photo</span>
                </div>
              )}

              <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3 w-full">
                <div className="col-span-2 sm:col-span-3">
                  <div className="text-[11px] text-slate-500">Full Name</div>
                  <div className="text-base font-bold text-slate-900 uppercase">
                    {viewingWorker.full_name}
                  </div>
                </div>
                <div className="flex items-start sm:justify-end">
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-semibold border ${viewingWorker.deleted_at
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : viewingWorker.is_active
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-slate-200 text-slate-700 border-slate-300"
                      }`}
                  >
                    {viewingWorker.deleted_at ? "ARCHIVED BACKUP" : viewingWorker.is_active ? "ACTIVE" : "INACTIVE"}
                  </span>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Worker Code</div>
                  <div className="font-mono font-semibold text-slate-800">
                    {viewingWorker.worker_code}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Designation</div>
                  <div className="font-medium text-slate-800">{viewingWorker.designation}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Assigned Machine</div>
                  <div className="font-mono text-slate-800">
                    {viewingWorker.assigned_machine || "—"}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Joining Date</div>
                  <div className="text-slate-800">{viewingWorker.joining_date || "—"}</div>
                </div>
              </div>
            </div>

            {/* Contact, KYC & Addresses */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                <div className="font-semibold text-slate-800 border-b border-slate-100 pb-1">
                  Contact &amp; KYC Details
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <div className="text-[11px] text-slate-500">Mobile No.</div>
                    <div className="font-medium text-slate-900">{viewingWorker.phone || "—"}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Date of Birth</div>
                    <div className="font-medium text-slate-900">
                      {viewingWorker.date_of_birth || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Emergency Mobile No.</div>
                    <div className="font-medium text-slate-900">
                      {viewingWorker.alternate_phone || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Emergency Relation / Name</div>
                    <div className="font-medium text-slate-900">
                      {viewingWorker.emergency_contact_name || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Aadhar Card No.</div>
                    <div className="font-mono text-slate-900">
                      {viewingWorker.aadhar_no || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">PAN Card No.</div>
                    <div className="font-mono uppercase text-slate-900">
                      {viewingWorker.pan_no || "—"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                <div className="font-semibold text-slate-800 border-b border-slate-100 pb-1">
                  Address Details
                </div>
                <div className="space-y-2">
                  <div>
                    <div className="text-[11px] text-slate-500">Temporary Address</div>
                    <div className="text-slate-900 whitespace-pre-wrap">
                      {viewingWorker.address || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Permanent Address</div>
                    <div className="text-slate-900 whitespace-pre-wrap">
                      {viewingWorker.permanent_address || "—"}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Uniform, Shoes, Education & Experience + Salary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                <div className="font-semibold text-slate-800 border-b border-slate-100 pb-1 flex items-center gap-1.5">
                  <Shirt className="h-3.5 w-3.5 text-indigo-600" />
                  Shoes, Dress, Education &amp; Experience
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <div className="text-[11px] text-slate-500">Shoes Size</div>
                    <div className="font-medium text-slate-900">
                      {viewingWorker.shoes_size || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Shirt / Dress Size</div>
                    <div className="font-medium text-slate-900">
                      {viewingWorker.shirt_size || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Pant Size</div>
                    <div className="font-medium text-slate-900">
                      {viewingWorker.pant_size || "—"}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <div className="text-[11px] text-slate-500">Education</div>
                    <div className="font-medium text-slate-900">
                      {viewingWorker.education || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Work Experience</div>
                    <div className="font-medium text-slate-900">
                      {viewingWorker.work_experience || "—"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                <div className="font-semibold text-slate-800 border-b border-slate-100 pb-1 flex items-center gap-1.5">
                  <Wallet className="h-3.5 w-3.5 text-blue-600" />
                  Salary &amp; Shift Configuration
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div>
                    <div className="text-[11px] text-slate-500">Salary Basis</div>
                    <div className="font-medium text-slate-900">
                      {viewingWorker.salary_type === "DAILY"
                        ? "Daily Basis"
                        : viewingWorker.salary_type === "HOURLY"
                          ? "Hourly"
                          : "Monthly"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Per Day / Base Rate</div>
                    <div className="font-semibold num text-slate-900">
                      ₹{Number(viewingWorker.base_salary_inr).toLocaleString("en-IN")}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Rate / Hour</div>
                    <div className="font-medium num text-slate-900">
                      ₹{getWorkerRates(viewingWorker, 30).ratePerHour.toFixed(2)}/hr
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Shift Hours / Day</div>
                    <div className="font-medium text-slate-900">
                      {viewingWorker.standard_shift_hours} hrs
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">ESIC (0.75%)</div>
                    <div className="font-medium text-slate-900">
                      {viewingWorker.esic_applicable ? "Applicable (0.75%)" : "No"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Advance Balance</div>
                    <div className="font-medium num text-slate-900">
                      {viewingWorker.advance_balance_inr > 0
                        ? `₹${Number(viewingWorker.advance_balance_inr).toLocaleString("en-IN")}`
                        : "NIL"}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bank Account Details */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                <Landmark className="h-4 w-4 text-emerald-600" />
                Bank Account Details
              </div>
              {viewingWorker.bank ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <div className="text-[11px] text-slate-500">Bank Account Name</div>
                    <div className="font-medium text-slate-900">
                      {viewingWorker.bank.account_holder_name}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Bank Name</div>
                    <div className="font-medium text-slate-900">
                      {viewingWorker.bank.bank_name}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Branch Name</div>
                    <div className="font-medium text-slate-900">
                      {viewingWorker.bank.branch_name || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Saving / Current</div>
                    <div className="font-medium text-slate-900">
                      {viewingWorker.bank.account_type ?? "SAVING"}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-[11px] text-slate-500">Account Number</div>
                    <div className="font-mono font-semibold text-slate-900">
                      {viewingWorker.bank.account_number}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">IFSC Code</div>
                    <div className="font-mono uppercase text-slate-900">
                      {viewingWorker.bank.ifsc_code}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">UPI ID</div>
                    <div className="text-slate-900">{viewingWorker.bank.upi_id || "—"}</div>
                  </div>
                </div>
              ) : (
                <div className="text-slate-500">No bank account details added.</div>
              )}
            </div>

            {/* Notes */}
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="text-[11px] text-slate-500 mb-0.5">Notes / Remarks</div>
              <div className="text-slate-900">{viewingWorker.notes || "—"}</div>
            </div>
            </div>

            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50/70 shrink-0">
              <button
                type="button"
                onClick={() => setViewingWorker(null)}
                className="rounded border border-slate-300 px-3.5 py-2"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE WORKER CONFIRMATION MODAL */}
      {deletingWorker && (
        <div
          className="fixed inset-0 z-50 overflow-hidden bg-slate-900/50 p-4 flex items-center justify-center"
          onClick={() => !isPending && setDeletingWorker(null)}
        >
          <div
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-xl bg-white p-5 shadow-xl space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">Delete Worker to Backup Archive?</h3>
                <p className="text-slate-600 leading-relaxed">
                  Are you sure you want to delete{" "}
                  <strong className="text-slate-900">{deletingWorker.full_name}</strong>{" "}
                  (<span className="font-mono">{deletingWorker.worker_code}</span>)? They will be
                  removed from active attendance and payroll lists, while{" "}
                  <strong className="text-slate-800">
                    all profile, bank, attendance, and salary records will remain safely preserved in Deleted Backup
                  </strong>{" "}
                  for future reference.
                </p>
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Exit / Deletion Reason (Optional)
              </label>
              <input
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="e.g. Left job, Retired, Relocated..."
                className="w-full rounded border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setDeletingWorker(null)}
                className="rounded border border-slate-300 bg-white px-3.5 py-2 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={confirmDeleteWorker}
                className="inline-flex items-center gap-1.5 rounded bg-rose-600 px-3.5 py-2 font-medium text-white hover:bg-rose-700 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {isPending ? "Archiving..." : "Delete & Keep Backup"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRINTABLE A4 DATE-WISE WORKER SALARY SLIP */}
      <PrintFrame
        open={Boolean(printSlip)}
        title={`Salary Slip — ${printSlip?.worker?.full_name ?? ""} (${printSlip?.salary_month ?? ""})`}
        onClose={() => {
          setPrintSlip(null);
          setPrintSlipAttendance(null);
        }}
      >
        {printSlip && (() => {
          const slipWorker: WorkerRow | null =
            printSlip.worker ??
            [...workers, ...deletedWorkers].find((w) => w.id === printSlip.worker_id) ??
            null;
          const slipCalc = slipWorker
            ? calculateWorkerMonthSalary({
              worker: slipWorker,
              salaryMonth: printSlip.salary_month,
              todayIst: todayDate,
              attendance: printSlipAttendance ?? attendance,
              commonLeaves,
            })
            : null;
          const rows = slipCalc?.dailyRows ?? [];
          const splitAt = Math.ceil(rows.length / 2);
          const leftRows = rows.slice(0, splitAt);
          const rightRows = rows.slice(splitAt);
          const totalWorkedHrs =
            Number(printSlip.regular_hours || 0) + Number(printSlip.overtime_hours || 0);
          const grossMonthAmt =
            Number(printSlip.base_earned_inr) + Number(printSlip.overtime_pay_inr);
          const actualAmt = grossMonthAmt + Number(printSlip.allowances_inr || 0);
          const esicAmt = Number(printSlip.esic_inr || 0);
          const advDeduct = Number(printSlip.deductions_inr || 0);
          const advBal = Number(printSlip.advance_balance_inr || 0);

          const statusCode = (st: string) => {
            if (st === "PRESENT") return "P";
            if (st === "HALF_DAY") return "HD";
            if (st === "ABSENT") return "AB";
            if (st === "WEEKLY_OFF") return "WO";
            if (st === "COMMON_LEAVE") return "CL";
            if (st === "OVERTIME_WORK") return "OT";
            return "—";
          };

          const renderDateHalfTable = (halfRows: typeof rows) => (
            <table className="w-full border-collapse border border-slate-500 text-[10px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-500 px-1 py-0.5 text-left">Date</th>
                  <th className="border border-slate-500 px-1 py-0.5 text-center">Day</th>
                  <th className="border border-slate-500 px-1 py-0.5 text-center">St</th>
                  <th className="border border-slate-500 px-1 py-0.5 text-right">Reg</th>
                  <th className="border border-slate-500 px-1 py-0.5 text-right">OT</th>
                  <th className="border border-slate-500 px-1 py-0.5 text-right">Tot</th>
                </tr>
              </thead>
              <tbody>
                {halfRows.map((d) => (
                  <tr
                    key={d.dateStr}
                    className={
                      d.status === "COMMON_LEAVE" || d.isCommonLeave
                        ? "bg-green-50"
                        : d.isWeeklyOffDay
                          ? "bg-amber-50"
                          : ""
                    }
                  >
                    <td className="border border-slate-400 px-1 py-0.5 font-mono">
                      {d.dateStr.slice(8)}/{d.dateStr.slice(5, 7)}
                    </td>
                    <td className="border border-slate-400 px-1 py-0.5 text-center">
                      {d.dayShort}
                    </td>
                    <td className="border border-slate-400 px-1 py-0.5 text-center font-semibold">
                      {statusCode(d.status)}
                    </td>
                    <td className="border border-slate-400 px-1 py-0.5 text-right num">
                      {d.regularHours}
                    </td>
                    <td className="border border-slate-400 px-1 py-0.5 text-right num">
                      {d.overtimeHours}
                    </td>
                    <td className="border border-slate-400 px-1 py-0.5 text-right num font-semibold">
                      {d.totalWorkedHours}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          );

          return (
            <div className="min-h-[272mm] flex flex-col justify-between text-xs border-2 border-slate-700 p-4">
              <div className="space-y-3">
                <div className="text-center border-b border-slate-600 pb-2">
                  <div className="text-base font-bold uppercase tracking-wide">
                    M/S JAI ENGINEERING AND REPAIRING WORKS
                  </div>
                  <div className="text-[10px]">
                    Gat No. 505, A/Post Palshi, Shirwal, Tal - Khandala, Dist - Satara - 412801
                  </div>
                  <div className="mt-1 font-bold text-xs underline uppercase">
                    DATE-WISE SALARY SLIP — {printSlip.salary_month}
                  </div>
                </div>

                <div className="grid grid-cols-2 border border-slate-600 text-[10.5px]">
                  <div className="p-2 border-r border-slate-600 space-y-0.5">
                    <div>
                      Employee Name: <strong>{slipWorker?.full_name}</strong>
                    </div>
                    <div>
                      Worker Code:{" "}
                      <strong className="font-mono">{slipWorker?.worker_code}</strong> ·{" "}
                      <span>{slipWorker?.designation}</span>
                    </div>
                    <div>
                      Per Day Rate:{" "}
                      <strong className="num">
                        ₹{Number(printSlip.per_day_rate_inr || slipCalc?.perDayRate || 0).toFixed(0)}
                      </strong>{" "}
                      · Rate/Hr:{" "}
                      <strong className="num">
                        ₹{Number(printSlip.rate_per_hour_inr || slipCalc?.ratePerHour || 0).toFixed(2)}
                      </strong>
                    </div>
                  </div>
                  <div className="p-2 space-y-0.5">
                    <div>
                      Bank: <strong>{slipWorker?.bank?.bank_name ?? "Cash / N/A"}</strong> (
                      {slipWorker?.bank?.account_type ?? "SAVING"})
                    </div>
                    <div>
                      A/C No.:{" "}
                      <strong className="font-mono">
                        {slipWorker?.bank?.account_number ?? "—"}
                      </strong>{" "}
                      · IFSC:{" "}
                      <strong className="font-mono">
                        {slipWorker?.bank?.ifsc_code ?? "—"}
                      </strong>
                    </div>
                    <div>
                      Status: <strong>{printSlip.payment_status}</strong>
                      {printSlip.payment_date ? ` · Paid Date: ${printSlip.payment_date}` : ""}
                    </div>
                  </div>
                </div>

                {/* Date-Wise Attendance & Earnings Breakdown */}
                <div>
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-slate-700 mb-1">
                    <span>Date-Wise Working Hours &amp; Daily Wage Breakdown</span>
                    <span>P=Present · HD=Half · AB=Absent · WO=Tue Off · CL=Leave · OT=Extra</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 items-start">
                    {renderDateHalfTable(leftRows)}
                    {renderDateHalfTable(rightRows)}
                  </div>
                </div>

                {/* Summary Counts & Earnings / Deductions */}
                <table className="w-full border-collapse border border-slate-600 text-[11px]">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-600 p-1.5 text-left">Earnings Summary</th>
                      <th className="border border-slate-600 p-1.5 text-right w-28">Amount (₹)</th>
                      <th className="border border-slate-600 p-1.5 text-left">
                        Deductions &amp; Advance
                      </th>
                      <th className="border border-slate-600 p-1.5 text-right w-28">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-600 p-1.5">
                        Regular Hours ({printSlip.regular_hours} hrs)
                      </td>
                      <td className="border border-slate-600 p-1.5 text-right num">
                        {Number(printSlip.base_earned_inr).toFixed(2)}
                      </td>
                      <td className="border border-slate-600 p-1.5">ESIC (0.75%)</td>
                      <td className="border border-slate-600 p-1.5 text-right num">
                        {esicAmt.toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-600 p-1.5">
                        Overtime / Extra Hours ({printSlip.overtime_hours} hrs)
                      </td>
                      <td className="border border-slate-600 p-1.5 text-right num">
                        {Number(printSlip.overtime_pay_inr).toFixed(2)}
                      </td>
                      <td className="border border-slate-600 p-1.5">
                        Advance / Light Bill / Deductions
                      </td>
                      <td className="border border-slate-600 p-1.5 text-right num">
                        {advDeduct.toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-600 p-1.5">
                        Allowances / Old Balance Adj. (Total Hrs: {totalWorkedHrs.toFixed(1)})
                      </td>
                      <td className="border border-slate-600 p-1.5 text-right num">
                        {Number(printSlip.allowances_inr).toFixed(2)}
                      </td>
                      <td className="border border-slate-600 p-1.5">
                        Running Advance Balance (Info)
                      </td>
                      <td className="border border-slate-600 p-1.5 text-right num font-semibold">
                        {advBal > 0 ? `₹${advBal.toLocaleString("en-IN")}` : "NIL"}
                      </td>
                    </tr>
                    <tr className="bg-slate-50 font-semibold">
                      <td className="border border-slate-600 p-1.5">
                        Actual Gross (Month Amt + Adj)
                      </td>
                      <td className="border border-slate-600 p-1.5 text-right num">
                        {actualAmt.toFixed(2)}
                      </td>
                      <td className="border border-slate-600 p-1.5">Total Minus (ESIC + Adv)</td>
                      <td className="border border-slate-600 p-1.5 text-right num">
                        {(esicAmt + advDeduct).toFixed(2)}
                      </td>
                    </tr>
                    <tr className="bg-emerald-50 font-bold">
                      <td colSpan={3} className="border border-slate-600 p-2 text-right">
                        NET PAYABLE / BANK TRANSFER (FINAL AMOUNT)
                      </td>
                      <td className="border border-slate-600 p-2 text-right num text-sm">
                        ₹{Number(printSlip.net_payable_inr).toLocaleString("en-IN")}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="flex flex-wrap justify-between gap-2 text-[10.5px]">
                  <div className="font-semibold">
                    In Words: {inrAmountToWords(Number(printSlip.net_payable_inr))}
                  </div>
                  {printSlip.notes && (
                    <div className="text-slate-700">Remarks: {printSlip.notes}</div>
                  )}
                </div>
              </div>

              <div className="flex justify-between items-end pt-5 border-t border-slate-400 text-[10.5px] font-semibold">
                <div>Employee Signature</div>
                <CompanyStamp label="HR / Accounts" />
                <div>For JAI ENGINEERING &amp; REPAIRING WORKS</div>
              </div>
            </div>
          );
        })()}
      </PrintFrame>

      {/* PRINTABLE A4 A/C PAYMENT DETAILS SHEET */}
      <PrintFrame
        open={printAcSheet}
        title={`A/C Payment Details — ${targetMonth}`}
        onClose={() => setPrintAcSheet(false)}
      >
        {printAcSheet && (() => {
          const grandTotals = salaryRecords.reduce(
            (acc, r) => {
              const gross =
                Number(r.base_earned_inr) +
                Number(r.overtime_pay_inr) +
                Number(r.allowances_inr);
              const esic = Number(r.esic_inr || 0);
              const ded = Number(r.deductions_inr || 0);
              return {
                salary: acc.salary + gross,
                advBal: acc.advBal + Number(r.advance_balance_inr || 0),
                minus: acc.minus + esic + ded,
                bank: acc.bank + Number(r.net_payable_inr || 0),
              };
            },
            { salary: 0, advBal: 0, minus: 0, bank: 0 }
          );

          return (
            <div className="min-h-[272mm] flex flex-col justify-between text-[10px] border-2 border-slate-700 p-4">
              <div className="space-y-3">
                <div className="text-center border-b border-slate-600 pb-2">
                  <div className="text-base font-bold uppercase tracking-wide">
                    M/S JAI ENGINEERING AND REPAIRING WORKS
                  </div>
                  <div className="text-[10px]">
                    Gat No. 505, A/Post Palshi, Shirwal, Tal - Khandala, Dist - Satara - 412801
                  </div>
                  <div className="mt-1 font-bold text-xs underline uppercase">
                    A/C PAYMENT DETAILS — {targetMonth}
                  </div>
                </div>

                <table className="w-full border-collapse border border-slate-600 text-[9.5px]">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-600 p-1 text-center">Sr</th>
                      <th className="border border-slate-600 p-1 text-left">Name</th>
                      <th className="border border-slate-600 p-1 text-left">A/C Name</th>
                      <th className="border border-slate-600 p-1 text-left">A/C No &amp; IFSC</th>
                      <th className="border border-slate-600 p-1 text-left">Bank / Branch</th>
                      <th className="border border-slate-600 p-1 text-right">Salary (₹)</th>
                      <th className="border border-slate-600 p-1 text-right">Adv. Bal</th>
                      <th className="border border-slate-600 p-1 text-right">Adv/ESIC Minus</th>
                      <th className="border border-slate-600 p-1 text-right">Bank (₹)</th>
                      <th className="border border-slate-600 p-1 text-center">Pay Date</th>
                      <th className="border border-slate-600 p-1 text-left">Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salaryRecords.map((r, idx) => {
                      const gross =
                        Number(r.base_earned_inr) +
                        Number(r.overtime_pay_inr) +
                        Number(r.allowances_inr);
                      const minus = Number(r.esic_inr || 0) + Number(r.deductions_inr || 0);
                      const advBal = Number(r.advance_balance_inr || 0);
                      return (
                        <tr key={r.id}>
                          <td className="border border-slate-500 p-1 text-center">{idx + 1}</td>
                          <td className="border border-slate-500 p-1 font-semibold">
                            {r.worker?.full_name}
                          </td>
                          <td className="border border-slate-500 p-1">
                            {r.worker?.bank?.account_holder_name ?? "—"}
                          </td>
                          <td className="border border-slate-500 p-1 font-mono">
                            <div>{r.worker?.bank?.account_number ?? "—"}</div>
                            <div>{r.worker?.bank?.ifsc_code ?? "—"}</div>
                          </td>
                          <td className="border border-slate-500 p-1">
                            {r.worker?.bank
                              ? `${r.worker.bank.bank_name}${r.worker.bank.branch_name ? ` - ${r.worker.bank.branch_name}` : ""}`
                              : "Cash"}
                          </td>
                          <td className="border border-slate-500 p-1 text-right num">
                            {Math.round(gross).toLocaleString("en-IN")}
                          </td>
                          <td className="border border-slate-500 p-1 text-right num">
                            {advBal > 0 ? advBal.toLocaleString("en-IN") : "NIL"}
                          </td>
                          <td className="border border-slate-500 p-1 text-right num">
                            {minus.toFixed(0)}
                          </td>
                          <td className="border border-slate-500 p-1 text-right num font-bold">
                            {Number(r.net_payable_inr).toLocaleString("en-IN")}
                          </td>
                          <td className="border border-slate-500 p-1 text-center font-mono">
                            {r.payment_date ?? "—"}
                          </td>
                          <td className="border border-slate-500 p-1">{r.notes ?? ""}</td>
                        </tr>
                      );
                    })}
                    <tr className="bg-slate-100 font-bold">
                      <td colSpan={5} className="border border-slate-600 p-1.5 text-right">
                        TOTAL
                      </td>
                      <td className="border border-slate-600 p-1.5 text-right num">
                        ₹{Math.round(grandTotals.salary).toLocaleString("en-IN")}
                      </td>
                      <td className="border border-slate-600 p-1.5 text-right num">
                        ₹{Math.round(grandTotals.advBal).toLocaleString("en-IN")}
                      </td>
                      <td className="border border-slate-600 p-1.5 text-right num">
                        ₹{Math.round(grandTotals.minus).toLocaleString("en-IN")}
                      </td>
                      <td className="border border-slate-600 p-1.5 text-right num">
                        ₹{Math.round(grandTotals.bank).toLocaleString("en-IN")}
                      </td>
                      <td colSpan={2} className="border border-slate-600 p-1.5" />
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="flex justify-between items-end pt-6 border-t border-slate-400 text-[10.5px] font-semibold">
                <div>Prepared By (Accounts)</div>
                <CompanyStamp label="Authorized Signatory" />
                <div>For JAI ENGINEERING &amp; REPAIRING WORKS</div>
              </div>
            </div>
          );
        })()}
      </PrintFrame>
    </div>
  );
}
