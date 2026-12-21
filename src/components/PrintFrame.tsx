"use client";

import { Printer, X } from "lucide-react";

export function PrintFrame({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;

  return (
    <div className="print-backdrop fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 p-4 flex items-start justify-center">
      <div className="print-dialog w-full max-w-[222mm] rounded-lg bg-white shadow-xl border border-slate-300 overflow-hidden my-4">
        <div className="no-print flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div className="text-sm font-semibold text-slate-900">{title}</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save A4 PDF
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
        <div className="print-sheet w-full sm:w-[210mm] min-h-[297mm] mx-auto p-[10mm] sm:p-[12mm] bg-white text-slate-900 box-border">
          {children}
        </div>
      </div>
    </div>
  );
}
