import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  decodeSalaryNotesAndExtra,
  decodeWorkerNotesAndExtra,
} from "@/lib/utils/worker-extra";

export interface WorkerBankRow {
  id: string;
  worker_id: string;
  account_holder_name: string;
  bank_name: string;
  branch_name: string | null;
  account_number: string;
  account_type?: "SAVING" | "CURRENT";
  ifsc_code: string;
  upi_id: string | null;
}

export interface WorkerRow {
  id: string;
  worker_code: string;
  full_name: string;
  photo_url: string | null;
  phone: string | null;
  alternate_phone: string | null;
  emergency_contact_name: string | null;
  date_of_birth: string | null;
  joining_date: string | null;
  designation: string;
  assigned_machine: string | null;
  address: string | null;
  permanent_address: string | null;
  aadhar_no: string | null;
  pan_no: string | null;
  shoes_size: string | null;
  shirt_size: string | null;
  pant_size: string | null;
  education: string | null;
  work_experience: string | null;
  salary_type: "MONTHLY" | "DAILY" | "HOURLY";
  base_salary_inr: number;
  standard_shift_hours: number;
  overtime_rate_per_hour: number;
  weekly_off_day: number;
  esic_applicable: boolean;
  advance_balance_inr: number;
  is_active: boolean;
  deleted_at: string | null;
  deleted_by: string | null;
  deletion_reason: string | null;
  notes: string | null;
  bank?: WorkerBankRow | null;
}

export interface CommonLeaveRow {
  id: string;
  leave_date: string;
  title: string;
  is_paid: boolean;
  notes: string | null;
}

export interface WorkerAttendanceRow {
  id: string;
  worker_id: string;
  attendance_date: string;
  status:
    | "PRESENT"
    | "HALF_DAY"
    | "ABSENT"
    | "WEEKLY_OFF"
    | "COMMON_LEAVE"
    | "OVERTIME_WORK";
  regular_hours: number;
  overtime_hours: number;
  is_tuesday_work: boolean;
  remarks: string | null;
}

export interface WorkerSalaryRecordRow {
  id: string;
  worker_id: string;
  salary_month: string;
  total_days_in_month: number;
  present_days: number;
  half_days: number;
  absent_days: number;
  weekly_off_days: number;
  common_leave_days: number;
  regular_hours: number;
  overtime_hours: number;
  per_day_rate_inr: number;
  rate_per_hour_inr: number;
  base_earned_inr: number;
  overtime_pay_inr: number;
  allowances_inr: number;
  esic_inr: number;
  deductions_inr: number;
  advance_balance_inr: number;
  net_payable_inr: number;
  payment_status: "DRAFT" | "APPROVED" | "PAID";
  payment_date: string | null;
  payment_ref: string | null;
  notes: string | null;
  worker?: WorkerRow | null;
}

export interface BirthdayWorker {
  id: string;
  worker_code: string;
  full_name: string;
  designation: string;
  assigned_machine: string | null;
  date_of_birth: string;
}

async function fetchCachedActiveWorkerMeta(): Promise<
  (BirthdayWorker & { is_active: boolean; deleted_at: string | null })[]
> {
  "use cache";
  cacheTag("hrms-workers");
  cacheLife("hours");

  const admin = createSupabaseAdminClient();
  if (!admin) return [];

  const { data } = await admin
    .from("workers")
    .select("id, worker_code, full_name, designation, assigned_machine, date_of_birth, is_active, deleted_at")
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("full_name", { ascending: true });

  return (data ?? []) as (BirthdayWorker & { is_active: boolean; deleted_at: string | null })[];
}

export async function getTodayBirthdayWorkers(): Promise<BirthdayWorker[]> {
  if (!isSupabaseConfigured()) return [];

  // Current IST (Asia/Kolkata) MM-DD
  const istParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const month = istParts.find((p) => p.type === "month")?.value ?? "";
  const day = istParts.find((p) => p.type === "day")?.value ?? "";
  const mmdd = `${month}-${day}`;

  if (createSupabaseAdminClient()) {
    const active = await fetchCachedActiveWorkerMeta();
    return active.filter((w) => w.date_of_birth && w.date_of_birth.slice(5, 10) === mmdd);
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("workers")
    .select("id, worker_code, full_name, designation, assigned_machine, date_of_birth")
    .eq("is_active", true)
    .is("deleted_at", null)
    .not("date_of_birth", "is", null);

  return ((data ?? []) as BirthdayWorker[]).filter(
    (w) => w.date_of_birth && w.date_of_birth.slice(5, 10) === mmdd
  );
}

export interface OperatorOption {
  id: string;
  worker_code: string;
  full_name: string;
  assigned_machine: string | null;
}

export async function listActiveOperators(): Promise<OperatorOption[]> {
  if (!isSupabaseConfigured()) return [];

  if (createSupabaseAdminClient()) {
    const active = await fetchCachedActiveWorkerMeta();
    return active.map(({ id, worker_code, full_name, assigned_machine }) => ({
      id,
      worker_code,
      full_name,
      assigned_machine,
    }));
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("workers")
    .select("id, worker_code, full_name, assigned_machine")
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("full_name", { ascending: true });

  return (data ?? []) as OperatorOption[];
}

export type RawWorkerWithBank = WorkerRow & {
  bank?: WorkerBankRow | WorkerBankRow[] | null;
};

export function normalizeWorkerRow(w: RawWorkerWithBank): WorkerRow {
  const rawBank = Array.isArray(w.bank) ? (w.bank[0] ?? null) : (w.bank ?? null);
  const { notes: cleanNotes, extra } = decodeWorkerNotesAndExtra(w.notes);
  return {
    ...w,
    photo_url: w.photo_url ?? extra.photo_url ?? null,
    permanent_address: w.permanent_address ?? extra.permanent_address ?? null,
    emergency_contact_name:
      w.emergency_contact_name ?? extra.emergency_contact_name ?? null,
    shoes_size: w.shoes_size ?? extra.shoes_size ?? null,
    shirt_size: w.shirt_size ?? extra.shirt_size ?? null,
    pant_size: w.pant_size ?? extra.pant_size ?? null,
    education: w.education ?? extra.education ?? null,
    work_experience: w.work_experience ?? extra.work_experience ?? null,
    esic_applicable: Boolean(w.esic_applicable ?? extra.esic_applicable ?? false),
    advance_balance_inr: Number(w.advance_balance_inr ?? extra.advance_balance_inr ?? 0),
    deleted_at: w.deleted_at ?? null,
    deleted_by: w.deleted_by ?? null,
    deletion_reason: w.deletion_reason ?? null,
    notes: cleanNotes,
    bank: rawBank
      ? {
          ...rawBank,
          account_type: rawBank.account_type ?? extra.bank_account_type ?? "SAVING",
        }
      : null,
  };
}

export function normalizeSalaryRecordRow(
  s: WorkerSalaryRecordRow & { worker?: RawWorkerWithBank | null }
): WorkerSalaryRecordRow {
  const { notes: cleanNotes, extra } = decodeSalaryNotesAndExtra(s.notes);
  const normWorker = s.worker ? normalizeWorkerRow(s.worker) : null;
  const shiftHrs = Math.max(1, Number(normWorker?.standard_shift_hours || 8));
  const fallbackPerDay =
    normWorker?.salary_type === "HOURLY"
      ? Number(normWorker.base_salary_inr || 0) * shiftHrs
      : normWorker?.salary_type === "MONTHLY"
        ? Number(normWorker.base_salary_inr || 0) / Math.max(1, s.total_days_in_month || 30)
        : Number(normWorker?.base_salary_inr || 0);
  const perDayRate = Number(s.per_day_rate_inr ?? extra.per_day_rate_inr ?? fallbackPerDay);
  const ratePerHour = Number(
    s.rate_per_hour_inr ?? extra.rate_per_hour_inr ?? perDayRate / shiftHrs
  );
  return {
    ...s,
    per_day_rate_inr: Number(perDayRate.toFixed(2)),
    rate_per_hour_inr: Number(ratePerHour.toFixed(4)),
    esic_inr: Number(s.esic_inr ?? extra.esic_inr ?? 0),
    advance_balance_inr: Number(
      s.advance_balance_inr ?? extra.advance_balance_inr ?? normWorker?.advance_balance_inr ?? 0
    ),
    notes: cleanNotes,
    worker: normWorker,
  };
}

export async function getHrmsDashboardData(monthStr?: string) {
  const istNow = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const targetMonth = monthStr && /^\d{4}-\d{2}$/.test(monthStr) ? monthStr : istNow.slice(0, 7);

  if (!isSupabaseConfigured()) {
    return {
      source: "preview" as const,
      targetMonth,
      todayDate: istNow,
      workers: [] as WorkerRow[],
      deletedWorkers: [] as WorkerRow[],
      commonLeaves: [] as CommonLeaveRow[],
      attendance: [] as WorkerAttendanceRow[],
      salaryRecords: [] as WorkerSalaryRecordRow[],
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      source: "preview" as const,
      targetMonth,
      todayDate: istNow,
      workers: [] as WorkerRow[],
      deletedWorkers: [] as WorkerRow[],
      commonLeaves: [] as CommonLeaveRow[],
      attendance: [] as WorkerAttendanceRow[],
      salaryRecords: [] as WorkerSalaryRecordRow[],
    };
  }

  const [y, m] = targetMonth.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const monthStart = `${targetMonth}-01`;
  const monthEnd = `${targetMonth}-${String(lastDay).padStart(2, "0")}`;

  const [{ data: workers }, { data: leaves }, { data: attendance }, { data: salaries }] =
    await Promise.all([
      supabase
        .from("workers")
        .select("*, bank:worker_bank_details(*)")
        .order("worker_code", { ascending: true }),
      supabase.from("common_leaves").select("*").order("leave_date", { ascending: true }),
      supabase
        .from("worker_attendance")
        .select("*")
        .gte("attendance_date", monthStart)
        .lte("attendance_date", monthEnd)
        .order("attendance_date", { ascending: false }),
      supabase
        .from("worker_salary_records")
        .select("*, worker:workers(*, bank:worker_bank_details(*))")
        .eq("salary_month", targetMonth)
        .order("created_at", { ascending: false }),
    ]);

  const allNormalizedWorkers = ((workers ?? []) as unknown as RawWorkerWithBank[]).map(
    normalizeWorkerRow
  );
  const normalizedWorkers = allNormalizedWorkers.filter((w) => !w.deleted_at);
  const deletedWorkers = allNormalizedWorkers
    .filter((w) => Boolean(w.deleted_at))
    .sort((a, b) => (b.deleted_at ?? "").localeCompare(a.deleted_at ?? ""));

  const normalizedSalaries = (
    (salaries ?? []) as unknown as (WorkerSalaryRecordRow & {
      worker?: RawWorkerWithBank | null;
    })[]
  ).map(normalizeSalaryRecordRow);

  return {
    source: "supabase" as const,
    targetMonth,
    todayDate: istNow,
    workers: normalizedWorkers,
    deletedWorkers,
    commonLeaves: (leaves ?? []) as CommonLeaveRow[],
    attendance: (attendance ?? []) as WorkerAttendanceRow[],
    salaryRecords: normalizedSalaries,
  };
}
