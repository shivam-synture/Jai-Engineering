"use client";

import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";

export function PrintFrame({
  open,
  title,
  onClose,
  orientation = "portrait",
  fitToScreen = false,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  orientation?: "portrait" | "landscape";
  fitToScreen?: boolean;
  children: React.ReactNode;
}) {
  if (!open || typeof document === "undefined") return null;
  const isLandscape = orientation === "landscape";

  return createPortal(
    <div className="print-backdrop fixed inset-0 z-[70] overflow-hidden bg-slate-900/60 p-4 flex items-center justify-center">
      {isLandscape && (
        <style>{`@media print { @page { size: A4 landscape; margin: 0; } }`}</style>
      )}
      <div
        className={`print-dialog w-full rounded-lg bg-white shadow-xl border border-slate-300 flex flex-col max-h-[92vh] overflow-hidden print:max-h-none print:overflow-visible ${
          isLandscape
            ? fitToScreen
              ? "print-dialog-landscape max-w-[96vw] xl:max-w-[308mm]"
              : "print-dialog-landscape max-w-[308mm]"
            : "max-w-[222mm]"
        }`}
      >
        <div className="no-print flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3 shrink-0">
          <div className="text-sm font-semibold text-slate-900">{title}</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Printer className="h-3.5 w-3.5" />
              {isLandscape ? "Print / Save A4 Landscape PDF" : "Print / Save A4 PDF"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div
          className={`flex-1 overflow-y-auto print:overflow-visible ${
            fitToScreen ? "overflow-x-hidden" : "overflow-x-auto"
          }`}
        >
          <div
            className={`print-sheet bg-white text-slate-900 box-border mx-auto ${
              isLandscape
                ? fitToScreen
                  ? "print-sheet-landscape w-full p-4 sm:p-[7mm] min-h-[210mm] print:w-[297mm]"
                  : "print-sheet-landscape w-full min-w-[277mm] sm:w-[297mm] min-h-[210mm] p-[8mm] sm:p-[10mm]"
                : "w-full sm:w-[210mm] min-h-[297mm] p-[10mm] sm:p-[12mm]"
            }`}
          >
            {children}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
