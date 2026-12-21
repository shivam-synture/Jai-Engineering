export type AttendanceStatusValue =
  | "PRESENT"
  | "HALF_DAY"
  | "ABSENT"
  | "WEEKLY_OFF"
  | "COMMON_LEAVE"
  | "OVERTIME_WORK";

export interface SalaryWorkerInput {
  id: string;
  salary_type: "MONTHLY" | "DAILY" | "HOURLY";
  base_salary_inr: number;
  standard_shift_hours: number;
  overtime_rate_per_hour: number;
  weekly_off_day: number;
  esic_applicable?: boolean;
  advance_balance_inr?: number;
}

export interface SalaryAttendanceInput {
  worker_id: string;
  attendance_date: string;
  status: AttendanceStatusValue;
  regular_hours: number;
  overtime_hours: number;
  remarks?: string | null;
}

export interface DailyBreakdownRow {
  day: number;
  dateStr: string;
  dayOfWeek: number;
  dayShort: string;
  isWeeklyOffDay: boolean;
  isCommonLeave: boolean;
  commonLeaveTitle: string | null;
  status: AttendanceStatusValue | "UNMARKED";
  regularHours: number;
  overtimeHours: number;
  totalWorkedHours: number;
  dayEarningInr: number;
  remarks: string | null;
}

export interface WorkerMonthCalculation {
  totalDaysInMonth: number;
  perDayRate: number;
  ratePerHour: number;
  otRatePerHour: number;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  weeklyOffDays: number;
  commonLeaveDays: number;
  regularHours: number;
  overtimeHours: number;
  totalWorkedHours: number;
  baseEarnedInr: number;
  overtimePayInr: number;
  monthAmountInr: number;
  dailyRows: DailyBreakdownRow[];
}

const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * Computes per-day rate and hourly rate on Daily Basis (matching SALARI_DETAILS_2026-2027.xlsx).
 * - DAILY: perDayRate = base_salary_inr; ratePerHour = perDayRate / standard_shift_hours.
 * - HOURLY: ratePerHour = base_salary_inr; perDayRate = ratePerHour * standard_shift_hours.
 * - Legacy MONTHLY: converted to daily equivalent (base_salary_inr / totalDaysInMonth).
 */
export function getWorkerRates(worker: SalaryWorkerInput, totalDaysInMonth: number) {
  const shiftHours = Math.max(1, Number(worker.standard_shift_hours || 8));
  const rawBase = Math.max(0, Number(worker.base_salary_inr || 0));

  let perDayRate = rawBase;
  let ratePerHour = rawBase / shiftHours;

  if (worker.salary_type === "HOURLY") {
    ratePerHour = rawBase;
    perDayRate = rawBase * shiftHours;
  } else if (worker.salary_type === "MONTHLY") {
    perDayRate = rawBase / Math.max(1, totalDaysInMonth);
    ratePerHour = perDayRate / shiftHours;
  }

  const customOt = Number(worker.overtime_rate_per_hour || 0);
  const otRatePerHour = customOt > 0 ? customOt : ratePerHour;

  return {
    shiftHours,
    perDayRate,
    ratePerHour,
    otRatePerHour,
  };
}

/**
 * Calculates full date-wise and monthly earnings for a worker on Daily Basis:
 * every worked hour (regular + overtime) is multiplied by the hourly rate
 * derived from Per Day Rate / Standard Shift Hours.
 */
export function calculateWorkerMonthSalary(params: {
  worker: SalaryWorkerInput;
  salaryMonth: string;
  todayIst: string;
  attendance: SalaryAttendanceInput[];
  commonLeaves: { leave_date: string; title: string; is_paid: boolean }[];
}): WorkerMonthCalculation {
  const { worker, salaryMonth, todayIst, attendance, commonLeaves } = params;
  const [y, m] = salaryMonth.split("-").map(Number);
  const totalDaysInMonth = new Date(y, m, 0).getDate();
  const weeklyOffDow = worker.weekly_off_day ?? 2;

  const { shiftHours, perDayRate, ratePerHour, otRatePerHour } = getWorkerRates(
    worker,
    totalDaysInMonth
  );

  const attByDate = new Map(
    attendance
      .filter((a) => a.worker_id === worker.id)
      .map((a) => [a.attendance_date, a])
  );
  const leaveByDate = new Map(commonLeaves.map((l) => [l.leave_date, l]));

  let presentDays = 0;
  let halfDays = 0;
  let absentDays = 0;
  let weeklyOffDays = 0;
  let commonLeaveDays = 0;
  let regularHours = 0;
  let overtimeHours = 0;

  const dailyRows: DailyBreakdownRow[] = [];

  for (let day = 1; day <= totalDaysInMonth; day++) {
    const dateStr = `${salaryMonth}-${String(day).padStart(2, "0")}`;
    const dow = new Date(y, m - 1, day).getDay();
    const isWeeklyOffDay = dow === weeklyOffDow;
    const leave = leaveByDate.get(dateStr) ?? null;
    const rec = attByDate.get(dateStr);

    let status: AttendanceStatusValue | "UNMARKED" = "UNMARKED";
    let regHrs = 0;
    let otHrs = 0;
    let remarks: string | null = null;

    if (rec) {
      status = rec.status;
      regHrs = Number(rec.regular_hours || 0);
      otHrs = Number(rec.overtime_hours || 0);
      remarks = rec.remarks ?? null;

      if (rec.status === "PRESENT") presentDays += 1;
      else if (rec.status === "HALF_DAY") halfDays += 1;
      else if (rec.status === "ABSENT") absentDays += 1;
      else if (rec.status === "WEEKLY_OFF") weeklyOffDays += 1;
      else if (rec.status === "COMMON_LEAVE") commonLeaveDays += 1;
      else if (rec.status === "OVERTIME_WORK") {
        if (isWeeklyOffDay) weeklyOffDays += 1;
        else presentDays += 1;
      }
    } else if (leave && dateStr <= todayIst) {
      status = "COMMON_LEAVE";
      commonLeaveDays += 1;
      regHrs = leave.is_paid ? shiftHours : 0;
      remarks = `Common Leave: ${leave.title}`;
    } else if (isWeeklyOffDay) {
      status = "WEEKLY_OFF";
      if (dateStr <= todayIst) weeklyOffDays += 1;
      regHrs = 0;
      otHrs = 0;
    }

    const totalWorked = regHrs + otHrs;
    const dayEarning = regHrs * ratePerHour + otHrs * otRatePerHour;

    regularHours += regHrs;
    overtimeHours += otHrs;

    dailyRows.push({
      day,
      dateStr,
      dayOfWeek: dow,
      dayShort: SHORT_DAYS[dow],
      isWeeklyOffDay,
      isCommonLeave: Boolean(leave),
      commonLeaveTitle: leave?.title ?? null,
      status,
      regularHours: Number(regHrs.toFixed(2)),
      overtimeHours: Number(otHrs.toFixed(2)),
      totalWorkedHours: Number(totalWorked.toFixed(2)),
      dayEarningInr: Number(dayEarning.toFixed(2)),
      remarks,
    });
  }

  const totalWorkedHours = regularHours + overtimeHours;
  const baseEarnedInr = regularHours * ratePerHour;
  const overtimePayInr = overtimeHours * otRatePerHour;
  const monthAmountInr = baseEarnedInr + overtimePayInr;

  return {
    totalDaysInMonth,
    perDayRate: Number(perDayRate.toFixed(2)),
    ratePerHour: Number(ratePerHour.toFixed(4)),
    otRatePerHour: Number(otRatePerHour.toFixed(4)),
    presentDays,
    halfDays,
    absentDays,
    weeklyOffDays,
    commonLeaveDays,
    regularHours: Number(regularHours.toFixed(2)),
    overtimeHours: Number(overtimeHours.toFixed(2)),
    totalWorkedHours: Number(totalWorkedHours.toFixed(2)),
    baseEarnedInr: Number(baseEarnedInr.toFixed(2)),
    overtimePayInr: Number(overtimePayInr.toFixed(2)),
    monthAmountInr: Number(monthAmountInr.toFixed(2)),
    dailyRows,
  };
}
