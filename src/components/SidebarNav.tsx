"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  ClipboardList,
  Cog,
  FileCheck2,
  LayoutDashboard,
  Layers,
  ListChecks,
  Truck,
  Users,
} from "lucide-react";

const NAV_GROUPS = [
  {
    label: "Core Masters",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
      { href: "/dashboard/customers", label: "Customer Companies", icon: Building2 },
      { href: "/dashboard/components", label: "Product Catalog (PDI)", icon: Layers },
      { href: "/dashboard/masters", label: "Master Lookups", icon: ListChecks },
    ],
  },
  {
    label: "End-to-End Job-Work Flow",
    items: [
      { href: "/dashboard/orders", label: "PO & Inward Ledger", icon: ClipboardList },
      { href: "/dashboard/production", label: "Machining & Rework", icon: Cog },
      { href: "/dashboard/quality", label: "Quality, Hydro & LPT", icon: FileCheck2 },
      { href: "/dashboard/dispatch", label: "Delivery Challans", icon: Truck },
    ],
  },
  {
    label: "HRMS & Payroll",
    items: [
      { href: "/dashboard/hrms", label: "Workers, Attendance & Salary", icon: Users },
    ],
  },
  // {
  //   label: "System",
  //   items: [{ href: "/dashboard/settings/supabase", label: "Supabase & Schema", icon: Database }],
  // },
];

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="flex-1 min-h-0 p-3 space-y-5 overflow-y-auto">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <div className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {group.label}
          </div>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active =
                item.href === "/dashboard"
                  ? pathname === "/dashboard"
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors ${active
                        ? "bg-blue-600 text-white"
                        : "text-slate-300 hover:bg-slate-800 hover:text-white"
                      }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
