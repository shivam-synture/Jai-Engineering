export interface InspectionParamLike {
  param_name: string;
  instrument_code: string;
  nominal_value?: number | null;
  spec_text?: string | null;
}

const PASS_FAIL_INSTRUMENTS = new Set([
  "GAUGE",
  "TPG",
  "THREAD GAUGE",
  "SNAP GAUGE",
  "PLUG GAUGE",
  "SLIP GAUGE",
  "VISUAL",
]);

/**
 * Derives the realistic default observation value for a given inspection parameter
 * so 1st Piece INPIR and PDI forms open pre-populated with each parameter's nominal
 * or standard pass value, ready for quick adjustment.
 */
export function getDefaultObservationValue(
  param: InspectionParamLike,
  kind: "INPIR" | "PDI",
  hydroNote?: string
): string {
  const nameLower = param.param_name.toLowerCase();
  const instUpper = (param.instrument_code || "").toUpperCase().trim();

  if (nameLower.includes("hydro")) {
    if (kind === "PDI") {
      return hydroNote && hydroNote.toLowerCase().includes("not done")
        ? "NOT DONE"
        : "Hydrotest OK";
    }
    return "OK";
  }

  if (nameLower.includes("visual")) {
    return "OK";
  }

  if (nameLower.includes("flange rating") || nameLower.includes("asme")) {
    const m = param.param_name.match(/ASME\s+B\s*16\.5[^)]*/i);
    return m ? m[0].trim() : "ASME B 16.5 CL 150 RF";
  }

  if (PASS_FAIL_INSTRUMENTS.has(instUpper)) {
    return "OK";
  }

  if (
    nameLower.includes("concentricity") ||
    nameLower.includes("concenricity") ||
    nameLower.includes("parallel") ||
    nameLower.includes("parrel") ||
    nameLower.includes("perpendic") ||
    nameLower.includes("runout")
  ) {
    const tolMatch = param.param_name.match(/\((\d+(?:\.\d+)?)\)/);
    if (tolMatch) {
      return tolMatch[1];
    }
    if (param.nominal_value != null && param.nominal_value <= 1) {
      return String(param.nominal_value);
    }
    return "0.02";
  }

  if (param.nominal_value != null && !Number.isNaN(param.nominal_value)) {
    return Number.isInteger(param.nominal_value)
      ? param.nominal_value.toFixed(1)
      : String(param.nominal_value);
  }

  if (param.spec_text) {
    return param.spec_text;
  }

  const numMatch = param.param_name.match(/(\d+(?:\.\d+)?)/);
  if (numMatch) {
    return numMatch[1];
  }

  return "OK";
}

/**
 * Computes the next sequential document number from existing numbers sharing the same prefix
 * (e.g. ["2026-27/701"] -> "2026-27/702"), falling back to `defaultNo` if none exist.
 */
export function nextDocNo(existing: (string | null | undefined)[], defaultNo: string): string {
  const mDef = defaultNo.match(/^(.*?)(\d+)$/);
  if (!mDef) return defaultNo;
  const prefix = mDef[1];
  const padLen = mDef[2].length;
  let maxNum = parseInt(mDef[2], 10) - 1;
  let found = false;

  for (const raw of existing) {
    if (!raw) continue;
    if (raw.startsWith(prefix)) {
      const rest = raw.slice(prefix.length);
      if (/^\d+$/.test(rest)) {
        const n = parseInt(rest, 10);
        if (n > maxNum) maxNum = n;
        found = true;
      }
    }
  }

  if (!found) return defaultNo;
  return `${prefix}${String(maxNum + 1).padStart(padLen, "0")}`;
}
