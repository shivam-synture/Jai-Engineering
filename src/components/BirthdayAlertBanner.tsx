"use client";

import Link from "next/link";
import { useState } from "react";
import type { BirthdayWorker } from "@/lib/dal/hrms";
import { Cake, X } from "lucide-react";

export function BirthdayAlertBanner({ birthdays }: { birthdays: BirthdayWorker[] }) {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed || birthdays.length === 0) return null;

  return (
    <div className="no-print bg-gradient-to-r from-amber-50 via-rose-50 to-amber-50 border-b border-amber-300 px-4 lg:px-8 py-2.5 text-xs text-amber-950 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-amber-200/80 text-amber-900 shrink-0">
          <Cake className="h-4 w-4" />
        </span>
        <div>
          <span className="font-bold">Worker Birthday Alert Today: </span>
          {birthdays.map((b, i) => (
            <span key={b.id}>
              {i > 0 && ", "}
              <strong>{b.full_name}</strong> ({b.worker_code} · {b.designation}
              {b.assigned_machine ? ` · ${b.assigned_machine}` : ""})
            </span>
          ))}
          <span className="ml-2 text-amber-800">— Wish them a Happy Birthday!</span>
          <Link
            href="/dashboard/hrms"
            className="ml-2 font-semibold text-amber-900 underline hover:text-amber-700"
          >
            Open HRMS →
          </Link>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="rounded p-1 text-amber-700 hover:bg-amber-200/60"
        aria-label="Dismiss birthday alert"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
