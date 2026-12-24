"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

export function DismissibleBanner({
  variant,
  message,
  onClose,
  autoCloseMs = 5000,
  className = "",
}: {
  variant: "success" | "error" | "warning";
  message: string | null | undefined;
  onClose: () => void;
  autoCloseMs?: number;
  className?: string;
}) {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!message || autoCloseMs <= 0) return;
    const timer = window.setTimeout(() => {
      onCloseRef.current();
    }, autoCloseMs);
    return () => window.clearTimeout(timer);
  }, [message, autoCloseMs]);

  if (!message) return null;

  const styles =
    variant === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : variant === "warning"
        ? "border-amber-200 bg-amber-50 text-amber-800"
        : "border-rose-200 bg-rose-50 text-rose-800";

  const closeBtnStyles =
    variant === "success"
      ? "text-emerald-700 hover:bg-emerald-100 hover:text-emerald-950"
      : variant === "warning"
        ? "text-amber-700 hover:bg-amber-100 hover:text-amber-950"
        : "text-rose-700 hover:bg-rose-100 hover:text-rose-950";

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`rounded-lg border p-3 text-xs flex items-center justify-between gap-3 ${styles} ${className}`}
    >
      <span className="flex-1">{message}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close notification"
        title="Close"
        className={`rounded p-0.5 transition-colors shrink-0 ${closeBtnStyles}`}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
