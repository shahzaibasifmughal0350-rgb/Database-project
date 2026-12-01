/* ==========================================================================
   billing.js - Billing tab: invoices, payments, patient payment history.
   Amounts are always shown in their own currency - nothing is converted.
   ========================================================================== */
import { api, saveBlob } from "./api.js";
import { DataTable } from "./datatable.js";
import { announceChange, avatar, buttonFooter, confirmDialog, esc, formatAmounts, formModal, money, openModal, pill,
         renderKpis, todayISO, toast } from "./components.js";

let table = null;
let optionsCache = null;
let patientFilter = null;            // { id, name } when we arrived through "View Billing"

async function getOptions() {
  if (!optionsCache) optionsCache = await api("/api/billing/options");
  return optionsCache;
}

async function loadKpis() {
  try {
    const s = await api("/api/billing/stats");
    renderKpis(document.getElementById("billing-kpis"), [
      { title: "Total Revenue", value: formatAmounts(s.total_revenue.amounts), icon: "dollar", small: true, foot: "<span>Payments received</span>" },
      { title: "Paid Invoices", value: s.paid_invoices.count, icon: "checkCircle", foot: `<span>${esc(formatAmounts(s.paid_invoices.amounts))}</span>` },
      { title: "Pending Payments", value: formatAmounts(s.pending_payments.amounts), icon: "hourglass", small: true, foot: `<span>${s.pending_payments.count} invoices</span>` },
      { title: "Overdue Amount", value: formatAmounts(s.overdue_amount.amounts), icon: "alertCircle", small: true, foot: `<span>${s.overdue_amount.count} invoices</span>` },
    ]);
  } catch (error) { toast(error.message, "error"); }
}

/* ---- create / edit invoice ---- */
export async function openInvoiceForm(invoice = null) {
  let opts;
  try { opts = await getOptions(); } catch (error) { toast(error.message, "error"); return; }
  const priceOf = Object.fromEntries(opts.treatments.map((t) => [t.name, t.price]));
  const due = new Date(); due.setDate(due.getDate() + 30);
  const defaults = invoice || { invoice_date: todayISO(), due_date: due.toISOString().slice(0, 10), currency: "EUR" };
  const hasPayments = invoice && invoice.payments.length > 0;
  return formModal({
    title: invoice ? `Edit Invoice ${invoice.id}` : "Create Invoice",
    subtitle: invoice ? invoice.patient_name : "Bill a patient for a treatment",
    submitText: invoice ? "Save changes" : "Create invoice",
    values: defaults, size: "lg",
    fields: [
      { name: "patient_id", label: "Patient", type: "select", required: true, readonly: Boolean(invoice),
        options: opts.patients.map((p) => ({ value: p.id, label: `${p.name} (${p.id})` })) },
      { name: "treatment", label: "Treatment", type: "select", required: true,
        options: [...new Set([...opts.treatments.map((t) => t.name), ...(invoice ? [invoice.treatment] : [])])],
        onChange: (value, form) => { if (priceOf[value] !== undefined) form.set("total", priceOf[value]); } },
      { name: "invoice_date", label: "Invoice date", type: "date", required: true },
      { name: "due_date", label: "Due date", type: "date", required: true },
      { name: "total", label: "Total amount", type: "number", required: true, min: 0.01, step: "0.01" },
      { name: "currency", label: "Currency", type: "select", noPlaceholder: true, readonly: hasPayments,
        options: opts.currencies.map((c) => ({ value: c.code, label: `${c.code} (${c.symbol})` })),
        help: "Amounts are never converted between currencies." },
      { name: "notes", label: "Notes", type: "textarea", full: true },
    ],
    onSubmit: async (values) => {
      if (invoice) { values.patient_id = invoice.patient_id; if (hasPayments) values.currency = invoice.currency; }
      await api(invoice ? `/api/billing/${invoice.id}` : "/api/billing", { method: invoice ? "PUT" : "POST", body: values });
      toast(invoice ? "Invoice updated successfully." : "Invoice created successfully.");
      announceChange("invoice");
    },
  });
}

function openPaymentForm(invoice) {
  return formModal({
    title: "Record Payment", subtitle: `${invoice.id} - remaining ${money(invoice.remaining, invoice.symbol)}`,
    submitText: "Record payment", size: "sm",
    values: { amount: invoice.remaining, date: todayISO(), method: "Card" },
    fields: [
      { name: "amount", label: `Amount (${invoice.currency})`, type: "number", required: true, min: 0.01, max: invoice.remaining, step: "0.01", full: true },
      { name: "date", label: "Payment date", type: "date", required: true },
      { name: "method", label: "Method", type: "select", required: true, options: ["Cash", "Card", "Bank Transfer"], noPlaceholder: true },
    ],
    onSubmit: async (values) => {
      await api(`/api/billing/${invoice.id}/payments`, { method: "POST", body: values });
      toast("Payment recorded.");
      announceChange("invoice");
    },
  });
}

/* ---- invoice document ---- */
async function viewInvoice(row) {
  let inv;
  try { inv = await api(`/api/billing/${row.id}`); } catch (error) { toast(error.message, "error"); return; }
  const m = (n) => money(n, inv.symbol);
  const body = document.createElement("div");
  body.innerHTML = `
    <div class="invoice-doc">
      <div class="invoice-head">
        <div><h3>${esc(inv.clinic.name)}</h3><p>${esc(inv.clinic.address)}<br>${esc(inv.clinic.phone)} · ${esc(inv.clinic.email)}<br>VAT ${esc(inv.clinic.vat)}</p></div>
        <div style="text-align:right"><h3>Invoice ${esc(inv.id)}</h3>${pill(inv.status)}
          <p style="margin-top:6px">Issued ${esc(inv.invoice_date_display)}<br>Due ${esc(inv.due_date_display)}</p></div>
      </div>
      <div class="invoice-parties">
        <div><h4>Billed to</h4>${esc(inv.patient.name)}<br>${esc(inv.patient.phone)}<br>${esc(inv.patient.email || "")}</div>
        <div><h4>Patient ID</h4>${esc(inv.patient.id)}<h4 style="margin-top:8px">Currency</h4>${esc(inv.currency)}</div>
      </div>
      <table class="mini-table"><thead><tr><th>Treatment</th><th class="num">Amount</th></tr></thead>
        <tbody><tr><td>${esc(inv.treatment)}${inv.notes ? `<br><small>${esc(inv.notes)}</small>` : ""}</td><td class="num">${m(inv.total)}</td></tr></tbody></table>
      <h4 style="margin:0 0 6px;font-size:13px;font-weight:500">Payment history</h4>
      ${inv.payments.length ? `<table class="mini-table"><thead><tr><th>Date</th><th>Method</th><th class="num">Amount</th></tr></thead><tbody>
        ${inv.payments.map((p) => `<tr><td>${esc(p.date_display)}</td><td>${esc(p.method)}</td><td class="num">${m(p.amount)}</td></tr>`).join("")}</tbody></table>`
        : '<p class="empty-note">No payments recorded yet.</p>'}
      <div class="totals"><div><span>Total</span><span>${m(inv.total)}</span></div><div><span>Paid</span><span>${m(inv.paid)}</span></div>
        <div class="grand"><span>Remaining balance</span><span>${m(inv.remaining)}</span></div></div>
    </div>`;
  let modal;
  const footer = buttonFooter([
    { label: "Close", onClick: () => modal.close() },
    { label: "Print", onClick: () => { document.body.classList.add("printing-modal"); window.print(); document.body.classList.remove("printing-modal"); } },
    { label: "Download CSV", onClick: () => downloadInvoiceCsv(inv) },
    ...(inv.remaining > 0 ? [{ label: "Record payment", className: "btn-primary", onClick: () => { modal.close(); openPaymentForm(inv); } }] : []),
  ]);
  modal = openModal({ title: "Invoice details", body, footer, size: "xl" });
}

function downloadInvoiceCsv(inv) {
  const rows = [["Invoice", inv.id], ["Patient", inv.patient.name], ["Treatment", inv.treatment], ["Currency", inv.currency],
    ["Invoice date", inv.invoice_date_display], ["Due date", inv.due_date_display], ["Total", inv.total], ["Paid", inv.paid],
    ["Remaining", inv.remaining], ["Status", inv.status], [], ["Payment date", "Method", "Amount"],
    ...inv.payments.map((p) => [p.date_display, p.method, p.amount])];
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
  saveBlob(new Blob(["\ufeff" + csv], { type: "text/csv" }), `dentalpro_${inv.id}.csv`);
  toast(`Exported invoice to dentalpro_${inv.id}.csv`, "export");
}

/* ---- patient payment history ---- */
async function viewHistory(row) {
  let h;
  try { h = await api(`/api/billing/patients/${row.patient_id}/history`); } catch (error) { toast(error.message, "error"); return; }
  const line = (obj) => esc(formatAmounts(obj));
  const body = document.createElement("div");
  body.innerHTML = `
    <div class="stat-grid"><div class="stat-tile"><span>Billed</span><strong>${line(h.totals.billed)}</strong></div>
      <div class="stat-tile"><span>Paid</span><strong>${line(h.totals.paid)}</strong></div>
      <div class="stat-tile"><span>Outstanding</span><strong>${line(h.totals.outstanding)}</strong></div>
      <div class="stat-tile"><span>Invoices</span><strong>${h.invoices.length}</strong></div></div>
    <h3 style="font-size:14px;font-weight:500;margin:14px 0 6px">Payments</h3>
    ${h.payments.length ? `<table class="mini-table"><thead><tr><th>Date</th><th>Invoice</th><th>Method</th><th class="num">Amount</th></tr></thead><tbody>
      ${h.payments.map((p) => `<tr><td>${esc(p.date_display)}</td><td>${esc(p.invoice_id)}</td><td>${esc(p.method)}</td><td class="num">${money(p.amount, p.symbol)}</td></tr>`).join("")}</tbody></table>`
      : '<p class="empty-note">This patient has not made any payments yet.</p>'}`;
  let modal;
  modal = openModal({ title: `Payment history - ${h.patient.name}`, body, size: "lg",
    footer: buttonFooter([{ label: "Close", onClick: () => modal.close() }]) });
}

async function deleteInvoice(row) {
  const ok = await confirmDialog({ title: "Delete invoice?", danger: true, confirmText: "Delete invoice",
    message: `Invoice ${row.id} for ${row.patient_name} and its payment records will be permanently removed.` });
  if (!ok) return;
  try {
    await api(`/api/billing/${row.id}`, { method: "DELETE" });
    toast(`Invoice ${row.id} deleted.`, "delete");
    announceChange("invoice");
  } catch (error) { toast(error.message, "error"); }
}

/* ---- "patient: X" chip shown after View Billing ---- */
function renderChip() {
  const chip = document.getElementById("billing-patient-chip");
  chip.hidden = !patientFilter;
  if (!patientFilter) return;
  chip.innerHTML = `<span class="chip">Showing invoices for ${esc(patientFilter.name)}
    <button type="button" aria-label="Show all invoices">✕</button></span>`;
  chip.querySelector("button").addEventListener("click", () => { patientFilter = null; renderChip(); table.setFixedParams({}); });
}

export const billingModule = {
  async init() {
    const opts = await getOptions().catch(() => ({ statuses: [], patients: [] }));
    table = new DataTable({
      root: document.getElementById("billing-table"),
      endpoint: "/api/billing",
      title: "All Invoices",
      headerSearch: "#billing-header-search",
      primaryAction: { label: "Create Invoice", onClick: () => openInvoiceForm() },
      emptyText: "Click Create Invoice to bill your first patient.",
      columns: [
        { label: "Invoice ID", render: (r) => esc(r.id) },
        { label: "Patient Name", render: (r) => `<span class="name-cell">${avatar(r.patient_name, r.patient_id)}<span>${esc(r.patient_name)}</span></span>` },
        { label: "Invoice Date", render: (r) => esc(r.invoice_date_display) },
        { label: "Due Date", render: (r) => esc(r.due_date_display) },
        { label: "Treatment", render: (r) => esc(r.treatment) },
        { label: "Total Amount", render: (r) => money(r.total, r.symbol) },
        { label: "Paid Amount", render: (r) => money(r.paid, r.symbol) },
        { label: "Remaining Balance", render: (r) => money(r.remaining, r.symbol) },
        { label: "Payment Status", render: (r) => pill(r.status) },
      ],
      filters: [
        { type: "select", name: "status", label: "Payment Status", options: opts.statuses },
        { type: "select", name: "patient_id", label: "Patient", options: () => (optionsCache || opts).patients.map((p) => ({ value: p.id, label: p.name })) },
        { type: "date", name: "date_from", label: "Invoice date from" },
        { type: "date", name: "date_to", label: "Invoice date to" },
      ],
      rowActions: (row) => [
        { label: "View Invoice", icon: "fileText", onClick: () => viewInvoice(row) },
        { label: "Edit Invoice", icon: "pencil", onClick: () => api(`/api/billing/${row.id}`).then(openInvoiceForm).catch((e) => toast(e.message, "error")) },
        ...(row.remaining > 0 ? [{ label: "Record Payment", icon: "dollar", onClick: () => openPaymentForm(row) }] : []),
        { label: "Patient Payment History", icon: "clock", onClick: () => viewHistory(row) },
        { divider: true },
        { label: "Delete Invoice", icon: "trash", danger: true, onClick: () => deleteInvoice(row) },
      ],
    });
  },
  /** params can contain { patient_id, patient_name } when coming from "View Billing". */
  show(params = {}) {
    optionsCache = null;
    if (params.patient_id) {
      patientFilter = { id: params.patient_id, name: params.patient_name || params.patient_id };
      table.fixedParams = { patient_id: patientFilter.id };
      table.state.page = 1;
    }
    renderChip();
    loadKpis();
    return table.load();
  },
};
