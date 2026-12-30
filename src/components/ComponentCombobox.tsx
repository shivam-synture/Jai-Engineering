"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ComponentRecord } from "@/types/erp";
import { ChevronDown, Search } from "lucide-react";

function formatComponentLabel(c: ComponentRecord) {
  return `${c.name} (${c.size_label}) — ${c.base_drawing_no}`;
}

export function ComponentCombobox({
  components,
  value,
  onChange,
  placeholder = "Search component, size, drawing, or IN code...",
  className = "",
}: {
  components: ComponentRecord[];
  value: string;
  onChange: (componentId: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const selected = useMemo(
    () => components.find((c) => c.id === value) ?? null,
    [components, value]
  );

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setIsTyping(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const displayValue = isTyping ? query : selected ? formatComponentLabel(selected) : "";

  const filtered = useMemo(() => {
    const q = isTyping ? query.trim().toLowerCase() : "";
    if (!q) return components;
    return components.filter((c) => {
      const hay = [
        c.name,
        c.size_label,
        c.pump_series,
        c.catalog_code,
        c.base_drawing_no,
        ...(c.variants ?? []).flatMap((v) => [
          v.in_code ?? "",
          v.raw_code ?? "",
          v.material_grade ?? "",
        ]),
      ]
        .join(" ")
        .toLowerCase();
      return q.split(/\s+/).every((tok) => hay.includes(tok));
    });
  }, [components, query, isTyping]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-slate-400" />
        <input
          type="text"
          value={displayValue}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            setIsTyping(true);
            setQuery("");
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsTyping(true);
            setOpen(true);
          }}
          className="w-full rounded border border-slate-300 bg-white pl-7 pr-7 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
        />
        <button
          type="button"
          tabIndex={-1}
          onMouseDown={(e) => {
            e.preventDefault();
            if (open) {
              setOpen(false);
              setIsTyping(false);
            } else {
              setOpen(true);
              setIsTyping(true);
              setQuery("");
            }
          }}
          className="absolute right-1.5 text-slate-400 hover:text-slate-600"
          aria-label="Toggle component suggestions"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </div>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1 max-h-60 overflow-y-auto rounded-md border border-slate-200 bg-white shadow-lg">
          <div className="sticky top-0 z-10 border-b border-slate-100 bg-slate-50 px-3 py-1 text-[10px] text-slate-500">
            Showing {filtered.length} of {components.length} components
          </div>
          {filtered.length === 0 ? (
            <div className="px-3 py-2 text-xs text-slate-500">
              No matching components found.
            </div>
          ) : (
            filtered.map((c) => {
              const isSelected = c.id === value;
              return (
                <button
                  key={c.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onChange(c.id);
                    setIsTyping(false);
                    setQuery("");
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-1.5 text-left text-xs hover:bg-blue-50 ${
                    isSelected ? "bg-blue-50/80 font-semibold text-blue-900" : "text-slate-800"
                  }`}
                >
                  <div className="truncate">
                    {c.name} ({c.size_label})
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 truncate">
                    {c.base_drawing_no}
                    {c.variants?.length
                      ? ` · ${c.variants.map((v) => v.in_code || v.material_grade).join(", ")}`
                      : ""}
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
