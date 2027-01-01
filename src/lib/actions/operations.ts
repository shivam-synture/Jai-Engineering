"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { requireAuthorizedStaff } from "@/lib/dal/auth";
import {
  deliveryChallanCreateSchema,
  hydroCertificateCreateSchema,
  inspectionReportCreateSchema,
  inwardBatchCreateSchema,
  inwardBatchUpdateSchema,
  lptCertificateCreateSchema,
  poLineItemAddSchema,
  purchaseOrderCreateSchema,
  purchaseOrderMultiCreateSchema,
  purchaseOrderUpdateSchema,
  taxInvoiceCreateSchema,
} from "@/lib/validation/schemas";
import { inrAmountToWords } from "@/lib/utils/number-to-words";
import type { ActionResult } from "@/types/erp";

function revalidateAllErpPaths() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/orders");
  revalidatePath("/dashboard/production");
  revalidatePath("/dashboard/quality");
  revalidatePath("/dashboard/dispatch");
}

type SupabaseClientType = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;

async function insertInwardBatchWithPieces(
  supabase: SupabaseClientType,
  poLineItemId: string,
  input: {
    inward_challan_no?: string | null;
    inward_challan_date?: string | null;
    received_date: string;
    ksb_batch_ref?: string | null;
    jsons_dc_no?: string | null;
    jsons_dc_date?: string | null;
    goods_value_inr?: number | null;
    nature_of_processing?: string | null;
    expected_duration_days?: number | null;
    register_meta?: Record<string, string | null | undefined>;
    pieces: {
      jai_serial_no: string;
      heat_no: string;
      po_piece_ref?: string | null;
      jsons_po_seq_ref?: string | null;
      incoming_crack?: boolean;
      incoming_crack_note?: string | null;
    }[];
  },
  actorId: string | null
): Promise<string> {
  const { data: batch, error: batchErr } = await supabase
    .from("inward_batches")
    .insert({
      po_line_item_id: poLineItemId,
      inward_challan_no: input.inward_challan_no || null,
      inward_challan_date: input.inward_challan_date || null,
      received_date: input.received_date,
      received_qty: input.pieces.length,
      ksb_batch_ref: input.ksb_batch_ref || null,
      jsons_dc_no: input.jsons_dc_no || null,
      jsons_dc_date: input.jsons_dc_date || null,
      goods_value_inr: input.goods_value_inr ?? null,
      nature_of_processing: input.nature_of_processing || null,
      expected_duration_days: input.expected_duration_days ?? 365,
      register_meta: input.register_meta ?? {},
      entered_by: actorId,
    })
    .select("id")
    .single();

  if (batchErr || !batch) {
    throw new Error(batchErr?.message ?? "Failed to create inward batch.");
  }

  const piecesPayload = input.pieces.map((p) => ({
    inward_batch_id: batch.id,
    po_line_item_id: poLineItemId,
    jai_serial_no: p.jai_serial_no,
    heat_no: p.heat_no,
    po_piece_ref: p.po_piece_ref || null,
    jsons_po_seq_ref: p.jsons_po_seq_ref || null,
    current_status: p.incoming_crack ? "CRACK_REJECTED" : "RECEIVED",
    incoming_crack_note: p.incoming_crack_note || null,
  }));

  const { error: pieceErr } = await supabase.from("casting_pieces").insert(piecesPayload);
  if (pieceErr) {
    throw new Error(pieceErr.message);
  }

  return batch.id;
}

async function syncExistingInwardBatchWithPieces(
  supabase: SupabaseClientType,
  poLineItemId: string,
  input: {
    batch_id: string;
    received_date: string;
    ksb_batch_ref?: string | null;
    jsons_dc_no?: string | null;
    jsons_dc_date?: string | null;
    goods_value_inr?: number | null;
    nature_of_processing?: string | null;
    expected_duration_days?: number | null;
    register_meta?: Record<string, string | null | undefined>;
    pieces: {
      id?: string | null;
      jai_serial_no: string;
      heat_no: string;
      po_piece_ref?: string | null;
      jsons_po_seq_ref?: string | null;
      incoming_crack?: boolean;
      incoming_crack_note?: string | null;
    }[];
  }
) {
  const { data: existingPieces, error: fetchErr } = await supabase
    .from("casting_pieces")
    .select("id, jai_serial_no, current_status")
    .eq("inward_batch_id", input.batch_id)
    .eq("po_line_item_id", poLineItemId);

  if (fetchErr) {
    throw new Error(fetchErr.message);
  }

  const existingById = new Map(
    (existingPieces ?? []).map((p) => [
      p.id as string,
      p as { id: string; jai_serial_no: string; current_status: string },
    ])
  );

  const incomingIds = new Set(
    input.pieces.map((p) => p.id).filter((id): id is string => Boolean(id))
  );

  for (const existing of existingById.values()) {
    if (!incomingIds.has(existing.id)) {
      if (existing.current_status !== "RECEIVED" && existing.current_status !== "CRACK_REJECTED") {
        throw new Error(
          `Cannot remove Job Sr. No. ${existing.jai_serial_no} because its status is already ${existing.current_status}.`
        );
      }
      const { error: delErr } = await supabase
        .from("casting_pieces")
        .delete()
        .eq("id", existing.id);
      if (delErr) {
        if (delErr.code === "23503") {
          throw new Error(
            `Cannot remove Job Sr. No. ${existing.jai_serial_no} because it is already linked to inspection, hydro, or challan records.`
          );
        }
        throw new Error(delErr.message);
      }
    }
  }

  for (const p of input.pieces) {
    if (p.id && existingById.has(p.id)) {
      const prev = existingById.get(p.id)!;
      const canToggleCrack =
        prev.current_status === "RECEIVED" || prev.current_status === "CRACK_REJECTED";
      const nextStatus = canToggleCrack
        ? p.incoming_crack
          ? "CRACK_REJECTED"
          : "RECEIVED"
        : prev.current_status;

      const { error: updPieceErr } = await supabase
        .from("casting_pieces")
        .update({
          jai_serial_no: p.jai_serial_no,
          heat_no: p.heat_no,
          po_piece_ref: p.po_piece_ref || null,
          jsons_po_seq_ref: p.jsons_po_seq_ref || null,
          incoming_crack_note: p.incoming_crack_note || null,
          current_status: nextStatus,
        })
        .eq("id", p.id);

      if (updPieceErr) {
        throw new Error(updPieceErr.message);
      }
    } else {
      const { error: insPieceErr } = await supabase.from("casting_pieces").insert({
        inward_batch_id: input.batch_id,
        po_line_item_id: poLineItemId,
        jai_serial_no: p.jai_serial_no,
        heat_no: p.heat_no,
        po_piece_ref: p.po_piece_ref || null,
        jsons_po_seq_ref: p.jsons_po_seq_ref || null,
        current_status: p.incoming_crack ? "CRACK_REJECTED" : "RECEIVED",
        incoming_crack_note: p.incoming_crack_note || null,
      });

      if (insPieceErr) {
        throw new Error(insPieceErr.message);
      }
    }
  }

  const { error: updBatchErr } = await supabase
    .from("inward_batches")
    .update({
      received_date: input.received_date,
      received_qty: input.pieces.length,
      ksb_batch_ref: input.ksb_batch_ref || null,
      jsons_dc_no: input.jsons_dc_no || null,
      jsons_dc_date: input.jsons_dc_date || null,
      goods_value_inr: input.goods_value_inr ?? null,
      nature_of_processing: input.nature_of_processing || null,
      expected_duration_days: input.expected_duration_days ?? 365,
      register_meta: input.register_meta ?? {},
    })
    .eq("id", input.batch_id)
    .eq("po_line_item_id", poLineItemId);

  if (updBatchErr) {
    throw new Error(updBatchErr.message);
  }
}

export async function createPurchaseOrderAction(
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Configure .env.local to create live Purchase Orders." };
  }

  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff(["ADMIN", "SUPERVISOR", "STORE_DISPATCH"]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const isMulti =
    typeof payload === "object" &&
    payload !== null &&
    "lines" in payload &&
    Array.isArray((payload as { lines?: unknown }).lines);

  const multiParsed = isMulti ? purchaseOrderMultiCreateSchema.safeParse(payload) : null;
  const singleParsed = !isMulti ? purchaseOrderCreateSchema.safeParse(payload) : null;

  if (multiParsed && !multiParsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted Purchase Order fields.",
      fieldErrors: multiParsed.error.flatten().fieldErrors,
    };
  }
  if (singleParsed && !singleParsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted Purchase Order fields.",
      fieldErrors: singleParsed.error.flatten().fieldErrors,
    };
  }

  const header = multiParsed ? multiParsed.data : singleParsed!.data;
  const lines = multiParsed ? multiParsed.data.lines : [singleParsed!.data];

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { data: po, error: poErr } = await supabase
    .from("purchase_orders")
    .upsert(
      {
        flow_type: header.flow_type,
        customer_id: header.customer_id,
        end_oem_id: header.end_oem_id,
        ksb_po_no: header.ksb_po_no,
        ksb_po_date: header.ksb_po_date || null,
        foundry_po_ref: header.foundry_po_ref || null,
        payment_terms: header.payment_terms || null,
        delivery_terms: header.delivery_terms || null,
        buyer_contact_name: header.buyer_contact_name || null,
        priority: header.priority,
        financial_year: header.financial_year,
        remarks: header.remarks || null,
        created_by: actorId,
      },
      { onConflict: "ksb_po_no,customer_id" }
    )
    .select("id")
    .single();

  if (poErr || !po) {
    return { ok: false, error: poErr?.message ?? "PO creation failed" };
  }

  const lineRows = lines.map((line) => ({
    purchase_order_id: po.id,
    line_item_no: line.line_item_no,
    component_id: line.component_id,
    variant_id: line.variant_id || null,
    ksb_ordered_qty: line.ksb_ordered_qty,
    unit_rate_inr: line.unit_rate_inr,
    ksb_required_month: line.ksb_required_month || null,
    delivery_date: line.delivery_date || null,
    production_order_no: line.production_order_no || null,
    raw_material_code: line.raw_material_code || null,
    inspection_info: line.inspection_info || null,
    flange_drg_no: line.flange_drg_no || null,
    hydro_plan_ref: line.hydro_plan_ref || null,
    material_wt_kg: line.material_wt_kg ?? null,
    product_code: line.product_code || null,
    jsons_po_seq_no: line.jsons_po_seq_no || null,
    draw_ref_no: line.draw_ref_no || null,
    ksb_despatch_month: line.ksb_despatch_month || null,
    flange_confirmed: line.flange_confirmed,
    flange_standard_override: line.flange_standard_override || null,
    remarks: line.remarks || null,
  }));

  for (const line of lines) {
    if (line.inward_batch && line.inward_batch.pieces.length > line.ksb_ordered_qty) {
      return {
        ok: false,
        error: `Inward Qty (${line.inward_batch.pieces.length}) cannot exceed Ordered Qty (${line.ksb_ordered_qty}) for Item ${line.line_item_no}.`,
      };
    }
  }

  const { data: insertedLines, error: lineErr } = await supabase
    .from("po_line_items")
    .insert(lineRows)
    .select("id");

  if (lineErr || !insertedLines) {
    return { ok: false, error: lineErr?.message ?? "Failed to create PO line items." };
  }

  try {
    for (let i = 0; i < lines.length; i++) {
      const inward = lines[i].inward_batch;
      const lineId = insertedLines[i]?.id as string | undefined;
      if (inward && lineId) {
        await insertInwardBatchWithPieces(supabase, lineId, inward, actorId);
      }
    }
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  revalidateAllErpPaths();
  revalidatePath(`/dashboard/orders/${po.id}`);
  return { ok: true, data: { id: po.id } };
}

export async function addPoLineItemAction(
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }

  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff(["ADMIN", "SUPERVISOR", "STORE_DISPATCH"]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = poLineItemAddSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted PO Component fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const d = parsed.data;
  if (d.inward_batch && d.inward_batch.pieces.length > d.ksb_ordered_qty) {
    return {
      ok: false,
      error: `Inward Qty (${d.inward_batch.pieces.length}) cannot exceed Ordered Qty (${d.ksb_ordered_qty}).`,
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { data: inserted, error } = await supabase
    .from("po_line_items")
    .insert({
      purchase_order_id: d.purchase_order_id,
      line_item_no: d.line_item_no,
      component_id: d.component_id,
      variant_id: d.variant_id || null,
      ksb_ordered_qty: d.ksb_ordered_qty,
      unit_rate_inr: d.unit_rate_inr,
      ksb_required_month: d.ksb_required_month || null,
      delivery_date: d.delivery_date || null,
      production_order_no: d.production_order_no || null,
      raw_material_code: d.raw_material_code || null,
      inspection_info: d.inspection_info || null,
      flange_drg_no: d.flange_drg_no || null,
      hydro_plan_ref: d.hydro_plan_ref || null,
      material_wt_kg: d.material_wt_kg ?? null,
      product_code: d.product_code || null,
      jsons_po_seq_no: d.jsons_po_seq_no || null,
      draw_ref_no: d.draw_ref_no || null,
      ksb_despatch_month: d.ksb_despatch_month || null,
      flange_confirmed: d.flange_confirmed,
      flange_standard_override: d.flange_standard_override || null,
      remarks: d.remarks || null,
    })
    .select("id")
    .single();

  if (error || !inserted) {
    return { ok: false, error: error?.message ?? "Failed to add PO component." };
  }

  if (d.inward_batch) {
    try {
      await insertInwardBatchWithPieces(supabase, inserted.id, d.inward_batch, actorId);
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  }

  revalidateAllErpPaths();
  revalidatePath(`/dashboard/orders/${d.purchase_order_id}`);
  return { ok: true, data: { id: inserted.id } };
}

export async function deletePoLineItemAction(
  lineItemId: string,
  purchaseOrderId: string
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }

  try {
    await requireAuthorizedStaff(["ADMIN", "SUPERVISOR"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { count } = await supabase
    .from("inward_batches")
    .select("id", { count: "exact", head: true })
    .eq("po_line_item_id", lineItemId);

  if ((count ?? 0) > 0) {
    return {
      ok: false,
      error: "Cannot remove a PO Component that already has inward batches logged.",
    };
  }

  const { error } = await supabase.from("po_line_items").delete().eq("id", lineItemId);
  if (error) return { ok: false, error: error.message };

  revalidateAllErpPaths();
  revalidatePath(`/dashboard/orders/${purchaseOrderId}`);
  return { ok: true };
}

export async function deletePurchaseOrderAction(
  purchaseOrderId: string
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }

  try {
    await requireAuthorizedStaff(["ADMIN", "SUPERVISOR"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { error } = await supabase.rpc("delete_purchase_order_cascade", {
    p_po_id: purchaseOrderId,
  });
  if (error) {
    return { ok: false, error: error.message };
  }

  revalidateAllErpPaths();
  return { ok: true };
}

export async function updatePurchaseOrderAction(
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Configure .env.local to update Purchase Orders." };
  }

  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff(["ADMIN", "SUPERVISOR", "STORE_DISPATCH"]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = purchaseOrderUpdateSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted Purchase Order fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const d = parsed.data;
  if (d.inward_batches && d.inward_batches.length > 0) {
    const totalBatchPieces = d.inward_batches.reduce((sum, b) => sum + b.pieces.length, 0);
    if (totalBatchPieces > d.ksb_ordered_qty) {
      return {
        ok: false,
        error: `Total inward pieces (${totalBatchPieces}) cannot exceed Ordered Qty (${d.ksb_ordered_qty}).`,
      };
    }
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { error: poErr } = await supabase
    .from("purchase_orders")
    .update({
      flow_type: d.flow_type,
      customer_id: d.customer_id,
      end_oem_id: d.end_oem_id,
      ksb_po_no: d.ksb_po_no,
      ksb_po_date: d.ksb_po_date || null,
      foundry_po_ref: d.foundry_po_ref || null,
      payment_terms: d.payment_terms || null,
      delivery_terms: d.delivery_terms || null,
      buyer_contact_name: d.buyer_contact_name || null,
      priority: d.priority,
      financial_year: d.financial_year,
      remarks: d.remarks || null,
    })
    .eq("id", d.purchase_order_id);

  if (poErr) {
    return { ok: false, error: poErr.message };
  }

  const { error: lineErr } = await supabase
    .from("po_line_items")
    .update({
      line_item_no: d.line_item_no,
      component_id: d.component_id,
      variant_id: d.variant_id || null,
      ksb_ordered_qty: d.ksb_ordered_qty,
      unit_rate_inr: d.unit_rate_inr,
      ksb_required_month: d.ksb_required_month || null,
      delivery_date: d.delivery_date || null,
      production_order_no: d.production_order_no || null,
      raw_material_code: d.raw_material_code || null,
      inspection_info: d.inspection_info || null,
      flange_drg_no: d.flange_drg_no || null,
      hydro_plan_ref: d.hydro_plan_ref || null,
      material_wt_kg: d.material_wt_kg ?? null,
      product_code: d.product_code || null,
      jsons_po_seq_no: d.jsons_po_seq_no || null,
      draw_ref_no: d.draw_ref_no || null,
      ksb_despatch_month: d.ksb_despatch_month || null,
      flange_confirmed: d.flange_confirmed,
      flange_standard_override: d.flange_standard_override || null,
      remarks: d.remarks || null,
    })
    .eq("id", d.po_line_item_id);

  if (lineErr) {
    return { ok: false, error: lineErr.message };
  }

  if (d.inward_batches && d.inward_batches.length > 0) {
    try {
      for (const batchInput of d.inward_batches) {
        if (batchInput.batch_id) {
          await syncExistingInwardBatchWithPieces(supabase, d.po_line_item_id, {
            ...batchInput,
            batch_id: batchInput.batch_id,
          });
        } else {
          await insertInwardBatchWithPieces(supabase, d.po_line_item_id, batchInput, actorId);
        }
      }
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  }

  revalidateAllErpPaths();
  revalidatePath(`/dashboard/orders/${d.purchase_order_id}`);
  return { ok: true, data: { id: d.purchase_order_id } };
}

export async function logInwardBatchAction(
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }

  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff(["ADMIN", "SUPERVISOR", "STORE_DISPATCH"]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = inwardBatchCreateSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted Inward Batch fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  try {
    const batchId = await insertInwardBatchWithPieces(supabase, d.po_line_item_id, d, actorId);
    revalidateAllErpPaths();
    return { ok: true, data: { id: batchId } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function updateInwardBatchAction(
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }

  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff(["ADMIN", "SUPERVISOR", "STORE_DISPATCH"]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = inwardBatchUpdateSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted Inward Batch fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { data: poLine, error: lineErr } = await supabase
    .from("po_line_items")
    .select("id, purchase_order_id, ksb_ordered_qty")
    .eq("id", d.po_line_item_id)
    .single();

  if (lineErr || !poLine) {
    return { ok: false, error: lineErr?.message ?? "PO line item not found." };
  }

  const { data: otherPieces } = await supabase
    .from("casting_pieces")
    .select("id, inward_batch_id")
    .eq("po_line_item_id", d.po_line_item_id);

  const otherCount = (otherPieces ?? []).filter(
    (p) => !d.batch_id || p.inward_batch_id !== d.batch_id
  ).length;
  if (otherCount + d.pieces.length > Number(poLine.ksb_ordered_qty ?? 0)) {
    return {
      ok: false,
      error: `Total inward pieces (${otherCount + d.pieces.length}) cannot exceed Ordered Qty (${poLine.ksb_ordered_qty}).`,
    };
  }

  try {
    const batchId = d.batch_id
      ? (await syncExistingInwardBatchWithPieces(supabase, d.po_line_item_id, {
          ...d,
          batch_id: d.batch_id,
        }),
        d.batch_id)
      : await insertInwardBatchWithPieces(supabase, d.po_line_item_id, d, actorId);

    revalidateAllErpPaths();
    revalidatePath(`/dashboard/orders/${poLine.purchase_order_id}`);
    return { ok: true, data: { id: batchId } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function updatePieceStatusAction(
  pieceId: string,
  status: string,
  note?: string
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }

  try {
    await requireAuthorizedStaff([
      "ADMIN",
      "SUPERVISOR",
      "QA_NDT_ENGINEER",
      "STORE_DISPATCH",
      "OPERATOR",
    ]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const updateData: Record<string, unknown> = { current_status: status };
  if (note !== undefined) updateData.incoming_crack_note = note;

  const { error } = await supabase
    .from("casting_pieces")
    .update(updateData)
    .eq("id", pieceId);

  if (error) return { ok: false, error: error.message };

  revalidateAllErpPaths();
  return { ok: true, data: undefined };
}

export async function createInspectionReportAction(
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }

  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff([
      "ADMIN",
      "SUPERVISOR",
      "QA_NDT_ENGINEER",
      "OPERATOR",
    ]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = inspectionReportCreateSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted Inspection Report fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { data: report, error: repErr } = await supabase
    .from("inspection_reports")
    .insert({
      report_no: d.report_no,
      report_kind: d.report_kind,
      format_code: d.format_code,
      component_id: d.component_id,
      customer_id: d.customer_id,
      report_date: d.inspection_date,
      operation_start_date: d.operation_start_date || null,
      challan_no: d.challan_no || null,
      total_qty: d.total_qty ?? null,
      hydro_note: d.hydro_note || null,
      crack_remarks: d.crack_remarks || null,
      status: d.overall_result,
      inspected_by: actorId,
    })
    .select("id")
    .single();

  if (repErr || !report) {
    return { ok: false, error: repErr?.message ?? "Failed to save inspection report." };
  }

  const obsPayload = d.observations.map((o) => ({
    report_id: report.id,
    casting_piece_id: o.casting_piece_id,
    param_id: o.param_id,
    observed_text: o.observed_text || null,
    observed_numeric: o.observed_numeric ?? null,
    is_pass: o.is_pass,
    machine_no: o.machine_no || null,
    operator_name: o.operator_name || null,
  }));

  const { error: obsErr } = await supabase
    .from("inspection_observations")
    .insert(obsPayload);

  if (obsErr) return { ok: false, error: obsErr.message };

  const pieceIds = Array.from(new Set(d.observations.map((o) => o.casting_piece_id)));
  if (d.report_kind === "PDI") {
    for (const pid of pieceIds) {
      const pieceObs = d.observations.filter((o) => o.casting_piece_id === pid);
      const anyFail = pieceObs.some((o) => !o.is_pass);
      await supabase
        .from("casting_pieces")
        .update({ current_status: anyFail ? "CRACK_REJECTED" : "PDI_OK" })
        .eq("id", pid);
    }
  }

  revalidateAllErpPaths();
  return { ok: true, data: { id: report.id } };
}

export async function updateInspectionReportAction(
  reportId: string,
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }

  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff([
      "ADMIN",
      "SUPERVISOR",
      "QA_NDT_ENGINEER",
      "OPERATOR",
    ]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = inspectionReportCreateSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted Inspection Report fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { error: repErr } = await supabase
    .from("inspection_reports")
    .update({
      report_no: d.report_no,
      report_kind: d.report_kind,
      format_code: d.format_code,
      component_id: d.component_id,
      customer_id: d.customer_id,
      report_date: d.inspection_date,
      operation_start_date: d.operation_start_date || null,
      challan_no: d.challan_no || null,
      total_qty: d.total_qty ?? null,
      hydro_note: d.hydro_note || null,
      crack_remarks: d.crack_remarks || null,
      status: d.overall_result,
      inspected_by: actorId,
    })
    .eq("id", reportId);

  if (repErr) {
    return { ok: false, error: repErr.message };
  }

  const { error: delErr } = await supabase
    .from("inspection_observations")
    .delete()
    .eq("report_id", reportId);
  if (delErr) return { ok: false, error: delErr.message };

  const obsPayload = d.observations.map((o) => ({
    report_id: reportId,
    casting_piece_id: o.casting_piece_id,
    param_id: o.param_id,
    observed_text: o.observed_text || null,
    observed_numeric: o.observed_numeric ?? null,
    is_pass: o.is_pass,
    machine_no: o.machine_no || null,
    operator_name: o.operator_name || null,
  }));

  const { error: obsErr } = await supabase
    .from("inspection_observations")
    .insert(obsPayload);
  if (obsErr) return { ok: false, error: obsErr.message };

  const pieceIds = Array.from(new Set(d.observations.map((o) => o.casting_piece_id)));
  if (d.report_kind === "PDI") {
    for (const pid of pieceIds) {
      const pieceObs = d.observations.filter((o) => o.casting_piece_id === pid);
      const anyFail = pieceObs.some((o) => !o.is_pass);
      await supabase
        .from("casting_pieces")
        .update({ current_status: anyFail ? "CRACK_REJECTED" : "PDI_OK" })
        .eq("id", pid);
    }
  }

  revalidateAllErpPaths();
  return { ok: true, data: { id: reportId } };
}

export async function createHydroCertificateAction(
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }

  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff(["ADMIN", "SUPERVISOR", "QA_NDT_ENGINEER"]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = hydroCertificateCreateSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted Hydro Certificate fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { data: gauge, error: gaugeErr } = await supabase
    .from("instruments")
    .select("id, ident_no, last_cal_date, cal_due_date, status")
    .eq("id", d.pressure_gauge_id)
    .single();

  if (gaugeErr || !gauge) {
    return { ok: false, error: "Selected pressure gauge not found." };
  }
  const isGaugeUsable = gauge.status === "ACTIVE" || gauge.status === "DUE_SOON";
  const calDateSnap = d.gauge_cal_date_snap || gauge.last_cal_date;
  const dueDateSnap = d.gauge_due_date_snap || gauge.cal_due_date;
  if (!isGaugeUsable || dueDateSnap < d.test_date) {
    return {
      ok: false,
      error: `Calibration Gate Blocked: Gauge ${gauge.ident_no} is ${gauge.status} (Due: ${dueDateSnap}).`,
    };
  }

  const okQty = d.ok_qty ?? d.piece_ids.length;
  const leakageQty = d.leakage_qty ?? 0;

  const { data: cert, error: certErr } = await supabase
    .from("hydro_certificates")
    .insert({
      certificate_no: d.certificate_no,
      client_customer_id: d.client_customer_id,
      test_date: d.test_date,
      witness_date: d.witness_date || d.test_date,
      test_plan_ref: d.test_plan_ref,
      test_pressure_kgcm2: d.test_pressure_kgcm2,
      holding_minutes: d.holding_minutes,
      pressure_gauge_id: gauge.id,
      gauge_cal_date_snap: calDateSnap,
      gauge_due_date_snap: dueDateSnap,
      challan_no: d.challan_no || null,
      po_no: d.po_no || null,
      po_qty: d.po_qty ?? d.piece_ids.length,
      temperature: d.temperature,
      test_medium: d.test_medium,
      remarks: d.remarks,
      ok_qty: okQty,
      leakage_qty: leakageQty,
      overall_result: leakageQty > 0 ? "FAIL" : "PASS",
      inspected_by: actorId,
    })
    .select("id")
    .single();

  if (certErr || !cert) {
    return { ok: false, error: certErr?.message ?? "Failed to create Hydro Certificate." };
  }

  const { error: linkErr } = await supabase.from("hydro_certificate_pieces").insert(
    d.piece_ids.map((pid) => ({
      hydro_cert_id: cert.id,
      casting_piece_id: pid,
      piece_result: "OK",
    }))
  );
  if (linkErr) return { ok: false, error: linkErr.message };

  await supabase
    .from("casting_pieces")
    .update({ current_status: "HYDRO_OK" })
    .in("id", d.piece_ids);

  if (d.piece_heat_codes) {
    for (const pid of d.piece_ids) {
      const hc = d.piece_heat_codes[pid];
      if (hc) {
        await supabase.from("casting_pieces").update({ heat_no: hc }).eq("id", pid);
      }
    }
  }

  revalidateAllErpPaths();
  return { ok: true, data: { id: cert.id } };
}

export async function updateHydroCertificateAction(
  certId: string,
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }

  try {
    await requireAuthorizedStaff(["ADMIN", "SUPERVISOR", "QA_NDT_ENGINEER"]);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = hydroCertificateCreateSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted Hydro Certificate fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { data: gauge, error: gaugeErr } = await supabase
    .from("instruments")
    .select("id, ident_no, last_cal_date, cal_due_date, status")
    .eq("id", d.pressure_gauge_id)
    .single();

  if (gaugeErr || !gauge) {
    return { ok: false, error: "Selected pressure gauge not found." };
  }
  const isGaugeUsable = gauge.status === "ACTIVE" || gauge.status === "DUE_SOON";
  const calDateSnap = d.gauge_cal_date_snap || gauge.last_cal_date;
  const dueDateSnap = d.gauge_due_date_snap || gauge.cal_due_date;
  if (!isGaugeUsable || dueDateSnap < d.test_date) {
    return {
      ok: false,
      error: `Calibration Gate Blocked: Gauge ${gauge.ident_no} is ${gauge.status} (Due: ${dueDateSnap}).`,
    };
  }

  const okQty = d.ok_qty ?? d.piece_ids.length;
  const leakageQty = d.leakage_qty ?? 0;

  const { error: updErr } = await supabase
    .from("hydro_certificates")
    .update({
      certificate_no: d.certificate_no,
      client_customer_id: d.client_customer_id,
      test_date: d.test_date,
      witness_date: d.witness_date || d.test_date,
      test_plan_ref: d.test_plan_ref,
      test_pressure_kgcm2: d.test_pressure_kgcm2,
      holding_minutes: d.holding_minutes,
      pressure_gauge_id: gauge.id,
      gauge_cal_date_snap: calDateSnap,
      gauge_due_date_snap: dueDateSnap,
      challan_no: d.challan_no || null,
      po_no: d.po_no || null,
      po_qty: d.po_qty ?? d.piece_ids.length,
      temperature: d.temperature,
      test_medium: d.test_medium,
      remarks: d.remarks,
      ok_qty: okQty,
      leakage_qty: leakageQty,
      overall_result: leakageQty > 0 ? "FAIL" : "PASS",
    })
    .eq("id", certId);

  if (updErr) {
    return { ok: false, error: updErr.message };
  }

  await supabase.from("hydro_certificate_pieces").delete().eq("hydro_cert_id", certId);

  const { error: linkErr } = await supabase.from("hydro_certificate_pieces").insert(
    d.piece_ids.map((pid) => ({
      hydro_cert_id: certId,
      casting_piece_id: pid,
      piece_result: "OK",
    }))
  );
  if (linkErr) return { ok: false, error: linkErr.message };

  await supabase
    .from("casting_pieces")
    .update({ current_status: "HYDRO_OK" })
    .in("id", d.piece_ids);

  if (d.piece_heat_codes) {
    for (const pid of d.piece_ids) {
      const hc = d.piece_heat_codes[pid];
      if (hc) {
        await supabase.from("casting_pieces").update({ heat_no: hc }).eq("id", pid);
      }
    }
  }

  revalidateAllErpPaths();
  return { ok: true, data: { id: certId } };
}

export async function createDeliveryChallanAction(
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }

  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff(["ADMIN", "SUPERVISOR", "STORE_DISPATCH"]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = deliveryChallanCreateSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted Delivery Challan fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { data: challan, error: chErr } = await supabase
    .from("delivery_challans")
    .insert({
      challan_no: d.challan_no,
      challan_kind: d.challan_kind,
      challan_date: d.challan_date,
      consignee_id: d.consignee_id,
      po_no: d.po_no || null,
      po_date: d.po_date || null,
      jsons_po_no: d.jsons_po_no || null,
      product_code: d.product_code || null,
      draw_ref_no: d.draw_ref_no || null,
      vehicle_no: d.vehicle_no || null,
      ok_qty: d.ok_qty,
      crack_qty: d.crack_qty,
      raw_code_ref: d.raw_code_ref || null,
      remarks: d.remarks || null,
      created_by: actorId,
    })
    .select("id")
    .single();

  if (chErr || !challan) {
    return { ok: false, error: chErr?.message ?? "Failed to create Delivery Challan." };
  }

  const { error: linkErr } = await supabase.from("delivery_challan_pieces").insert(
    d.piece_ids.map((pid) => ({
      challan_id: challan.id,
      casting_piece_id: pid,
    }))
  );
  if (linkErr) return { ok: false, error: linkErr.message };

  const nextStatus =
    d.challan_kind === "NON_BILLABLE_RETURN"
      ? "RETURNED_NON_BILLABLE"
      : "DISPATCHED_BILLABLE";

  await supabase
    .from("casting_pieces")
    .update({ current_status: nextStatus })
    .in("id", d.piece_ids);

  revalidateAllErpPaths();
  return { ok: true, data: { id: challan.id } };
}

export async function createTaxInvoiceAction(
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }

  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff([
      "ADMIN",
      "SUPERVISOR",
      "STORE_DISPATCH",
      "ACCOUNTS",
    ]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = taxInvoiceCreateSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted Tax Invoice fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const taxable = Number((d.quantity * d.rate_inr).toFixed(2));
  const sgst = Number(((taxable * d.sgst_rate) / 100).toFixed(2));
  const cgst = Number(((taxable * d.cgst_rate) / 100).toFixed(2));
  const igst = Number(((taxable * d.igst_rate) / 100).toFixed(2));
  const grandTotal = Number((taxable + sgst + cgst + igst).toFixed(2));
  const words = inrAmountToWords(grandTotal);

  const { data: inv, error: invErr } = await supabase
    .from("tax_invoices")
    .insert({
      invoice_no: d.invoice_no,
      invoice_date: d.invoice_date,
      challan_id: d.challan_id,
      customer_id: d.customer_id,
      po_no: d.po_no || null,
      po_date: d.po_date || null,
      ksb_po_no: d.ksb_po_no || null,
      product_code: d.product_code || null,
      draw_ref_no: d.draw_ref_no || null,
      hsn_code: d.hsn_code || null,
      material_description: d.material_description,
      quantity: d.quantity,
      rate_inr: d.rate_inr,
      taxable_amount_inr: taxable,
      sgst_rate: d.sgst_rate,
      cgst_rate: d.cgst_rate,
      igst_rate: d.igst_rate,
      sgst_amount_inr: sgst,
      cgst_amount_inr: cgst,
      igst_amount_inr: igst,
      grand_total_inr: grandTotal,
      amount_in_words: words,
      created_by: actorId,
    })
    .select("id")
    .single();

  if (invErr || !inv) {
    return { ok: false, error: invErr?.message ?? "Failed to create Tax Invoice." };
  }

  revalidateAllErpPaths();
  return { ok: true, data: { id: inv.id } };
}

export async function createLptCertificateAction(
  payload: unknown
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured." };
  }

  let actorId: string | null = null;
  try {
    const viewer = await requireAuthorizedStaff(["ADMIN", "SUPERVISOR", "QA_NDT_ENGINEER"]);
    actorId = viewer.userId;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const parsed = lptCertificateCreateSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix highlighted LPT Certificate fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable." };

  const { data: cert, error: certErr } = await supabase
    .from("lpt_certificates")
    .insert({
      certificate_no: d.certificate_no,
      format_code: "JAI/DP/001",
      client_customer_id: d.client_customer_id,
      po_sequence_no: d.po_sequence_no || null,
      ksb_po_no: d.ksb_po_no || null,
      our_challan_no: d.our_challan_no || null,
      total_qty: d.total_qty,
      test_date: d.test_date,
      procedure_ref: d.procedure_ref,
      cleaner_make: d.cleaner_make,
      cleaner_batch: d.cleaner_batch,
      cleaner_mfg: d.cleaner_mfg,
      cleaner_expiry: d.cleaner_expiry,
      penetrant_make: d.penetrant_make,
      penetrant_batch: d.penetrant_batch,
      penetrant_mfg: d.penetrant_mfg,
      penetrant_expiry: d.penetrant_expiry,
      developer_make: d.developer_make,
      developer_batch: d.developer_batch,
      developer_mfg: d.developer_mfg,
      developer_expiry: d.developer_expiry,
      penetration_time: d.penetration_time,
      bleed_out_time: d.bleed_out_time,
      temperature: d.temperature,
      acceptance_standard: d.acceptance_standard,
      component_status: d.component_status,
      examination_area: d.examination_area,
      ndt_level2_cert_ref: d.ndt_level2_cert_ref,
      pieces_json: d.pieces_json,
      inspected_by: actorId,
    })
    .select("id")
    .single();

  if (certErr || !cert) {
    return { ok: false, error: certErr?.message ?? "Failed to create LPT Certificate." };
  }

  revalidateAllErpPaths();
  return { ok: true, data: { id: cert.id } };
}
