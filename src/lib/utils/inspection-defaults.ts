export interface InspectionParamLike {
  param_name: string;
  instrument_code: string;
  nominal_value?: number | null;
  spec_text?: string | null;
}

/**
 * Splits a combined parameter description (e.g. "ID 220H7(0/+0.046)",
 * "Concentricity Bore A to bore dia 130 Req. 0.02", "Tapping G1/2\"") into
 * separate Name and Value parts so the Blank 1st Piece Inspection Sheet can
 * display the Name on the left and the Value at the end of Description.
 */
export function splitInspectionParamDescription(
  param: Pick<InspectionParamLike, "param_name" | "nominal_value" | "spec_text">
): { name: string; value: string } {
  const raw = (param.param_name || "").trim();
  if (!raw) {
    return {
      name: "",
      value: param.spec_text?.trim() || (param.nominal_value != null ? String(param.nominal_value) : ""),
    };
  }

  // 1. Flange rating specs (e.g. "Flange Machining ASME B 16.5 CL. 150 RF")
  const flangeMatch = raw.match(/^(.*?)\s+(ASME\s+B\s*16\.5.*)$/i);
  if (flangeMatch) {
    return { name: flangeMatch[1].trim(), value: flangeMatch[2].trim() };
  }

  // 2. Geometric tolerances ending with "Req. 0.02", "(0.02)", or "0.03 mm"
  const reqMatch = raw.match(/^(.*?)\s+(Req\.?\s*\d+(?:\.\d+)?(?:\s*mm)?)$/i);
  if (reqMatch) {
    return { name: reqMatch[1].trim(), value: reqMatch[2].trim() };
  }

  const parenTolMatch = raw.match(/^(.*?)\s+(\(\s*\d+(?:\.\d+)?(?:\s*mm)?\s*\))$/i);
  if (parenTolMatch) {
    return { name: parenTolMatch[1].trim(), value: parenTolMatch[2].trim() };
  }

  const mmMatch = raw.match(/^(.*?)\s+(\d+(?:\.\d+)?\s*mm)$/i);
  if (mmMatch) {
    return { name: mmMatch[1].trim(), value: mmMatch[2].trim() };
  }

  // 3. Standard dimension / thread / tapping / radius / hole-count specs
  //    (label prefix containing letters/dots/spaces/optional "(N Nos)", followed by value token)
  const stdMatch = raw.match(
    /^([A-Za-z][A-Za-z0-9./&\s-]*?(?:\(\d+\s*Nos?\))?)\s+((?:[MGR]\s*\d+|\d+(?:\.\d+)?(?:\/\d+)?).*)$/i
  );
  if (stdMatch) {
    return { name: stdMatch[1].trim(), value: stdMatch[2].trim() };
  }

  // 4. Fallback to spec_text or nominal_value if param_name had no embedded value
  const fallbackVal =
    param.spec_text?.trim() ||
    (param.nominal_value != null && !Number.isNaN(param.nominal_value)
      ? String(param.nominal_value)
      : "");
  return { name: raw, value: fallbackVal };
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
