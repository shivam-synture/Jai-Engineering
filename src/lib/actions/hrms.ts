"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { requireAuthorizedStaff } from "@/lib/dal/auth";
import {
  attendanceEntrySchema,
  bulkAttendanceSchema,
  commonLeaveInputSchema,
  salaryUpdateSchema,
  workerInputSchema,
} from "@/lib/validation/hrms-schemas";
import type { ActionResult } from "@/types/erp";
import {
  normalizeSalaryRecordRow,
  type WorkerAttendanceRow,
  type WorkerBankRow,
  type WorkerRow,
  type WorkerSalaryRecordRow,
} from "@/lib/dal/hrms";
import {
  decodeSalaryNotesAndExtra,
  decodeWorkerNotesAndExtra,
  encodeSalaryNotesWithExtra,
  encodeWorkerNotesWithExtra,
  isMissingColumnError,
  type WorkerExtraMetadata,
} from "@/lib/utils/worker-extra";
import {
  calculateWorkerMonthSalary,
  type SalaryAttendanceInput,
} from "@/lib/utils/salary-calc";

function revalidateHrms() {
  updateTag("hrms-workers");
  revalidatePath("/dashboard/hrms");
  revalidatePath("/dashboard");
}

function buildWorkerPayloads(parsedData: ReturnType<typeof workerInputSchema.parse>) {
  const {
    bank,
    photo_url,
    permanent_address,
    emergency_contact_name,
    shoes_size,
    shirt_size,
    pant_size,
    education,
    work_experience,
    esic_applicable,
    advance_balance_inr,
    notes,
    ...core
  } = parsedData;

  const { notes: cleanNotes } = decodeWorkerNotesAndExtra(notes);

  const basePayload = {
    ...core,
    phone: core.phone || null,
    alternate_phone: core.alternate_phone || null,
    date_of_birth: core.date_of_birth || null,
    joining_date: core.joining_date || null,
    assigned_machine: core.assigned_machine || null,
    address: core.address || null,
    aadhar_no: core.aadhar_no || null,
    pan_no: core.pan_no || null,
    notes: cleanNotes,
  };

  const extendedFields = {
    photo_url: photo_url || null,
    permanent_address: permanent_address || null,
    emergency_contact_name: emergency_contact_name || null,
    shoes_size: shoes_size || null,
    shirt_size: shirt_size || null,
    pant_size: pant_size || null,
    education: education || null,
    work_experience: work_experience || null,
    esic_applicable: Boolean(esic_applicable),
    advance_balance_inr: Number(advance_balance_inr || 0),
  };

  const extraMeta: WorkerExtraMetadata = {
    ...extendedFields,
    bank_account_type: bank?.account_type ?? null,
  };

  const fullPayload = { ...basePayload, ...extendedFields };
  const fallbackPayload = {
    ...basePayload,
    notes: encodeWorkerNotesWithExtra(cleanNotes, extraMeta),
  };

  return { bank, fullPayload, fallbackPayload };
}

async function upsertWorkerBank(
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>,
  workerId: string,
  bank: NonNullable<ReturnType<typeof workerInputSchema.parse>["bank"]>
) {
  const baseBank = {
    worker_id: workerId,
    account_holder_name: bank.account_holder_name,
    bank_name: bank.bank_name,
    branch_name: bank.branch_name || null,
    account_number: bank.account_number,
    ifsc_code: bank.ifsc_code,
    upi_id: bank.upi_id || null,
  };

  const { error: bErr } = await supabase
    .from("worker_bank_details")
    .upsert({ ...baseBank, account_type: bank.account_type }, { onConflict: "worker_id" });

  if (bErr && isMissingColumnError(bErr)) {
    const { error: fallbackErr } = await supabase
      .from("worker_bank_details")
      .upsert(baseBank, { onConflict: "worker_id" });
    return fallbackErr;
  }
  return bErr;
}

export async function createWorkerAction(
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  try {
    await requireAuthorizedStaff(["ADMIN", "SUPERVISOR", "ACCOUNTS"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = workerInputSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted Worker fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { bank, fullPayload, fallbackPayload } = buildWorkerPayloads(parsed.data);
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  let { data: worker, error: wErr } = await supabase
    .from("workers")
    .insert(fullPayload)
    .select("id")
    .single();

  if (wErr && isMissingColumnError(wErr)) {
    const retry = await supabase
      .from("workers")
      .insert(fallbackPayload)
      .select("id")
      .single();
    worker = retry.data;
    wErr = retry.error;
  }

  if (wErr || !worker) {
    return { ok: false, error: wErr?.message ?? "Failed to create worker." };
  }

  if (bank) {
    const bErr = await upsertWorkerBank(supabase, worker.id, bank);
    if (bErr) return { ok: false, error: bErr.message };
  }

  revalidateHrms();
  return { ok: true, data: { id: worker.id } };
}

export async function updateWorkerAction(
  workerId: string,
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  try {
    await requireAuthorizedStaff(["ADMIN", "SUPERVISOR", "ACCOUNTS"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = workerInputSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted Worker fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { bank, fullPayload, fallbackPayload } = buildWorkerPayloads(parsed.data);
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  let { error: wErr } = await supabase
    .from("workers")
    .update(fullPayload)
    .eq("id", workerId);

  if (wErr && isMissingColumnError(wErr)) {
    const retry = await supabase
      .from("workers")
      .update(fallbackPayload)
      .eq("id", workerId);
    wErr = retry.error;
  }

  if (wErr) return { ok: false, error: wErr.message };

  if (bank) {
    const bErr = await upsertWorkerBank(supabase, workerId, bank);
    if (bErr) return { ok: false, error: bErr.message };
  } else {
    // Allow removing bank details if unchecked on edit
    await supabase.from("worker_bank_details").delete().eq("worker_id", workerId);
  }

  revalidateHrms();
  return { ok: true, data: { id: workerId } };
}

export async function deleteWorkerAction(
  workerId: string,
  reason?: string
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff(["ADMIN"]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { error } = await supabase
    .from("workers")
    .update({
      deleted_at: new Date().toISOString(),
      deleted_by: actorId,
      deletion_reason: reason?.trim() || null,
      is_active: false,
    })
    .eq("id", workerId);

  if (error) return { ok: false, error: error.message };

  revalidateHrms();
  return { ok: true };
}

export async function restoreWorkerAction(workerId: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  try {
    await requireAuthorizedStaff(["ADMIN"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { error } = await supabase
    .from("workers")
    .update({
      deleted_at: null,
      deleted_by: null,
      deletion_reason: null,
      is_active: true,
    })
    .eq("id", workerId);

  if (error) return { ok: false, error: error.message };

  revalidateHrms();
  return { ok: true };
}

export async function getDeletedWorkerHistoryAction(workerId: string): Promise<
  ActionResult<{
    attendance: WorkerAttendanceRow[];
    salaryRecords: WorkerSalaryRecordRow[];
  }>
> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  try {
    await requireAuthorizedStaff(["ADMIN", "SUPERVISOR", "ACCOUNTS"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const [{ data: attendance, error: aErr }, { data: salaries, error: sErr }] =
    await Promise.all([
      supabase
        .from("worker_attendance")
        .select("*")
        .eq("worker_id", workerId)
        .order("attendance_date", { ascending: false }),
      supabase
        .from("worker_salary_records")
        .select("*, worker:workers(*, bank:worker_bank_details(*))")
        .eq("worker_id", workerId)
        .order("salary_month", { ascending: false }),
    ]);

  if (aErr) return { ok: false, error: aErr.message };
  if (sErr) return { ok: false, error: sErr.message };

  type RawWorkerWithBank = WorkerRow & { bank?: WorkerBankRow | WorkerBankRow[] | null };
  const normalizedSalaries = (
    (salaries ?? []) as unknown as (WorkerSalaryRecordRow & {
      worker?: RawWorkerWithBank | null;
    })[]
  ).map(normalizeSalaryRecordRow);

  return {
    ok: true,
    data: {
      attendance: (attendance ?? []) as WorkerAttendanceRow[],
      salaryRecords: normalizedSalaries,
    },
  };
}

export async function createCommonLeaveAction(
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff(["ADMIN", "SUPERVISOR"]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = commonLeaveInputSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: "Please fix Common Leave fields." };
  }

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { data: leave, error: lErr } = await supabase
    .from("common_leaves")
    .upsert(
      {
        leave_date: d.leave_date,
        title: d.title,
        is_paid: d.is_paid,
        notes: d.notes || null,
        created_by: actorId,
      },
      { onConflict: "leave_date" }
    )
    .select("id")
    .single();

  if (lErr || !leave) {
    return { ok: false, error: lErr?.message ?? "Failed to save Common Leave." };
  }

  // Automatically assign COMMON_LEAVE to all active non-deleted workers for this date
  const { data: activeWorkers } = await supabase
    .from("workers")
    .select("id, standard_shift_hours")
    .eq("is_active", true)
    .is("deleted_at", null);

  if (activeWorkers && activeWorkers.length > 0) {
    await supabase.from("worker_attendance").upsert(
      activeWorkers.map((w) => ({
        worker_id: w.id,
        attendance_date: d.leave_date,
        status: "COMMON_LEAVE",
        regular_hours: d.is_paid ? Number(w.standard_shift_hours ?? 8) : 0,
        overtime_hours: 0,
        is_tuesday_work: false,
        remarks: `Common Leave: ${d.title}`,
        marked_by: actorId,
      })),
      { onConflict: "worker_id,attendance_date" }
    );
  }

  revalidateHrms();
  return { ok: true, data: { id: leave.id } };
}

export async function deleteCommonLeaveAction(leaveId: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  try {
    await requireAuthorizedStaff(["ADMIN", "SUPERVISOR"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { data: leave } = await supabase
    .from("common_leaves")
    .select("leave_date")
    .eq("id", leaveId)
    .single();

  const { error } = await supabase.from("common_leaves").delete().eq("id", leaveId);
  if (error) return { ok: false, error: error.message };

  if (leave?.leave_date) {
    await supabase
      .from("worker_attendance")
      .delete()
      .eq("attendance_date", leave.leave_date)
      .eq("status", "COMMON_LEAVE");
  }

  revalidateHrms();
  return { ok: true };
}

export async function saveBulkAttendanceAction(payload: unknown): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff(["ADMIN", "SUPERVISOR"]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = bulkAttendanceSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: "Invalid attendance entries." };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const rows = parsed.data.entries.map((e) => ({
    worker_id: e.worker_id,
    attendance_date: e.attendance_date,
    status: e.status,
    regular_hours: e.regular_hours,
    overtime_hours: e.overtime_hours,
    is_tuesday_work: e.is_tuesday_work,
    remarks: e.remarks || null,
    marked_by: actorId,
  }));

  const { error } = await supabase
    .from("worker_attendance")
    .upsert(rows, { onConflict: "worker_id,attendance_date" });

  if (error) return { ok: false, error: error.message };

  revalidateHrms();
  return { ok: true };
}

export async function logOvertimeEntryAction(payload: unknown): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff(["ADMIN", "SUPERVISOR"]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = attendanceEntrySchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: "Please fix Overtime / Extra-Work fields." };
  }

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { error } = await supabase.from("worker_attendance").upsert(
    {
      worker_id: d.worker_id,
      attendance_date: d.attendance_date,
      status: d.status,
      regular_hours: d.regular_hours,
      overtime_hours: d.overtime_hours,
      is_tuesday_work: d.is_tuesday_work,
      remarks: d.remarks || null,
      marked_by: actorId,
    },
    { onConflict: "worker_id,attendance_date" }
  );

  if (error) return { ok: false, error: error.message };

  revalidateHrms();
  return { ok: true };
}

export async function deleteOvertimeEntryAction(id: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  try {
    await requireAuthorizedStaff(["ADMIN", "SUPERVISOR"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  if (!id || typeof id !== "string") {
    return { ok: false, error: "Invalid overtime entry ID." };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { data: row } = await supabase
    .from("worker_attendance")
    .select("id, status, regular_hours")
    .eq("id", id)
    .single();

  if (!row) return { ok: false, error: "Overtime entry not found." };

  if (row.status === "OVERTIME_WORK" || (row.status !== "PRESENT" && row.status !== "HALF_DAY")) {
    const { error } = await supabase.from("worker_attendance").delete().eq("id", id);
    if (error) return { ok: false, error: error.message };
  } else {
    // Preserve regular PRESENT/HALF_DAY attendance and only clear overtime hours
    const { error } = await supabase
      .from("worker_attendance")
      .update({ overtime_hours: 0, is_tuesday_work: false })
      .eq("id", id);
    if (error) return { ok: false, error: error.message };
  }

  revalidateHrms();
  return { ok: true };
}

export async function generateMonthlySalariesAction(
  salaryMonth: string
): Promise<ActionResult<{ count: number }>> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff(["ADMIN", "ACCOUNTS"]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  if (!/^\d{4}-\d{2}$/.test(salaryMonth)) {
    return { ok: false, error: "Invalid salary month format (YYYY-MM)." };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const [y, m] = salaryMonth.split("-").map(Number);
  const totalDays = new Date(y, m, 0).getDate();
  const monthStart = `${salaryMonth}-01`;
  const monthEnd = `${salaryMonth}-${String(totalDays).padStart(2, "0")}`;
  const todayIst = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());

  const [{ data: workers }, { data: attendance }, { data: leaves }, { data: existing }] =
    await Promise.all([
      supabase.from("workers").select("*").eq("is_active", true).is("deleted_at", null),
      supabase
        .from("worker_attendance")
        .select("*")
        .gte("attendance_date", monthStart)
        .lte("attendance_date", monthEnd),
      supabase
        .from("common_leaves")
        .select("*")
        .gte("leave_date", monthStart)
        .lte("leave_date", monthEnd),
      supabase.from("worker_salary_records").select("*").eq("salary_month", salaryMonth),
    ]);

  if (!workers || workers.length === 0) {
    return { ok: false, error: "No active workers found." };
  }

  const existingMap = new Map((existing ?? []).map((r) => [r.worker_id, r]));

  const records = workers.map((rawWorker) => {
    const { extra: wExtra } = decodeWorkerNotesAndExtra(rawWorker.notes);
    const esicApplicable = Boolean(rawWorker.esic_applicable ?? wExtra.esic_applicable ?? false);
    const workerAdvBal = Number(rawWorker.advance_balance_inr ?? wExtra.advance_balance_inr ?? 0);

    const calc = calculateWorkerMonthSalary({
      worker: {
        id: rawWorker.id,
        salary_type: rawWorker.salary_type,
        base_salary_inr: Number(rawWorker.base_salary_inr || 0),
        standard_shift_hours: Number(rawWorker.standard_shift_hours || 8),
        overtime_rate_per_hour: Number(rawWorker.overtime_rate_per_hour || 0),
        weekly_off_day: rawWorker.weekly_off_day ?? 2,
        esic_applicable: esicApplicable,
        advance_balance_inr: workerAdvBal,
      },
      salaryMonth,
      todayIst,
      attendance: (attendance ?? []) as SalaryAttendanceInput[],
      commonLeaves: (leaves ?? []) as { leave_date: string; title: string; is_paid: boolean }[],
    });

    const prev = existingMap.get(rawWorker.id);
    const { notes: prevCleanNotes, extra: prevSalExtra } = decodeSalaryNotesAndExtra(prev?.notes);
    const allowances = Number(prev?.allowances_inr ?? 0);
    const deductions = Number(prev?.deductions_inr ?? 0);
    const actualAmount = calc.monthAmountInr + allowances;
    const prevEsic = Number(prev?.esic_inr ?? prevSalExtra.esic_inr ?? 0);
    const esic = esicApplicable ? Number((actualAmount * 0.0075).toFixed(2)) : prevEsic;
    const advBalance = Number(
      prev?.advance_balance_inr ?? prevSalExtra.advance_balance_inr ?? workerAdvBal
    );
    const net = Math.max(0, Math.round(actualAmount - esic - deductions));

    return {
      full: {
        worker_id: rawWorker.id,
        salary_month: salaryMonth,
        total_days_in_month: calc.totalDaysInMonth,
        present_days: calc.presentDays,
        half_days: calc.halfDays,
        absent_days: calc.absentDays,
        weekly_off_days: calc.weeklyOffDays,
        common_leave_days: calc.commonLeaveDays,
        regular_hours: calc.regularHours,
        overtime_hours: calc.overtimeHours,
        per_day_rate_inr: calc.perDayRate,
        rate_per_hour_inr: calc.ratePerHour,
        base_earned_inr: calc.baseEarnedInr,
        overtime_pay_inr: calc.overtimePayInr,
        allowances_inr: allowances,
        esic_inr: esic,
        deductions_inr: deductions,
        advance_balance_inr: advBalance,
        net_payable_inr: net,
        payment_status: prev?.payment_status ?? "DRAFT",
        payment_date: prev?.payment_date ?? null,
        payment_ref: prev?.payment_ref ?? null,
        notes: prevCleanNotes,
        generated_by: actorId,
      },
      fallback: {
        worker_id: rawWorker.id,
        salary_month: salaryMonth,
        total_days_in_month: calc.totalDaysInMonth,
        present_days: calc.presentDays,
        half_days: calc.halfDays,
        absent_days: calc.absentDays,
        weekly_off_days: calc.weeklyOffDays,
        common_leave_days: calc.commonLeaveDays,
        regular_hours: calc.regularHours,
        overtime_hours: calc.overtimeHours,
        base_earned_inr: calc.baseEarnedInr,
        overtime_pay_inr: calc.overtimePayInr,
        allowances_inr: allowances,
        deductions_inr: deductions,
        net_payable_inr: net,
        payment_status: prev?.payment_status ?? "DRAFT",
        payment_date: prev?.payment_date ?? null,
        payment_ref: prev?.payment_ref ?? null,
        notes: encodeSalaryNotesWithExtra(prevCleanNotes, {
          per_day_rate_inr: calc.perDayRate,
          rate_per_hour_inr: calc.ratePerHour,
          esic_inr: esic,
          advance_balance_inr: advBalance,
        }),
        generated_by: actorId,
      },
    };
  });

  let { error } = await supabase
    .from("worker_salary_records")
    .upsert(
      records.map((r) => r.full),
      { onConflict: "worker_id,salary_month" }
    );

  if (error && isMissingColumnError(error)) {
    const retry = await supabase
      .from("worker_salary_records")
      .upsert(
        records.map((r) => r.fallback),
        { onConflict: "worker_id,salary_month" }
      );
    error = retry.error;
  }

  if (error) return { ok: false, error: error.message };

  revalidateHrms();
  return { ok: true, data: { count: records.length } };
}

export async function updateSalaryRecordAction(payload: unknown): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  try {
    await requireAuthorizedStaff(["ADMIN", "ACCOUNTS"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = salaryUpdateSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Invalid salary update payload." };

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { data: rec } = await supabase
    .from("worker_salary_records")
    .select("*")
    .eq("worker_id", d.worker_id)
    .eq("salary_month", d.salary_month)
    .single();

  if (!rec) return { ok: false, error: "Salary record not found." };

  const { notes: cleanNotes } = decodeSalaryNotesAndExtra(d.notes);
  const { extra: existingExtra } = decodeSalaryNotesAndExtra(rec.notes);
  const net = Math.max(
    0,
    Math.round(
      Number(rec.base_earned_inr) +
        Number(rec.overtime_pay_inr) +
        d.allowances_inr -
        d.esic_inr -
        d.deductions_inr
    )
  );

  let { error } = await supabase
    .from("worker_salary_records")
    .update({
      allowances_inr: d.allowances_inr,
      esic_inr: d.esic_inr,
      deductions_inr: d.deductions_inr,
      advance_balance_inr: d.advance_balance_inr,
      net_payable_inr: net,
      payment_status: d.payment_status,
      payment_date: d.payment_date || null,
      payment_ref: d.payment_ref || null,
      notes: cleanNotes,
    })
    .eq("worker_id", d.worker_id)
    .eq("salary_month", d.salary_month);

  if (error && isMissingColumnError(error)) {
    const retry = await supabase
      .from("worker_salary_records")
      .update({
        allowances_inr: d.allowances_inr,
        deductions_inr: d.deductions_inr,
        net_payable_inr: net,
        payment_status: d.payment_status,
        payment_date: d.payment_date || null,
        payment_ref: d.payment_ref || null,
        notes: encodeSalaryNotesWithExtra(cleanNotes, {
          per_day_rate_inr: Number(rec.per_day_rate_inr ?? existingExtra.per_day_rate_inr ?? 0),
          rate_per_hour_inr: Number(rec.rate_per_hour_inr ?? existingExtra.rate_per_hour_inr ?? 0),
          esic_inr: d.esic_inr,
          advance_balance_inr: d.advance_balance_inr,
        }),
      })
      .eq("worker_id", d.worker_id)
      .eq("salary_month", d.salary_month);
    error = retry.error;
  }

  if (error) return { ok: false, error: error.message };

  revalidateHrms();
  return { ok: true };
}

export async function deleteSalaryRecordAction(id: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  try {
    await requireAuthorizedStaff(["ADMIN", "ACCOUNTS"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  if (!id || typeof id !== "string") {
    return { ok: false, error: "Invalid salary record ID." };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { error } = await supabase
    .from("worker_salary_records")
    .delete()
    .eq("id", id);

  if (error) return { ok: false, error: error.message };

  revalidateHrms();
  return { ok: true };
}
