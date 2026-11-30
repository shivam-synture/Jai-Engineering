"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createCustomerAction,
  deleteCustomerAction,
  toggleCustomerActiveAction,
  updateCustomerAction,
} from "@/lib/actions/customers";
import type {
  Customer,
  CustomerContact,
  PartyType,
  ProcurementFlowType,
} from "@/types/erp";
import {
  Building2,
  CheckCircle2,
  Edit3,
  Factory,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";

interface ContactDraft {
  contact_name: string;
  department: string;
  designation: string;
  phone: string;
  email: string;
  is_primary: boolean;
}

const EMPTY_FORM = {
  code: "",
  company_name: "",
  short_name: "",
  division_name: "",
  party_type: "DIRECT_CUSTOMER" as PartyType,
  flow_type: "DIRECT" as ProcurementFlowType,
  parent_company_id: "",
  default_oem_id: "",
  gstin: "",
  pan: "",
  vendor_code: "",
  address_line1: "",
  address_line2: "",
  city: "",
  state: "Maharashtra",
  pincode: "",
  primary_contact: "",
  contact_phone: "",
  contact_email: "",
  payment_terms: "30 Days",
  color_tag: "blue" as "blue" | "indigo" | "cyan" | "amber" | "orange" | "emerald" | "slate",
  notes: "",
  is_active: true,
};

const FLOW_BADGE: Record<ProcurementFlowType, string> = {
  DIRECT: "bg-blue-50 text-blue-800 border-blue-200",
  FOUNDRY_MEDIATED: "bg-amber-50 text-amber-800 border-amber-200",
};

const PARTY_LABEL: Record<PartyType, string> = {
  DIRECT_CUSTOMER: "Corporate OEM",
  CUSTOMER_PLANT: "OEM Plant",
  FOUNDRY_INTERMEDIARY: "Foundry Partner",
};

export function CustomersClient({
  initialCustomers,
  source,
  openNewDefault,
}: {
  initialCustomers: Customer[];
  source: "supabase" | "preview";
  openNewDefault?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [query, setQuery] = useState("");
  const [flowFilter, setFlowFilter] = useState<"ALL" | ProcurementFlowType>("ALL");
  const [showInactive, setShowInactive] = useState(false);

  const [modalOpen, setModalOpen] = useState(Boolean(openNewDefault));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [contacts, setContacts] = useState<ContactDraft[]>([]);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const customerMap = new Map(initialCustomers.map((c) => [c.id, c]));

  const filtered = initialCustomers.filter((c) => {
    if (!showInactive && !c.is_active) return false;
    if (flowFilter !== "ALL" && c.flow_type !== flowFilter) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return (
        c.company_name.toLowerCase().includes(q) ||
        c.short_name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        (c.gstin ?? "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setContacts([]);
    setFeedback(null);
    setModalOpen(true);
  }

  function openEdit(c: Customer) {
    setEditingId(c.id);
    setForm({
      code: c.code,
      company_name: c.company_name,
      short_name: c.short_name,
      division_name: c.division_name ?? "",
      party_type: c.party_type,
      flow_type: c.flow_type,
      parent_company_id: c.parent_company_id ?? "",
      default_oem_id: c.default_oem_id ?? "",
      gstin: c.gstin ?? "",
      pan: c.pan ?? "",
      vendor_code: c.vendor_code ?? "",
      address_line1: c.address_line1,
      address_line2: c.address_line2 ?? "",
      city: c.city,
      state: c.state,
      pincode: c.pincode ?? "",
      primary_contact: c.primary_contact ?? "",
      contact_phone: c.contact_phone ?? "",
      contact_email: c.contact_email ?? "",
      payment_terms: c.payment_terms ?? "30 Days",
      color_tag: (c.color_tag as typeof EMPTY_FORM.color_tag) || "blue",
      notes: c.notes ?? "",
      is_active: c.is_active,
    });
    setContacts(
      (c.contacts ?? []).map((ct: CustomerContact) => ({
        contact_name: ct.contact_name,
        department: ct.department,
        designation: ct.designation ?? "",
        phone: ct.phone ?? "",
        email: ct.email ?? "",
        is_primary: ct.is_primary,
      }))
    );
    setFeedback(null);
    setModalOpen(true);
  }

  function addContactRow() {
    setContacts((prev) => [
      ...prev,
      {
        contact_name: "",
        department: "PURCHASE",
        designation: "",
        phone: "",
        email: "",
        is_primary: prev.length === 0,
      },
    ]);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const payload = {
        ...form,
        contacts: contacts.filter((ct) => ct.contact_name.trim().length > 0),
      };
      const res = editingId
        ? await updateCustomerAction(editingId, payload)
        : await createCustomerAction(payload);

      if (!res.ok) {
        setFeedback({ type: "err", msg: res.error || "Could not save customer." });
        return;
      }
      setModalOpen(false);
      setFeedback({
        type: "ok",
        msg: editingId ? "Customer updated successfully." : "Customer added successfully.",
      });
      router.refresh();
    });
  }

  function handleToggleActive(c: Customer) {
    startTransition(async () => {
      const res = await toggleCustomerActiveAction(c.id, !c.is_active);
      if (!res.ok) {
        setFeedback({ type: "err", msg: res.error || "Failed to update status" });
        return;
      }
      router.refresh();
    });
  }

  function handleDelete(c: Customer) {
    if (!confirm(`Permanently delete "${c.company_name}"? Use Deactivate if PO history exists.`)) {
      return;
    }
    startTransition(async () => {
      const res = await deleteCustomerAction(c.id);
      if (!res.ok) {
        setFeedback({ type: "err", msg: res.error || "Cannot delete customer" });
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Customer Companies &amp; Foundry Partners
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Direct OEM divisions (KSB Shirwal / Chinchwad) and 3-party Foundry intermediaries (JSONS / Maind Flow).
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Add Customer Company
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-md border px-4 py-2.5 text-sm flex items-center justify-between ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          <span>{feedback.msg}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="rounded-lg bg-white border border-slate-200 p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search company, code, city, or GSTIN…"
            className="w-full rounded-md border border-slate-300 pl-9 pr-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["ALL", "DIRECT", "FOUNDRY_MEDIATED"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFlowFilter(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium border transition-colors ${
                flowFilter === tab
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
              }`}
            >
              {tab === "ALL"
                ? "All Flows"
                : tab === "DIRECT"
                ? "Direct OEM Flow"
                : "Foundry 3-Party Flow"}
            </button>
          ))}
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 ml-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="rounded border-slate-300"
            />
            Show Inactive
          </label>
        </div>
      </div>

      {/* Customer Cards / Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filtered.map((c) => {
          const parent = c.parent_company_id ? customerMap.get(c.parent_company_id) : null;
          const oem = c.default_oem_id ? customerMap.get(c.default_oem_id) : null;
          return (
            <div
              key={c.id}
              className={`rounded-lg bg-white border p-4 flex flex-col justify-between transition-colors ${
                c.is_active ? "border-slate-200" : "border-slate-200 opacity-65 bg-slate-50"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        {c.code}
                      </span>
                      <span
                        className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold border ${
                          FLOW_BADGE[c.flow_type]
                        }`}
                      >
                        {c.flow_type === "DIRECT" ? "Direct Flow" : "Foundry 3-Party"}
                      </span>
                      <span className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium bg-slate-100 text-slate-700">
                        {PARTY_LABEL[c.party_type]}
                      </span>
                    </div>
                    <h2 className="mt-2 text-base font-bold text-slate-900">
                      {c.company_name}
                    </h2>
                    {c.division_name && (
                      <div className="text-xs font-medium text-slate-600">{c.division_name}</div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      title="Edit customer"
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(c)}
                      title="Delete customer"
                      className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-start gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 mt-0.5 shrink-0" />
                    <span>
                      {c.address_line1}
                      {c.address_line2 ? `, ${c.address_line2}` : ""}, {c.city}, {c.state}
                      {c.pincode ? ` - ${c.pincode}` : ""}
                    </span>
                  </div>
                  {(parent || oem) && (
                    <div className="flex items-center gap-1.5">
                      <Factory className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span>
                        {parent ? `Parent Group: ${parent.short_name}` : ""}
                        {oem ? `Dispatches for End OEM: ${oem.short_name}` : ""}
                      </span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
                    {c.gstin && (
                      <span>
                        GSTIN: <strong className="font-mono text-slate-800">{c.gstin}</strong>
                      </span>
                    )}
                    {c.primary_contact && (
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3 w-3 text-slate-400" />
                        {c.primary_contact}
                      </span>
                    )}
                    {c.contact_phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3 text-slate-400" />
                        {c.contact_phone}
                      </span>
                    )}
                    {c.contact_email && (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3 w-3 text-slate-400" />
                        {c.contact_email}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  {c.notes ? c.notes.slice(0, 80) + (c.notes.length > 80 ? "…" : "") : "No remarks"}
                </span>
                <button
                  type="button"
                  disabled={isPending || source === "preview"}
                  onClick={() => handleToggleActive(c)}
                  className={`font-medium px-2 py-0.5 rounded border ${
                    c.is_active
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      : "border-slate-300 bg-white text-slate-600"
                  } disabled:opacity-50`}
                >
                  {c.is_active ? "Active" : "Inactive"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="rounded-lg bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
          No customer records match your filter.
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-3xl max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-blue-600" />
                <h2 className="text-lg font-bold text-slate-900">
                  {editingId ? "Edit Customer Company" : "Add Customer Company / Foundry"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="overflow-y-auto p-5 space-y-5 flex-1">
              {source === "preview" && (
                <div className="rounded-md bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                  Preview mode active: Configure <code className="font-mono">.env.local</code> with Supabase keys to persist changes.
                </div>
              )}

              {feedback?.type === "err" && (
                <div className="rounded-md bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
                  {feedback.msg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Customer Code *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="e.g. KSB_SHIRWAL"
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Short Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.short_name}
                    onChange={(e) => setForm({ ...form, short_name: e.target.value })}
                    placeholder="e.g. KSB Shirwal"
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Workflow Type *
                  </label>
                  <select
                    value={form.flow_type}
                    onChange={(e) =>
                      setForm({ ...form, flow_type: e.target.value as ProcurementFlowType })
                    }
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                  >
                    <option value="DIRECT">Direct OEM Flow</option>
                    <option value="FOUNDRY_MEDIATED">Foundry 3-Party Flow</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Registered Legal Company Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.company_name}
                    onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                    placeholder="M/s K.S.B. Limited - Energy Projects Division"
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Division / Unit Name
                  </label>
                  <input
                    type="text"
                    value={form.division_name}
                    onChange={(e) => setForm({ ...form, division_name: e.target.value })}
                    placeholder="Energy Projects Division (EPD)"
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Party Role *
                  </label>
                  <select
                    value={form.party_type}
                    onChange={(e) => setForm({ ...form, party_type: e.target.value as PartyType })}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                  >
                    <option value="DIRECT_CUSTOMER">Corporate OEM</option>
                    <option value="CUSTOMER_PLANT">OEM Plant Division</option>
                    <option value="FOUNDRY_INTERMEDIARY">Foundry Partner</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Parent Company (Optional)
                  </label>
                  <select
                    value={form.parent_company_id}
                    onChange={(e) => setForm({ ...form, parent_company_id: e.target.value })}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                  >
                    <option value="">None</option>
                    {initialCustomers
                      .filter((x) => x.id !== editingId)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.short_name} ({x.code})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    End OEM (For Foundry Flow)
                  </label>
                  <select
                    value={form.default_oem_id}
                    onChange={(e) => setForm({ ...form, default_oem_id: e.target.value })}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                  >
                    <option value="">None</option>
                    {initialCustomers
                      .filter((x) => x.flow_type === "DIRECT" && x.id !== editingId)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.short_name} ({x.code})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">GSTIN</label>
                  <input
                    type="text"
                    value={form.gstin}
                    onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                    placeholder="27AAAAA0000A1Z5"
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">PAN</label>
                  <input
                    type="text"
                    value={form.pan}
                    onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jai&apos;s Vendor Code
                  </label>
                  <input
                    type="text"
                    value={form.vendor_code}
                    onChange={(e) => setForm({ ...form, vendor_code: e.target.value })}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Address Line 1 *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.address_line1}
                    onChange={(e) => setForm({ ...form, address_line1: e.target.value })}
                    placeholder="G12/1, G13, G2/B, Kupwad Block, MIDC"
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Address Line 2
                  </label>
                  <input
                    type="text"
                    value={form.address_line2}
                    onChange={(e) => setForm({ ...form, address_line2: e.target.value })}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">City *</label>
                  <input
                    required
                    type="text"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">State *</label>
                  <input
                    required
                    type="text"
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">PIN Code</label>
                  <input
                    type="text"
                    value={form.pincode}
                    onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                </div>
              </div>

              {/* Contacts Section */}
              <div className="border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Department Contacts (Purchase, QA, Stores, Accounts)
                  </div>
                  <button
                    type="button"
                    onClick={addContactRow}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Contact
                  </button>
                </div>
                {contacts.length === 0 ? (
                  <p className="text-xs text-slate-500">No extra department contacts added.</p>
                ) : (
                  <div className="space-y-2">
                    {contacts.map((ct, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-center bg-slate-50 p-2 rounded border border-slate-200"
                      >
                        <input
                          type="text"
                          placeholder="Name"
                          value={ct.contact_name}
                          onChange={(e) => {
                            const next = [...contacts];
                            next[idx].contact_name = e.target.value;
                            setContacts(next);
                          }}
                          className="rounded border border-slate-300 px-2 py-1 text-xs bg-white"
                        />
                        <select
                          value={ct.department}
                          onChange={(e) => {
                            const next = [...contacts];
                            next[idx].department = e.target.value;
                            setContacts(next);
                          }}
                          className="rounded border border-slate-300 px-2 py-1 text-xs bg-white"
                        >
                          <option value="PURCHASE">Purchase</option>
                          <option value="QA">QA / NDT</option>
                          <option value="STORES">Stores / Dispatch</option>
                          <option value="ACCOUNTS">Accounts</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Phone"
                          value={ct.phone}
                          onChange={(e) => {
                            const next = [...contacts];
                            next[idx].phone = e.target.value;
                            setContacts(next);
                          }}
                          className="rounded border border-slate-300 px-2 py-1 text-xs bg-white"
                        />
                        <input
                          type="email"
                          placeholder="Email"
                          value={ct.email}
                          onChange={(e) => {
                            const next = [...contacts];
                            next[idx].email = e.target.value;
                            setContacts(next);
                          }}
                          className="rounded border border-slate-300 px-2 py-1 text-xs bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setContacts(contacts.filter((_, i) => i !== idx))}
                          className="text-xs text-rose-600 hover:underline text-left sm:text-center"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending || source === "preview"}
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {isPending ? "Saving…" : editingId ? "Save Changes" : "Create Customer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
