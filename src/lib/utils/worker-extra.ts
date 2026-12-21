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
}

const EXTRA_START = "[WORKER_EXTRA_JSON]";
const EXTRA_END = "[/WORKER_EXTRA_JSON]";
const EXTRA_REGEX = /\n*\[WORKER_EXTRA_JSON\]([\s\S]*?)\[\/WORKER_EXTRA_JSON\]\s*$/;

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
 * applied migration 0008, preserving all Excel fields without data loss.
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

  if (Object.keys(compact).length === 0) {
    return clean;
  }

  const tag = `${EXTRA_START}${JSON.stringify(compact)}${EXTRA_END}`;
  return clean ? `${clean}\n\n${tag}` : tag;
}

/**
 * Detects Postgres / PostgREST missing-column errors so actions can fall back
 * cleanly if migration 0008 has not been executed in Supabase yet.
 */
export function isMissingColumnError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  if (err.code === "PGRST204" || err.code === "42703") return true;
  const msg = err.message ?? "";
  return /could not find the '.*' column/i.test(msg) || /column .* does not exist/i.test(msg);
}
