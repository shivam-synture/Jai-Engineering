import { z } from "zod";

export const workerBankSchema = z.object({
  account_holder_name: z.string().trim().min(2, "Account holder name required").max(120),
  bank_name: z.string().trim().min(2, "Bank name required").max(120),
  branch_name: z.string().trim().max(120).optional().nullable(),
  account_number: z.string().trim().min(4, "Account number required").max(40),
  account_type: z.enum(["SAVING", "CURRENT"]).default("SAVING"),
  ifsc_code: z
    .string()
    .trim()
    .min(4, "IFSC code required")
    .max(20)
    .transform((v) => v.toUpperCase()),
  upi_id: z.string().trim().max(80).optional().nullable(),
});

export const workerInputSchema = z.object({
  worker_code: z
    .string()
    .trim()
    .min(2, "Worker code required")
    .max(32)
    .transform((v) => v.toUpperCase()),
  full_name: z.string().trim().min(2, "Full name required").max(120),
  photo_url: z.string().trim().max(1000).optional().nullable(),
  phone: z.string().trim().max(24).optional().nullable(),
  alternate_phone: z.string().trim().max(24).optional().nullable(),
  emergency_contact_name: z.string().trim().max(80).optional().nullable(),
  date_of_birth: z.string().optional().nullable(),
  joining_date: z.string().optional().nullable(),
  designation: z.string().trim().min(2).max(80).default("Operator"),
  assigned_machine: z.string().trim().max(64).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  permanent_address: z.string().trim().max(500).optional().nullable(),
  aadhar_no: z.string().trim().max(24).optional().nullable(),
  pan_no: z
    .string()
    .trim()
    .max(16)
    .optional()
    .nullable()
    .transform((v) => (v ? v.toUpperCase() : v)),
  shoes_size: z.string().trim().max(32).optional().nullable(),
  shirt_size: z.string().trim().max(32).optional().nullable(),
  pant_size: z.string().trim().max(32).optional().nullable(),
  education: z.string().trim().max(120).optional().nullable(),
  work_experience: z.string().trim().max(160).optional().nullable(),
  salary_type: z.enum(["DAILY", "HOURLY", "MONTHLY"]).default("DAILY"),
  base_salary_inr: z.coerce.number().min(0).default(0),
  standard_shift_hours: z.coerce.number().min(1).max(24).default(8),
  overtime_rate_per_hour: z.coerce.number().min(0).default(0),
  weekly_off_day: z.coerce.number().int().min(0).max(6).default(2), // 2 = Tuesday
  esic_applicable: z.boolean().default(false),
  advance_balance_inr: z.coerce.number().min(0).default(0),
  is_active: z.boolean().default(true),
  notes: z.string().trim().max(500).optional().nullable(),
  bank: workerBankSchema.optional().nullable(),
});

export const commonLeaveInputSchema = z.object({
  leave_date: z.string().min(4, "Leave date required"),
  title: z.string().trim().min(2, "Leave title required").max(120),
  is_paid: z.boolean().default(true),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const attendanceEntrySchema = z.object({
  worker_id: z.string().uuid(),
  attendance_date: z.string().min(4),
  status: z.enum([
    "PRESENT",
    "HALF_DAY",
    "ABSENT",
    "WEEKLY_OFF",
    "COMMON_LEAVE",
    "OVERTIME_WORK",
  ]),
  regular_hours: z.coerce.number().min(0).max(24).default(8),
  overtime_hours: z.coerce.number().min(0).max(24).default(0),
  is_tuesday_work: z.boolean().default(false),
  remarks: z.string().trim().max(240).optional().nullable(),
});

export const bulkAttendanceSchema = z.object({
  attendance_date: z.string().min(4),
  entries: z.array(attendanceEntrySchema).min(1),
});

export const salaryUpdateSchema = z.object({
  worker_id: z.string().uuid(),
  salary_month: z.string().regex(/^\d{4}-\d{2}$/, "Use YYYY-MM format"),
  allowances_inr: z.coerce.number().min(0).default(0),
  esic_inr: z.coerce.number().min(0).default(0),
  deductions_inr: z.coerce.number().min(0).default(0),
  advance_balance_inr: z.coerce.number().min(0).default(0),
  payment_status: z.enum(["DRAFT", "APPROVED", "PAID"]).default("DRAFT"),
  payment_date: z.string().optional().nullable(),
  payment_ref: z.string().trim().max(80).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});
