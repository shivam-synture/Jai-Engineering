export interface WorkerExtraMetadata {
  photo_url?: string | null;
  permanent_address?: string | null;
  emergency_contact_name?: string | null;
  shoes_size?: string | null;
  shirt_size?: string | null;
  pant_size?: string | null;
  education?: string | null;
  work_experience?: string | null;
  bank_account_type?: "SAVING" | "CURRENT" | null;
  esic_applicable?: boolean | null;
  advance_balance_inr?: number | null;
}

export interface SalaryExtraMetadata {
  per_day_rate_inr?: number | null;
  rate_per_hour_inr?: number | null;
  esic_inr?: number | null;
  advance_balance_inr?: number | null;
}

const EXTRA_START = "[WORKER_EXTRA_JSON]";
const EXTRA_END = "[/WORKER_EXTRA_JSON]";
const EXTRA_REGEX = /\n*\[WORKER_EXTRA_JSON\]([\s\S]*?)\[\/WORKER_EXTRA_JSON\]\s*$/;

const SAL_EXTRA_START = "[SALARY_EXTRA_JSON]";
const SAL_EXTRA_END = "[/SALARY_EXTRA_JSON]";
const SAL_EXTRA_REGEX = /\n*\[SALARY_EXTRA_JSON\]([\s\S]*?)\[\/SALARY_EXTRA_JSON\]\s*$/;

/**
 * Strips any serialized extra-fields block from plain worker notes and
 * returns both the clean notes and parsed extended metadata.
 */
export function decodeWorkerNotesAndExtra(rawNotes: string | null | undefined): {
  notes: string | null;
  extra: WorkerExtraMetadata;
} {
  if (!rawNotes) return { notes: null, extra: {} };
  const match = rawNotes.match(EXTRA_REGEX);
  if (!match) {
    const trimmed = rawNotes.trim();
    return { notes: trimmed || null, extra: {} };
  }

  let extra: WorkerExtraMetadata = {};
  try {
    const parsed = JSON.parse(match[1]) as WorkerExtraMetadata;
    if (parsed && typeof parsed === "object") {
      extra = parsed;
    }
  } catch {
    extra = {};
  }

  const cleanNotes = rawNotes.slice(0, match.index).trim();
  return { notes: cleanNotes || null, extra };
}

/**
 * Appends extended worker metadata to notes when the live DB has not yet
 * applied migrations 0008/0009, preserving all fields without data loss.
 */
export function encodeWorkerNotesWithExtra(
  plainNotes: string | null | undefined,
  extra: WorkerExtraMetadata
): string | null {
  const { notes: clean } = decodeWorkerNotesAndExtra(plainNotes);
  const compact: WorkerExtraMetadata = {};

  if (extra.photo_url) compact.photo_url = extra.photo_url;
  if (extra.permanent_address) compact.permanent_address = extra.permanent_address;
  if (extra.emergency_contact_name) compact.emergency_contact_name = extra.emergency_contact_name;
  if (extra.shoes_size) compact.shoes_size = extra.shoes_size;
  if (extra.shirt_size) compact.shirt_size = extra.shirt_size;
  if (extra.pant_size) compact.pant_size = extra.pant_size;
  if (extra.education) compact.education = extra.education;
  if (extra.work_experience) compact.work_experience = extra.work_experience;
  if (extra.bank_account_type && extra.bank_account_type !== "SAVING") {
    compact.bank_account_type = extra.bank_account_type;
  }
  if (extra.esic_applicable) compact.esic_applicable = true;
  if (typeof extra.advance_balance_inr === "number" && extra.advance_balance_inr > 0) {
    compact.advance_balance_inr = extra.advance_balance_inr;
  }

  if (Object.keys(compact).length === 0) {
    return clean;
  }

  const tag = `${EXTRA_START}${JSON.stringify(compact)}${EXTRA_END}`;
  return clean ? `${clean}\n\n${tag}` : tag;
}

/**
 * Strips any serialized salary extra-fields block from salary record notes.
 */
export function decodeSalaryNotesAndExtra(rawNotes: string | null | undefined): {
  notes: string | null;
  extra: SalaryExtraMetadata;
} {
  if (!rawNotes) return { notes: null, extra: {} };
  const match = rawNotes.match(SAL_EXTRA_REGEX);
  if (!match) {
    const trimmed = rawNotes.trim();
    return { notes: trimmed || null, extra: {} };
  }

  let extra: SalaryExtraMetadata = {};
  try {
    const parsed = JSON.parse(match[1]) as SalaryExtraMetadata;
    if (parsed && typeof parsed === "object") {
      extra = parsed;
    }
  } catch {
    extra = {};
  }

  const cleanNotes = rawNotes.slice(0, match.index).trim();
  return { notes: cleanNotes || null, extra };
}

/**
 * Appends extended salary metadata to notes when migration 0009 has not
 * yet been executed in Supabase.
 */
export function encodeSalaryNotesWithExtra(
  plainNotes: string | null | undefined,
  extra: SalaryExtraMetadata
): string | null {
  const { notes: clean } = decodeSalaryNotesAndExtra(plainNotes);
  const compact: SalaryExtraMetadata = {};

  if (typeof extra.per_day_rate_inr === "number" && extra.per_day_rate_inr > 0) {
    compact.per_day_rate_inr = extra.per_day_rate_inr;
  }
  if (typeof extra.rate_per_hour_inr === "number" && extra.rate_per_hour_inr > 0) {
    compact.rate_per_hour_inr = extra.rate_per_hour_inr;
  }
  if (typeof extra.esic_inr === "number" && extra.esic_inr > 0) {
    compact.esic_inr = extra.esic_inr;
  }
  if (typeof extra.advance_balance_inr === "number" && extra.advance_balance_inr > 0) {
    compact.advance_balance_inr = extra.advance_balance_inr;
  }

  if (Object.keys(compact).length === 0) {
    return clean;
  }

  const tag = `${SAL_EXTRA_START}${JSON.stringify(compact)}${SAL_EXTRA_END}`;
  return clean ? `${clean}\n\n${tag}` : tag;
}

/**
 * Detects Postgres / PostgREST missing-column errors so actions can fall back
 * cleanly if migrations 0008/0009 have not been executed in Supabase yet.
 */
export function isMissingColumnError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  if (err.code === "PGRST204" || err.code === "42703") return true;
  const msg = err.message ?? "";
  return /could not find the '.*' column/i.test(msg) || /column .* does not exist/i.test(msg);
}
