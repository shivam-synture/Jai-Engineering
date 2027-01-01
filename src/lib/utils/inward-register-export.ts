export interface CommonInwardRegisterRow {
  batchId: string;
  poId: string;
  poLineItemId: string;
  flowType: "DIRECT" | "FOUNDRY_MEDIATED";
  inwardChallanNo: string | null;
  receivedDate: string;
  srNo: number;
  company: string | null;
  plant: string | null;
  heatNo: string | null;
  rawCode: string | null;
  rtNo: string | null;
  poNo: string | null;
  date: string | null;
  description: string | null;
  size: string | null;
  ksbDespatchMonth: string | null;
  dnSize: string | null;
  flangeDetails: string | null;
  drawingNo: string | null;
  subMachiningDrg: string | null;
  executionFormulaNote: string | null;
  connectionDrilling: string | null;
  inCode: string | null;
  material: string | null;
  taperSize: string | null;
  noOfHoles: string | null;
  drillDist: string | null;
  qualityClass: string | null;
  rate: number;
  qtyReceived: number;
  qtyDespatch: number;
  balQty: number;
  amountReceived: number;
  amountDispatched: number;
  balanceAmount: number;
  priority: string | null;
  wearRingSize: string | null;
  wrAvailability: string | null;
  wrInCode: string | null;
  hgNoOfHoles: string | null;
  hgBoreDia: string | null;
  throttleFitment: string | null;
  throttleAvailability: string | null;
  throttleInCode: string | null;
  dispatchDetails: string | null;
  status: string;
  remark: string | null;
}

export type RegisterColumnKey = keyof CommonInwardRegisterRow;

export interface RegisterColumnDef {
  key: RegisterColumnKey;
  header: string;
  groupBanner?:
    | "FOR VOLUTE CASING"
    | "FOR TAPER / DRILL EXE STGC"
    | "FOR HG2 AND HG 3 CASING"
    | "FOR VOLUTE CASING (THROTTLE)";
  align?: "left" | "center" | "right";
  isNumeric?: boolean;
  isCurrency?: boolean;
  isDate?: boolean;
  minWidth?: number;
  maxWidth?: number;
  alwaysKeep?: boolean;
}

const PLACEHOLDER_TOKENS = new Set([
  "",
  "na",
  "n/a",
  "n.a",
  "n.a.",
  "-",
  "—",
  "–",
  "none",
  "nil",
  "null",
]);

/**
 * Normalizes blank and placeholder ("NA", "-", "XYZ", etc.) values to null
 * so empty or placeholder cells are never printed or exported.
 */
export function cleanRegisterValue(
  val: string | number | null | undefined
): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s) return null;
  if (PLACEHOLDER_TOKENS.has(s.toLowerCase())) return null;
  return s;
}

export function cleanPriorityValue(val: string | null | undefined): string | null {
  const cleaned = cleanRegisterValue(val);
  if (!cleaned) return null;
  if (cleaned.toUpperCase() === "NORMAL") return null;
  return cleaned;
}

export function detectComponentFamily(description: string | null | undefined) {
  const text = (description ?? "").toUpperCase();
  const isVolute = /VOLUTE|RPH|CPK/.test(text);
  const isStage = /STAGE|STGC|STG\b/.test(text);
  const isHg = /\bHG\s*2\b|\bHG\s*3\b|\bHG\d|\bHG\b/.test(text);
  return { isVolute, isStage, isHg };
}

export function formatDisplayDate(iso: string | null | undefined): string | null {
  const cleaned = cleanRegisterValue(iso);
  if (!cleaned) return null;
  const m = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return cleaned;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/**
 * Exact column sequence matching OVERALL COMMON INWARD REGISTER.xlsx (Cols A..AO).
 */
export const INWARD_REGISTER_COLUMNS: RegisterColumnDef[] = [
  { key: "srNo", header: "SR. NO", align: "center", isNumeric: true, minWidth: 8, alwaysKeep: true },
  { key: "company", header: "COMPANY", align: "center", minWidth: 10 },
  { key: "plant", header: "PLANT", align: "center", minWidth: 13 },
  { key: "heatNo", header: "HEAT NO", align: "center", minWidth: 13 },
  { key: "rawCode", header: "RAW CODE", align: "center", minWidth: 13 },
  { key: "rtNo", header: "RT NO", align: "center", minWidth: 13 },
  { key: "poNo", header: "PO NO", align: "center", minWidth: 15, alwaysKeep: true },
  { key: "date", header: "DATE", align: "center", isDate: true, minWidth: 12 },
  { key: "description", header: "DESCRIPTION", align: "left", minWidth: 20, maxWidth: 32, alwaysKeep: true },
  { key: "size", header: "SIZE", align: "center", minWidth: 14 },
  { key: "ksbDespatchMonth", header: "KSB DESPATCH MONTH", align: "center", minWidth: 16 },
  { key: "dnSize", header: "DN SIZE", align: "center", minWidth: 10 },
  { key: "flangeDetails", header: "FLANGE DETAILS", align: "left", minWidth: 20, maxWidth: 28 },
  { key: "drawingNo", header: "DRAWING NO", align: "left", minWidth: 18, maxWidth: 26 },
  {
    key: "subMachiningDrg",
    header: "SUB MACHINING DRG / ADDITIONAL EXE. DRG.",
    align: "left",
    minWidth: 24,
    maxWidth: 42,
  },
  {
    key: "executionFormulaNote",
    header: "COMPOSITE EXECUTION FORMULA / DRAWING NOTES",
    align: "left",
    minWidth: 24,
    maxWidth: 42,
  },
  {
    key: "connectionDrilling",
    header: "CONNECTION DRILLING",
    groupBanner: "FOR VOLUTE CASING",
    align: "center",
    minWidth: 16,
  },
  { key: "inCode", header: "IN CODE", align: "center", minWidth: 13 },
  { key: "material", header: "MATERIAL", align: "center", minWidth: 11 },
  {
    key: "taperSize",
    header: "TAPER SIZE",
    groupBanner: "FOR TAPER / DRILL EXE STGC",
    align: "center",
    minWidth: 11,
  },
  {
    key: "noOfHoles",
    header: "NO OF HOLES",
    groupBanner: "FOR TAPER / DRILL EXE STGC",
    align: "center",
    minWidth: 11,
  },
  {
    key: "drillDist",
    header: "DRILL DIST",
    groupBanner: "FOR TAPER / DRILL EXE STGC",
    align: "center",
    minWidth: 11,
  },
  { key: "qualityClass", header: "CLASS", align: "center", minWidth: 9 },
  { key: "rate", header: "RATE", align: "right", isNumeric: true, isCurrency: true, minWidth: 11 },
  { key: "qtyReceived", header: "QTY RECEIVED", align: "right", isNumeric: true, minWidth: 12 },
  { key: "qtyDespatch", header: "QTY DESPATCH", align: "right", isNumeric: true, minWidth: 12 },
  { key: "balQty", header: "BAL QTY", align: "right", isNumeric: true, minWidth: 11 },
  { key: "amountReceived", header: "AMOUNT RECEIVED", align: "right", isNumeric: true, isCurrency: true, minWidth: 15 },
  { key: "amountDispatched", header: "AMOUNT DISPATCHED", align: "right", isNumeric: true, isCurrency: true, minWidth: 15 },
  { key: "balanceAmount", header: "BALANCE AMOUNT", align: "right", isNumeric: true, isCurrency: true, minWidth: 15 },
  { key: "priority", header: "PRIORITY", align: "center", minWidth: 10 },
  { key: "wearRingSize", header: "WEAR RING SIZE", align: "center", minWidth: 15 },
  { key: "wrAvailability", header: "WR AVAILABILITY", align: "center", minWidth: 13 },
  { key: "wrInCode", header: "WR IN CODE", align: "center", minWidth: 13 },
  {
    key: "hgNoOfHoles",
    header: "NO OF HOLES FOR HG",
    groupBanner: "FOR HG2 AND HG 3 CASING",
    align: "center",
    minWidth: 14,
  },
  {
    key: "hgBoreDia",
    header: "BORE DIA FOR HG",
    groupBanner: "FOR HG2 AND HG 3 CASING",
    align: "center",
    minWidth: 14,
  },
  {
    key: "throttleFitment",
    header: "THROTTLE FITMENT",
    groupBanner: "FOR VOLUTE CASING (THROTTLE)",
    align: "center",
    minWidth: 15,
  },
  {
    key: "throttleAvailability",
    header: "THROTTLE AVAILABILITY",
    groupBanner: "FOR VOLUTE CASING (THROTTLE)",
    align: "center",
    minWidth: 15,
  },
  {
    key: "throttleInCode",
    header: "THROTTLE IN CODE",
    groupBanner: "FOR VOLUTE CASING (THROTTLE)",
    align: "center",
    minWidth: 14,
  },
  {
    key: "dispatchDetails",
    header: "CH NO/DATE/QTY DISPATCH DETAILS",
    align: "left",
    minWidth: 26,
    maxWidth: 42,
  },
  { key: "status", header: "STATUS", align: "center", minWidth: 11, alwaysKeep: true },
  { key: "remark", header: "REMARK", align: "left", minWidth: 18, maxWidth: 34 },
];

export function hasColumnData(
  rows: CommonInwardRegisterRow[],
  col: RegisterColumnDef
): boolean {
  if (col.alwaysKeep) return true;
  return rows.some((r) => {
    const val = r[col.key];
    if (typeof val === "number") return val !== 0;
    return cleanRegisterValue(val) !== null;
  });
}

/**
 * Returns only columns that either are always-keep operational/financial
 * columns or contain at least one non-empty, component-relevant value across rows.
 */
/**
 * Relative column width weight used to fit all active columns across A4 landscape
 * without horizontal scrolling or clipped right-hand columns.
 */
export function getRegisterColumnWeight(col: RegisterColumnDef): number {
  switch (col.key) {
    case "srNo":
      return 3.5;
    case "company":
    case "plant":
    case "qualityClass":
    case "size":
    case "dnSize":
    case "wrAvailability":
    case "throttleAvailability":
    case "status":
      return 5.5;
    case "qtyReceived":
    case "qtyDespatch":
    case "balQty":
    case "priority":
    case "noOfHoles":
    case "drillDist":
    case "hgNoOfHoles":
    case "hgBoreDia":
      return 5.5;
    case "heatNo":
    case "rtNo":
    case "material":
    case "date":
    case "rate":
    case "ksbDespatchMonth":
    case "connectionDrilling":
    case "taperSize":
    case "throttleFitment":
      return 6.8;
    case "rawCode":
    case "inCode":
    case "wrInCode":
    case "throttleInCode":
    case "poNo":
    case "wearRingSize":
      return 8;
    case "amountReceived":
    case "amountDispatched":
    case "balanceAmount":
      return 8.5;
    case "drawingNo":
    case "flangeDetails":
      return 10.5;
    case "description":
    case "subMachiningDrg":
    case "executionFormulaNote":
    case "dispatchDetails":
    case "remark":
      return 13.5;
    default:
      return 7;
  }
}

export function selectActiveRegisterColumns(
  rows: CommonInwardRegisterRow[],
  hideEmptyColumns = true
): RegisterColumnDef[] {
  if (!hideEmptyColumns) return INWARD_REGISTER_COLUMNS;
  return INWARD_REGISTER_COLUMNS.filter((col) => hasColumnData(rows, col));
}
