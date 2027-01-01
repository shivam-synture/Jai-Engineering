import ExcelJS from "exceljs/dist/exceljs.min.js";
import {
  cleanRegisterValue,
  selectActiveRegisterColumns,
  type CommonInwardRegisterRow,
  type RegisterColumnDef,
} from "@/lib/utils/inward-register-export";

function getDisplayLabel(col: RegisterColumnDef): string {
  return col.header;
}

function getBannerText(
  banner: NonNullable<RegisterColumnDef["groupBanner"]>
): string {
  if (banner === "FOR VOLUTE CASING (THROTTLE)") return "FOR VOLUTE CASING";
  return banner;
}

export async function buildCommonInwardRegisterWorkbook(
  rows: CommonInwardRegisterRow[],
  options: {
    hideEmptyColumns?: boolean;
    subtitle?: string;
  } = {}
): Promise<Buffer> {
  const hideEmptyColumns = options.hideEmptyColumns ?? true;
  const activeCols = selectActiveRegisterColumns(rows, hideEmptyColumns);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Jai Engineering ERP";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Common Inward Register", {
    views: [{ state: "frozen", xSplit: 1, ySplit: 6 }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: "5:6",
    },
  });

  const colCount = Math.max(1, activeCols.length);
  const lastColLetter = sheet.getColumn(colCount).letter;

  // Dynamic column letter lookup so formulas stay accurate after column pruning
  const colLetterByKey = new Map<string, string>();
  activeCols.forEach((col, idx) => {
    colLetterByKey.set(col.key, sheet.getColumn(idx + 1).letter);
  });

  // Row 1: Company Title
  const titleRow = sheet.getRow(1);
  titleRow.getCell(1).value = "M/S JAI ENGINEERING & REPAIRING WORKS";
  titleRow.getCell(1).font = { name: "Calibri", size: 13, bold: true, color: { argb: "FF0F172A" } };
  titleRow.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
  titleRow.height = 22;
  if (colCount > 1) sheet.mergeCells(`A1:${lastColLetter}1`);

  // Row 2: Document Title & Filter Summary
  const subRow = sheet.getRow(2);
  subRow.getCell(1).value = options.subtitle
    ? `OVERALL COMMON INWARD REGISTER — ${options.subtitle}`
    : "OVERALL COMMON INWARD REGISTER";
  subRow.getCell(1).font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FF1E3A8A" } };
  subRow.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
  subRow.height = 18;
  if (colCount > 1) sheet.mergeCells(`A2:${lastColLetter}2`);

  // Row 3: Live Summary Info
  const totalRecd = rows.reduce((s, r) => s + r.qtyReceived, 0);
  const totalDisp = rows.reduce((s, r) => s + r.qtyDespatch, 0);
  const totalBal = rows.reduce((s, r) => s + r.balQty, 0);
  const infoRow = sheet.getRow(3);
  infoRow.getCell(1).value = `Lots: ${rows.length}   |   Qty Received: ${totalRecd}   |   Qty Dispatched: ${totalDisp}   |   Balance Qty: ${totalBal}   |   Active Columns: ${activeCols.length}`;
  infoRow.getCell(1).font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF475569" } };
  infoRow.height = 16;
  if (colCount > 1) sheet.mergeCells(`A3:${lastColLetter}3`);

  // Row 4: blank spacer
  sheet.getRow(4).height = 6;

  // Row 5: Grouped Super-Headers (only for active component-specific column groups)
  const groupRow = sheet.getRow(5);
  groupRow.height = 20;
  let idx = 0;
  while (idx < activeCols.length) {
    const banner = activeCols[idx].groupBanner;
    if (!banner) {
      idx += 1;
      continue;
    }
    let end = idx;
    while (end + 1 < activeCols.length && activeCols[end + 1].groupBanner === banner) {
      end += 1;
    }
    const startLetter = sheet.getColumn(idx + 1).letter;
    const endLetter = sheet.getColumn(end + 1).letter;
    const cell = groupRow.getCell(idx + 1);
    cell.value = getBannerText(banner);
    cell.font = { name: "Calibri", size: 9, bold: true, color: { argb: "FF0F172A" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDBEAFE" } };
    for (let c = idx + 1; c <= end + 1; c += 1) {
      const gc = groupRow.getCell(c);
      gc.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDBEAFE" } };
      gc.border = {
        top: { style: "thin", color: { argb: "FF334155" } },
        left: { style: "thin", color: { argb: "FF334155" } },
        bottom: { style: "thin", color: { argb: "FF334155" } },
        right: { style: "thin", color: { argb: "FF334155" } },
      };
    }
    if (end > idx) {
      sheet.mergeCells(`${startLetter}5:${endLetter}5`);
    }
    idx = end + 1;
  }

  // Row 6: Column Headers
  const headerRow = sheet.getRow(6);
  headerRow.height = 30;
  activeCols.forEach((col, cIdx) => {
    const cell = headerRow.getCell(cIdx + 1);
    cell.value = getDisplayLabel(col);
    cell.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FF0F172A" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
    cell.border = {
      top: { style: "thin", color: { argb: "FF334155" } },
      left: { style: "thin", color: { argb: "FF334155" } },
      bottom: { style: "medium", color: { argb: "FF0F172A" } },
      right: { style: "thin", color: { argb: "FF334155" } },
    };
  });

  // Track max text width per active column
  const maxContentLen = activeCols.map((c) => Math.min(26, getDisplayLabel(c).length + 2));

  const rateCol = colLetterByKey.get("rate");
  const qtyRecCol = colLetterByKey.get("qtyReceived");
  const qtyDispCol = colLetterByKey.get("qtyDespatch");
  const balQtyCol = colLetterByKey.get("balQty");

  // Data Rows starting at Row 7
  const firstDataRow = 7;
  rows.forEach((r, rIdx) => {
    const rowNum = firstDataRow + rIdx;
    const xlRow = sheet.getRow(rowNum);
    xlRow.height =
      (r.subMachiningDrg && r.subMachiningDrg.length > 50) ||
      (r.executionFormulaNote && r.executionFormulaNote.length > 50)
        ? 34
        : 21;

    activeCols.forEach((col, cIdx) => {
      const cell = xlRow.getCell(cIdx + 1);

      if (col.key === "balQty" && qtyRecCol && qtyDispCol) {
        cell.value = { formula: `${qtyRecCol}${rowNum}-${qtyDispCol}${rowNum}`, result: r.balQty };
      } else if (col.key === "amountReceived" && qtyRecCol && rateCol) {
        cell.value = {
          formula: `${qtyRecCol}${rowNum}*${rateCol}${rowNum}`,
          result: r.amountReceived,
        };
      } else if (col.key === "amountDispatched" && qtyDispCol && rateCol) {
        cell.value = {
          formula: `${qtyDispCol}${rowNum}*${rateCol}${rowNum}`,
          result: r.amountDispatched,
        };
      } else if (col.key === "balanceAmount" && rateCol && balQtyCol) {
        cell.value = {
          formula: `${rateCol}${rowNum}*${balQtyCol}${rowNum}`,
          result: r.balanceAmount,
        };
      } else {
        const raw = r[col.key];
        if (col.isNumeric) {
          cell.value = Number(raw ?? 0);
        } else {
          const cleaned = cleanRegisterValue(raw as string | null);
          cell.value = cleaned ?? null;
          if (cleaned) {
            maxContentLen[cIdx] = Math.max(maxContentLen[cIdx], Math.min(40, cleaned.length + 2));
          }
        }
      }

      cell.font = { name: "Calibri", size: 9.5, color: { argb: "FF0F172A" } };
      cell.alignment = {
        vertical: "middle",
        horizontal: col.align ?? "left",
        wrapText: true,
      };
      if (col.isCurrency) {
        cell.numFmt = "#,##0.00";
      } else if (col.isNumeric) {
        cell.numFmt = "#,##0";
      }
      if (col.key === "status") {
        cell.font = {
          name: "Calibri",
          size: 9.5,
          bold: true,
          color: {
            argb:
              r.status === "DISP"
                ? "FF047857"
                : r.status === "PARTIAL"
                  ? "FF1D4ED8"
                  : "FFB45309",
          },
        };
      }
      if (rIdx % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      }
      cell.border = {
        top: { style: "thin", color: { argb: "FFCBD5E1" } },
        left: { style: "thin", color: { argb: "FFCBD5E1" } },
        bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
        right: { style: "thin", color: { argb: "FFCBD5E1" } },
      };
    });
  });

  // Grand Total Row
  if (rows.length > 0) {
    const lastDataRow = firstDataRow + rows.length - 1;
    const totalRowNum = lastDataRow + 1;
    const totalRow = sheet.getRow(totalRowNum);
    totalRow.height = 22;

    const sumKeys = new Set([
      "qtyReceived",
      "qtyDespatch",
      "balQty",
      "amountReceived",
      "amountDispatched",
      "balanceAmount",
    ]);

    activeCols.forEach((col, cIdx) => {
      const cell = totalRow.getCell(cIdx + 1);
      const colLtr = sheet.getColumn(cIdx + 1).letter;
      if (cIdx === 0) {
        cell.value = "TOTAL";
      } else if (sumKeys.has(col.key)) {
        const sumResult = rows.reduce((s, r) => s + Number(r[col.key] ?? 0), 0);
        cell.value = {
          formula: `SUM(${colLtr}${firstDataRow}:${colLtr}${lastDataRow})`,
          result: sumResult,
        };
        cell.numFmt = col.isCurrency ? "#,##0.00" : "#,##0";
      }
      cell.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FF0F172A" } };
      cell.alignment = {
        vertical: "middle",
        horizontal: col.isNumeric ? "right" : "center",
      };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
      cell.border = {
        top: { style: "thin", color: { argb: "FF334155" } },
        left: { style: "thin", color: { argb: "FF94A3B8" } },
        bottom: { style: "double", color: { argb: "FF0F172A" } },
        right: { style: "thin", color: { argb: "FF94A3B8" } },
      };
    });
  }

  // Apply clean auto-widths
  activeCols.forEach((col, cIdx) => {
    const minW = col.minWidth ?? 10;
    const maxW = col.maxWidth ?? 38;
    const computed = Math.max(minW, Math.min(maxW, maxContentLen[cIdx] + 2));
    sheet.getColumn(cIdx + 1).width = computed;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
