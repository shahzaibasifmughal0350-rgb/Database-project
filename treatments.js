/* ==========================================================================
   treatments.js - Treatments tab: price list of dental procedures.
   ========================================================================== */
import { api } from "./api.js";
import { DataTable } from "./datatable.js";
import { announceChange, buttonFooter, confirmDialog, detailList, esc, formModal, openModal, pill, renderKpis, toast } from "./components.js";

let table = null;
const CATEGORIES = ["Preventive Dentistry", "Restorative Dentistry", "Cosmetic Dentistry", "Orthodontics", "Oral Surgery", "Endodontics"];

async function loadKpis() {
  try {
    const s = await api("/api/treatments/stats");
    renderKpis(document.getElementById("treatments-kpis"), [
      { title: "Total Treatments", value: s.total, icon: "briefcase", foot: "<span>In the price list</span>" },
      { title: "Active Treatments", value: s.active, icon: "checkCircle", foot: `<span>${s.total - s.active} inactive</span>` },
      { title: "Most Popular Treatment", value: esc(s.most_popular.name), icon: "star", small: true, foot: `<span>${s.most_popular.count} bookings</span>` },
      { title: "Average Treatment Price", value: esc(s.average_price.label), icon: "tag", foot: "<span>Across all treatments</span>" },
    ]);
  } catch (error) { toast(error.message, "error"); }
}

export function openTreatmentForm(treatment = null) {
  return formModal({
    title: treatment ? "Edit Treatment" : "Add Treatment",
    subtitle: treatment ? treatment.id : "Add a procedure to the price list",
    submitText: treatment ? "Save changes" : "Add treatment",
    values: treatment || { status: "Active", duration: 30 },
    fields: [
      { name: "name", label: "Treatment name", required: true, full: true },
      { name: "category", label: "Category", type: "select", required: true, options: CATEGORIES },
      { name: "status", label: "Status", type: "select", options: ["Active", "Inactive"], noPlaceholder: true },
      { name: "price", label: "Price (EUR)", type: "number", required: true, min: 0, step: "0.01" },
      { name: "duration", label: "Duration (minutes)", type: "number", required: true, min: 5, max: 480, step: 5 },
      { name: "description", label: "Description", type: "textarea", required: true, full: true },
    ],
    onSubmit: async (values) => {
      await api(treatment ? `/api/treatments/${treatment.id}` : "/api/treatments", { method: treatment ? "PUT" : "POST", body: values });
      toast(treatment ? "Treatment updated successfully." : "Treatment added successfully.");
      announceChange("treatment");
    },
  });
}

async function viewTreatment(row) {
  let t = row;
  try { t = await api(`/api/treatments/${row.id}`); } catch (error) { toast(error.message, "error"); return; }
  const body = detailList([
    ["Treatment ID", esc(t.id)], ["Status", pill(t.status)],
    ["Category", esc(t.category)], ["Price", esc(t.price_label)],
    ["Duration", esc(t.duration_label)], ["Times booked", esc(t.times_booked)],
    ["Description", esc(t.description), true],
  ]);
  let modal;
  const footer = buttonFooter([
    { label: "Close", onClick: () => modal.close() },
    { label: "Edit treatment", className: "btn-primary", onClick: () => { modal.close(); openTreatmentForm(t); } },
  ]);
  modal = openModal({ title: t.name, subtitle: "Treatment details", body, footer });
}

async function deleteTreatment(row) {
  const ok = await confirmDialog({
    title: "Delete treatment?", danger: true, confirmText: "Delete treatment",
    message: `${row.name} will be removed from the price list. Past appointments and invoices keep its name.`,
  });
  if (!ok) return;
  try {
    await api(`/api/treatments/${row.id}`, { method: "DELETE" });
    toast(`Treatment ${row.name} deleted.`, "delete");
    announceChange("treatment");
  } catch (error) { toast(error.message, "error"); }
}

export const treatmentsModule = {
  init() {
    table = new DataTable({
      root: document.getElementById("treatments-table"),
      endpoint: "/api/treatments",
      title: "All Treatments",
      headerSearch: "#treatments-header-search",
      primaryAction: { label: "Add Treatment", onClick: () => openTreatmentForm() },
      emptyText: "Click Add Treatment to create the first one.",
      columns: [
        { label: "Treatment ID", render: (r) => esc(r.id) },
        { label: "Treatment Name", render: (r) => esc(r.name) },
        { label: "Category", render: (r) => esc(r.category) },
        { label: "Description", className: "cell-wrap", render: (r) => esc(r.description) },
        { label: "Price", render: (r) => esc(r.price_label) },
        { label: "Duration", render: (r) => esc(r.duration_label) },
        { label: "Status", render: (r) => pill(r.status) },
      ],
      filters: [
        { type: "select", name: "category", label: "Category", options: CATEGORIES },
        { type: "select", name: "status", label: "Status", options: ["Active", "Inactive"] },
      ],
      rowActions: (row) => [
        { label: "View Details", icon: "eye", onClick: () => viewTreatment(row) },
        { label: "Edit Treatment", icon: "pencil", onClick: () => openTreatmentForm(row) },
        { divider: true },
        { label: "Delete Treatment", icon: "trash", danger: true, onClick: () => deleteTreatment(row) },
      ],
    });
  },
  show() { loadKpis(); return table.load(); },
};
