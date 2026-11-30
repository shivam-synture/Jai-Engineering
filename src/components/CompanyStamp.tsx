"use client";

export function CompanyStamp({ label = "Inspected by:" }: { label?: string }) {
  return (
    <div className="inline-flex flex-col items-center justify-center select-none">
      <div className="relative flex h-24 w-24 items-center justify-center rounded-full border-2 border-indigo-700/80 text-indigo-800/85 rotate-[-6deg]">
        <div className="flex h-20 w-20 flex-col items-center justify-center rounded-full border border-indigo-700/70 px-1 text-center">
          <span className="text-[7px] font-bold tracking-tight uppercase leading-tight">
            JAI ENGINEERING &amp; REPAIRING WORKS
          </span>
          <span className="my-0.5 text-[8px] font-semibold border-y border-indigo-700/60 px-1">
            {label}
          </span>
          <span className="text-[8px] font-bold tracking-widest uppercase">
            ★ PUNE ★
          </span>
        </div>
      </div>
    </div>
  );
}
