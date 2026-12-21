"use server";

import { revalidatePath } from "next/cache";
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
  decodeWorkerNotesAndExtra,
  encodeWorkerNotesWithExtra,
  isMissingColumnError,
  type WorkerExtraMetadata,
} from "@/lib/utils/worker-extra";

function revalidateHrms() {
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

export async function deleteWorkerAction(workerId: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase not configured." };
  try {
    await requireAuthorizedStaff(["ADMIN"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { error } = await supabase.from("workers").delete().eq("id", workerId);
  if (error) return { ok: false, error: error.message };

  revalidateHrms();
  return { ok: true };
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

  // Automatically assign COMMON_LEAVE to all active workers for this date
  const { data: activeWorkers } = await supabase
    .from("workers")
    .select("id, standard_shift_hours")
    .eq("is_active", true);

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
      supabase.from("workers").select("*").eq("is_active", true),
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

  const paidCommonLeaveDates = new Set(
    (leaves ?? []).filter((l) => l.is_paid).map((l) => l.leave_date)
  );
  const existingMap = new Map((existing ?? []).map((r) => [r.worker_id, r]));

  const records = workers.map((w) => {
    const wAtt = (attendance ?? []).filter((a) => a.worker_id === w.id);
    const attByDate = new Map(wAtt.map((a) => [a.attendance_date, a]));

    let presentDays = 0;
    let halfDays = 0;
    let absentDays = 0;
    let weeklyOffDays = 0;
    let commonLeaveDays = 0;
    let regHours = 0;
    let otHours = 0;

    for (let day = 1; day <= totalDays; day++) {
      const dateStr = `${salaryMonth}-${String(day).padStart(2, "0")}`;
      const dow = new Date(y, m - 1, day).getDay();
      const rec = attByDate.get(dateStr);

      if (rec) {
        regHours += Number(rec.regular_hours || 0);
        otHours += Number(rec.overtime_hours || 0);
        if (rec.status === "PRESENT") presentDays += 1;
        else if (rec.status === "HALF_DAY") halfDays += 1;
        else if (rec.status === "ABSENT") absentDays += 1;
        else if (rec.status === "WEEKLY_OFF") weeklyOffDays += 1;
        else if (rec.status === "COMMON_LEAVE") commonLeaveDays += 1;
        else if (rec.status === "OVERTIME_WORK") {
          // Tuesday / Weekly-off work is purely hour-based OT, still counts weekly off
          if (dow === (w.weekly_off_day ?? 2)) weeklyOffDays += 1;
          else presentDays += 1;
        }
      } else if (dateStr <= todayIst && paidCommonLeaveDates.has(dateStr)) {
        commonLeaveDays += 1;
      } else if (dateStr <= todayIst && dow === (w.weekly_off_day ?? 2)) {
        // Only credit a past/today Weekly Off if the worker actually worked in that week
        const winStart = day > 6 ? day - 6 : day + 1;
        const winEnd = day > 6 ? day - 1 : Math.min(totalDays, day + 6);
        let workedInWeek = false;
        for (let wd = winStart; wd <= winEnd; wd++) {
          const wDate = `${salaryMonth}-${String(wd).padStart(2, "0")}`;
          if (wDate > todayIst) continue;
          const wRec = attByDate.get(wDate);
          if (
            wRec &&
            (wRec.status === "PRESENT" ||
              wRec.status === "HALF_DAY" ||
              (wRec.status === "OVERTIME_WORK" &&
                new Date(y, m - 1, wd).getDay() !== (w.weekly_off_day ?? 2)))
          ) {
            workedInWeek = true;
            break;
          }
        }
        if (workedInWeek) weeklyOffDays += 1;
      }
    }

    const hasWorkedInMonth = presentDays > 0 || halfDays > 0 || regHours > 0;
    const effectiveWeeklyOffDays = hasWorkedInMonth ? weeklyOffDays : 0;
    const effectiveCommonLeaveDays = hasWorkedInMonth ? commonLeaveDays : 0;
    const paidDays = hasWorkedInMonth
      ? presentDays + halfDays * 0.5 + effectiveCommonLeaveDays + effectiveWeeklyOffDays
      : 0;
    const baseSalary = Number(w.base_salary_inr || 0);
    const shiftHrs = Number(w.standard_shift_hours || 8);

    let baseEarned = 0;
    let defaultOtRate = Number(w.overtime_rate_per_hour || 0);
    if (hasWorkedInMonth) {
      if (w.salary_type === "MONTHLY") {
        baseEarned = (baseSalary / totalDays) * paidDays;
        if (defaultOtRate <= 0) defaultOtRate = baseSalary / (totalDays * shiftHrs);
      } else if (w.salary_type === "DAILY") {
        baseEarned = baseSalary * paidDays;
        if (defaultOtRate <= 0) defaultOtRate = baseSalary / shiftHrs;
      } else {
        baseEarned = baseSalary * regHours;
        if (defaultOtRate <= 0) defaultOtRate = baseSalary;
      }
    } else if (defaultOtRate <= 0) {
      if (w.salary_type === "MONTHLY") defaultOtRate = baseSalary / (totalDays * shiftHrs);
      else if (w.salary_type === "DAILY") defaultOtRate = baseSalary / shiftHrs;
      else defaultOtRate = baseSalary;
    }

    const otPay = otHours * defaultOtRate;
    const prev = existingMap.get(w.id);
    const allowances = Number(prev?.allowances_inr ?? 0);
    const deductions = Number(prev?.deductions_inr ?? 0);
    const net = Math.max(0, Math.round(baseEarned + otPay + allowances - deductions));

    return {
      worker_id: w.id,
      salary_month: salaryMonth,
      total_days_in_month: totalDays,
      present_days: presentDays,
      half_days: halfDays,
      absent_days: absentDays,
      weekly_off_days: effectiveWeeklyOffDays,
      common_leave_days: effectiveCommonLeaveDays,
      regular_hours: Number(regHours.toFixed(2)),
      overtime_hours: Number(otHours.toFixed(2)),
      base_earned_inr: Number(baseEarned.toFixed(2)),
      overtime_pay_inr: Number(otPay.toFixed(2)),
      allowances_inr: allowances,
      deductions_inr: deductions,
      net_payable_inr: net,
      payment_status: prev?.payment_status ?? "DRAFT",
      payment_date: prev?.payment_date ?? null,
      payment_ref: prev?.payment_ref ?? null,
      notes: prev?.notes ?? null,
      generated_by: actorId,
    };
  });

  const { error } = await supabase
    .from("worker_salary_records")
    .upsert(records, { onConflict: "worker_id,salary_month" });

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
    .select("base_earned_inr, overtime_pay_inr")
    .eq("worker_id", d.worker_id)
    .eq("salary_month", d.salary_month)
    .single();

  if (!rec) return { ok: false, error: "Salary record not found." };

  const net = Math.max(
    0,
    Math.round(
      Number(rec.base_earned_inr) +
        Number(rec.overtime_pay_inr) +
        d.allowances_inr -
        d.deductions_inr
    )
  );

  const { error } = await supabase
    .from("worker_salary_records")
    .update({
      allowances_inr: d.allowances_inr,
      deductions_inr: d.deductions_inr,
      net_payable_inr: net,
      payment_status: d.payment_status,
      payment_date: d.payment_date || null,
      payment_ref: d.payment_ref || null,
      notes: d.notes || null,
    })
    .eq("worker_id", d.worker_id)
    .eq("salary_month", d.salary_month);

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
