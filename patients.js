/* ==========================================================================
   patients.js - the Patients tab (the screenshot reference).
   ========================================================================== */
import { api } from "./api.js";
import { DataTable } from "./datatable.js";
import { announceChange, avatar, confirmDialog, detailList, esc, formModal, getSettings, goToTab, openModal,
         buttonFooter, pill, renderKpis, toast, trendPill } from "./components.js";
import { openAppointmentForm } from "./appointments.js";

let table = null;

/* ---- KPI cards (values come from /api/patients/stats, nothing is hard-coded in HTML) ---- */
async function loadKpis() {
  try {
    const s = await api("/api/patients/stats");
    renderKpis(document.getElementById("patients-kpis"), [
      { title: "Total Patients", value: s.total_patients.value.toLocaleString("en-US"), icon: "users",
        foot: `${trendPill(s.total_patients.change)} <span>${esc(s.total_patients.label)}</span>` },
      { title: "Active Patients", value: s.active_patients.value.toLocaleString("en-US"), icon: "shieldCheck",
        foot: `${trendPill(s.active_patients.change)} <span>${esc(s.active_patients.label)}</span>` },
      { title: "New This Month", value: s.new_this_month.value.toLocaleString("en-US"), icon: "calendar",
        foot: `${trendPill(s.new_this_month.change)} <span>${esc(s.new_this_month.label)}</span>` },
      { title: "Pending Balances", value: esc(s.pending_balances.value), icon: "hourglass",
        foot: `<span>${esc(s.pending_balances.label)}</span>` },
    ]);
  } catch (error) { toast(error.message, "error"); }
}

/* ---- dialogs ---- */
export function openPatientForm(patient = null) {
  return formModal({
    title: patient ? "Edit Patient" : "Add New Patient",
    subtitle: patient ? `Update the record for ${patient.name}` : "Enter the patient's details",
    submitText: patient ? "Save changes" : "Add patient",
    values: patient || { status: "Active" },
    fields: [
      { name: "name", label: "Full name", required: true, full: true },
      { name: "phone", label: "Phone", required: true, placeholder: "+39 333 1234567" },
      { name: "email", label: "Email", type: "email" },
      { name: "age", label: "Age", type: "number", required: true, min: 0, max: 120 },
      { name: "status", label: "Status", type: "select", options: ["Active", "Inactive"], noPlaceholder: true },
      { name: "next_appointment", label: "Next appointment", type: "date", full: true },
    ],
    onSubmit: async (values) => {
      if (patient) {
        await api(`/api/patients/${patient.id}`, { method: "PUT", body: values });
        toast("Patient updated successfully.");
      } else {
        await api("/api/patients", { method: "POST", body: values });
        if (table) table.goToLast();          // show the new patient (added at the end of the list)
        toast("Patient added successfully.");
      }
      announceChange("patient");
    },
  });
}

function viewPatient(row) {
  const body = detailList([
    ["Patient ID", esc(row.id)], ["Status", pill(row.status)],
    ["Phone", esc(row.phone)], ["Email", esc(row.email || "-")],
    ["Age", esc(row.age)], ["Next appointment", esc(row.next_appointment_display)],
    ["Balance due", esc(row.due_label)], ["Registered on", esc(row.registered_on.split("-").reverse().join("/"))],
  ]);
  let modal;
  const footer = buttonFooter([
    { label: "Close", onClick: () => modal.close() },
    { label: "Edit patient", onClick: () => { modal.close(); openPatientForm(row); } },
    { label: "Schedule appointment", className: "btn-primary", onClick: () => { modal.close(); openAppointmentForm({ patient_id: row.id }); } },
  ]);
  modal = openModal({ title: row.name, subtitle: "Patient record", body, footer });
}

async function deletePatient(row) {
  const ok = await confirmDialog({
    title: "Delete patient?", danger: true, confirmText: "Delete patient",
    message: `${row.name} (${row.id}) will be removed from your patient list. Existing invoices and appointments are kept for your records.`,
  });
  if (!ok) return;
  try {
    await api(`/api/patients/${row.id}`, { method: "DELETE" });
    toast(`Patient ${row.name} deleted.`, "delete");
    announceChange("patient");
  } catch (error) { toast(error.message, "error"); }
}

/* ---- the module object used by navigation.js ---- */
export const patientsModule = {
  init() {
    // The reference screenshot shows page 2 (7 rows per page) on first load.
    table = new DataTable({
      root: document.getElementById("patients-table"),
      endpoint: "/api/patients",
      title: "All Patients",
      headerSearch: "#patients-header-search",
      initialPage: getSettings().pageSize === 7 ? 2 : 1,
      actionWidth: "4.1%",
      emptyText: "Use Quick Action to add your first patient.",
      columns: [
        { label: "ID No.", width: "10.6%", render: (r) => esc(r.id) },
        { label: "Patient Name", width: "17.3%", render: (r) => `<span class="name-cell">${avatar(r.name, r.id)}<span>${esc(r.name)}</span></span>` },
        { label: "Status", width: "12.5%", render: (r) => pill(r.status) },
        { label: "Due", width: "12.8%", render: (r) => esc(r.due_label) },
        { label: "Phone", width: "16.1%", render: (r) => esc(r.phone) },
        { label: "Age", width: "12.9%", render: (r) => esc(r.age) },
        { label: "Next Appointment", width: "13.7%", render: (r) => esc(r.next_appointment_display) },
      ],
      filters: [
        { type: "select", name: "status", label: "Status", options: ["Active", "Inactive"] },
        { type: "select", name: "balance", label: "Due Balance", options: [{ value: "has", label: "Has Balance" }, { value: "none", label: "No Balance" }] },
        { type: "range", names: ["age_min", "age_max"], label: "Age Range" },
      ],
      rowActions: (row) => [
        { label: "View Patient", icon: "eye", onClick: () => viewPatient(row) },
        { label: "Edit Patient", icon: "pencil", onClick: () => openPatientForm(row) },
        { label: "Schedule Appointment", icon: "calendarPlus", onClick: () => openAppointmentForm({ patient_id: row.id }) },
        { label: "View Billing", icon: "card", onClick: () => goToTab("billing", { patient_id: row.id, patient_name: row.name }) },
        { divider: true },
        { label: "Delete Patient", icon: "trash", danger: true, onClick: () => deletePatient(row) },
      ],
    });
  },
  show() { loadKpis(); return table.load(); },
};
