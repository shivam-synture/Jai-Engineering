import { NextResponse } from "next/server";
import { connection } from "next/server";
import { requireAuthorizedStaff } from "@/lib/dal/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCommonInwardRegisterRows } from "@/lib/dal/inward-register";
import { selectActiveRegisterColumns } from "@/lib/utils/inward-register-export";
import { buildCommonInwardRegisterWorkbook } from "@/lib/utils/inward-register-xlsx";

export async function GET(request: Request) {
  await connection();

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured." }, { status: 503 });
  }

  try {
    await requireAuthorizedStaff([
      "ADMIN",
      "SUPERVISOR",
      "STORE_DISPATCH",
      "QA_NDT_ENGINEER",
      "ACCOUNTS",
    ]);
  } catch (e) {
    const msg = (e as Error).message;
    const status = msg.toLowerCase().includes("authentication") ? 401 : 403;
    return NextResponse.json({ ok: false, error: msg }, { status });
  }

  const { searchParams } = new URL(request.url);
  const poId = searchParams.get("poId") || undefined;
  const trackParam = searchParams.get("track");
  const track =
    trackParam === "KSB" || trackParam === "JSONS" ? trackParam : "ALL";
  const statusParam = searchParams.get("status");
  const statusFilter =
    statusParam === "PENDING" || statusParam === "DISP" ? statusParam : "ALL";
  const fromDate = searchParams.get("fromDate") || undefined;
  const toDate = searchParams.get("toDate") || undefined;
  const batchIdsParam = searchParams.get("batchIds") || "";
  const batchIds = batchIdsParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const hideEmpty = searchParams.get("hideEmpty") !== "0";
  const format = searchParams.get("format") || "xlsx";

  const rows = await getCommonInwardRegisterRows({
    poId,
    track,
    status: statusFilter,
    fromDate,
    toDate,
    batchIds: batchIds.length > 0 ? batchIds : undefined,
  });

  if (format === "json") {
    const activeColumns = selectActiveRegisterColumns(rows, hideEmpty);
    return NextResponse.json({
      ok: true,
      rows,
      activeColumns,
    });
  }

  const parts: string[] = [];
  if (poId && rows[0]?.poNo) parts.push(`PO ${rows[0].poNo}`);
  else if (track !== "ALL") parts.push(`${track} Track`);
  if (statusFilter !== "ALL") parts.push(statusFilter === "DISP" ? "Dispatched" : "Pending Balance");
  if (fromDate || toDate) parts.push(`${fromDate ?? "..."} to ${toDate ?? "..."}`);

  const buffer = await buildCommonInwardRegisterWorkbook(rows, {
    hideEmptyColumns: hideEmpty,
    subtitle: parts.length > 0 ? parts.join(" · ") : "All Inward Lots",
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  const poTag = poId && rows[0]?.poNo ? `_PO_${rows[0].poNo.replace(/[^a-zA-Z0-9_-]/g, "_")}` : "";
  const filename = `OVERALL_COMMON_INWARD_REGISTER${poTag}_${dateTag}.xlsx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
