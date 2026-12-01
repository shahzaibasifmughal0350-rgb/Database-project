/* ==========================================================================
   appointments.js - Appointments tab: list table, day / week schedule, forms.
   ========================================================================== */
import { api } from "./api.js";
import { DataTable } from "./datatable.js";
import { announceChange, avatar, buttonFooter, confirmDialog, detailList, esc, formModal, goToTab, hydrateIcons,
         icons, openModal, pill, renderKpis, todayISO, toast } from "./components.js";

let table = null;
let optionsCache = null;
const view = { mode: "list", date: todayISO() };

async function getOptions() {
  if (!optionsCache) optionsCache = await api("/api/appointments/options");
  return optionsCache;
}

/* ---- KPIs ---- */
async function loadKpis() {
  try {
    const s = await api("/api/appointments/stats");
    renderKpis(document.getElementById("appointments-kpis"), [
      { title: "Total Appointments", value: s.total, icon: "clipboard", foot: `<span>${s.upcoming} upcoming</span>` },
      { title: "Today's Appointments", value: s.today, icon: "calendar", foot: "<span>Scheduled for today</span>" },
      { title: "Completed Appointments", value: s.completed, icon: "checkCircle", foot: "<span>Finished visits</span>" },
      { title: "Cancelled Appointments", value: s.cancelled, icon: "xCircle", foot: "<span>Cancelled by patient or clinic</span>" },
    ]);
  } catch (error) { toast(error.message, "error"); }
}

/* ---- add / edit form ---- */
export async function openAppointmentForm(appointment = null) {
  let opts;
  try { opts = await getOptions(); } catch (error) { toast(error.message, "error"); return; }
  const durationOf = Object.fromEntries(opts.treatments.map((t) => [t.name, t.duration]));
  const editing = appointment && appointment.id;
  const defaults = { date: todayISO(), time: "09:00", duration: 30, status: "Scheduled", ...(appointment || {}) };
  // keep a treatment of an old appointment selectable even if it is now inactive
  const treatmentNames = opts.treatments.map((t) => t.name);
  if (defaults.treatment && !treatmentNames.includes(defaults.treatment)) treatmentNames.push(defaults.treatment);
  return formModal({
    title: editing ? "Edit Appointment" : "Schedule Appointment",
    subtitle: editing ? `Appointment ${appointment.id}` : "Book a visit for a patient",
    submitText: editing ? "Save changes" : "Schedule appointment",
    values: defaults,
    size: "lg",
    fields: [
      { name: "patient_id", label: "Patient", type: "select", required: true, options: opts.patients.map((p) => ({ value: p.id, label: `${p.name} (${p.id})` })) },
      { name: "dentist", label: "Dentist", type: "select", required: true, options: opts.dentists },
      { name: "date", label: "Appointment date", type: "date", required: true },
      { name: "time", label: "Start time", type: "time", required: true, step: 300 },
      { name: "treatment", label: "Treatment", type: "select", required: true, options: treatmentNames,
        onChange: (value, form) => { if (durationOf[value]) form.set("duration", durationOf[value]); } },
      { name: "duration", label: "Duration (minutes)", type: "number", required: true, min: 10, max: 240, step: 5 },
      { name: "status", label: "Status", type: "select", options: opts.statuses, noPlaceholder: true },
      { name: "notes", label: "Notes", type: "textarea", full: true },
    ],
    onSubmit: async (values) => {
      await api(editing ? `/api/appointments/${appointment.id}` : "/api/appointments", { method: editing ? "PUT" : "POST", body: values });
      toast(editing ? "Appointment updated successfully." : "Appointment scheduled successfully.");
      announceChange("appointment");
    },
  });
}

function openReschedule(row) {
  return formModal({
    title: "Reschedule Appointment", subtitle: `${row.patient_name} - ${row.treatment}`, submitText: "Reschedule",
    values: { date: row.date, time: row.time }, size: "sm",
    fields: [
      { name: "date", label: "New date", type: "date", required: true, full: true },
      { name: "time", label: "New start time", type: "time", required: true, full: true, step: 300 },
    ],
    onSubmit: async (values) => {
      await api(`/api/appointments/${row.id}/reschedule`, { method: "PUT", body: values });
      toast("Appointment rescheduled.");
      announceChange("appointment");
    },
  });
}

async function cancelAppointment(row) {
  const ok = await confirmDialog({
    title: "Cancel appointment?", danger: true, confirmText: "Cancel appointment",
    message: `The appointment for ${row.patient_name} on ${row.date_display} at ${row.time} will be marked as cancelled.`,
  });
  if (!ok) return;
  try {
    await api(`/api/appointments/${row.id}/cancel`, { method: "POST" });
    toast("Appointment cancelled.", "delete");
    announceChange("appointment");
  } catch (error) { toast(error.message, "error"); }
}

function viewAppointment(row) {
  const body = detailList([
    ["Appointment ID", esc(row.id)], ["Status", pill(row.status)],
    ["Patient", esc(row.patient_name)], ["Dentist", esc(row.dentist)],
    ["Date", esc(row.date_display)], ["Time", `${esc(row.time)} - ${esc(row.end_time)}`],
    ["Treatment", esc(row.treatment)], ["Duration", esc(row.duration_label)],
    ["Notes", esc(row.notes || "No notes"), true],
  ]);
  let modal;
  const canChange = !["Completed", "Cancelled"].includes(row.status);
  const footer = buttonFooter([
    { label: "Close", onClick: () => modal.close() },
    { label: "Edit", onClick: () => { modal.close(); openAppointmentForm(row); } },
    { label: "Reschedule", onClick: () => { modal.close(); openReschedule(row); } },
    ...(canChange ? [{ label: "Cancel appointment", className: "btn-danger", onClick: () => { modal.close(); cancelAppointment(row); } }] : []),
  ]);
  modal = openModal({ title: "Appointment details", subtitle: row.patient_name, body, footer, size: "lg" });
}

/* ---- day / week schedule ---- */
function shiftDate(days) {
  const d = new Date(`${view.date}T12:00:00`);
  d.setDate(d.getDate() + days);
  view.date = d.toISOString().slice(0, 10);
}

async function loadSchedule() {
  const box = document.getElementById("appointments-schedule");
  box.innerHTML = '<div class="state-box"><span class="spinner"></span></div>';
  try {
    const data = await api("/api/appointments/schedule", { params: { view: view.mode, date: view.date } });
    document.getElementById("appointments-date").value = view.date;
    const fmt = (iso) => iso.split("-").reverse().join("/");
    document.getElementById("appointments-range-label").textContent =
      view.mode === "week" ? `${fmt(data.start)} - ${fmt(data.end)}` : fmt(data.start);
    box.innerHTML = `<div class="schedule-grid ${view.mode === "week" ? "schedule-grid--week" : ""}">${data.days.map((day) => `
      <section class="schedule-day ${day.date === todayISO() ? "is-today" : ""}" aria-label="${esc(day.weekday)} ${esc(day.label)}">
        <h3>${esc(day.weekday)} <span>${esc(day.label)}</span></h3>
        ${day.appointments.length ? day.appointments.map((a) => `
          <button type="button" class="appt-card appt-card--${a.status.toLowerCase().replace(" ", "-")}" data-id="${esc(a.id)}">
            <strong>${esc(a.time)} - ${esc(a.end_time)} · ${esc(a.patient_name)}</strong>
            <span>${esc(a.treatment)} · ${esc(a.dentist)}</span><span>${esc(a.status)}</span>
          </button>`).join("") : '<p class="schedule-empty">No appointments</p>'}
      </section>`).join("")}</div>`;
    box._items = Object.fromEntries(data.days.flatMap((d) => d.appointments).map((a) => [a.id, a]));
  } catch (error) {
    box.innerHTML = `<div class="state-box"><strong>We couldn't load the schedule</strong><span>${esc(error.message)}</span></div>`;
  }
}

function setView(mode) {
  view.mode = mode;
  document.querySelectorAll("#appointments-views button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === mode)));
  const isList = mode === "list";
  document.getElementById("appointments-table").hidden = !isList;
  document.getElementById("appointments-schedule").hidden = isList;
  document.getElementById("appointments-datenav").hidden = isList;
  if (isList) table.load(); else loadSchedule();
}

/* ---- module ---- */
export const appointmentsModule = {
  async init() {
    const opts = await getOptions().catch(() => ({ dentists: [], statuses: [] }));
    table = new DataTable({
      root: document.getElementById("appointments-table"),
      endpoint: "/api/appointments",
      title: "All Appointments",
      headerSearch: "#appointments-header-search",
      primaryAction: { label: "Add Appointment", onClick: () => openAppointmentForm() },
      emptyText: "Click Add Appointment to book the first visit.",
      columns: [
        { label: "Appointment ID", render: (r) => esc(r.id) },
        { label: "Patient Name", render: (r) => `<span class="name-cell">${avatar(r.patient_name, r.patient_id)}<span>${esc(r.patient_name)}</span></span>` },
        { label: "Dentist", render: (r) => esc(r.dentist) },
        { label: "Date", render: (r) => esc(r.date_display) },
        { label: "Time", render: (r) => esc(r.time) },
        { label: "Treatment", render: (r) => esc(r.treatment) },
        { label: "Duration", render: (r) => esc(r.duration_label) },
        { label: "Status", render: (r) => pill(r.status) },
      ],
      filters: [
        { type: "date", name: "date", label: "Date" },
        { type: "select", name: "dentist", label: "Dentist", options: opts.dentists },
        { type: "select", name: "status", label: "Status", options: opts.statuses },
      ],
      rowActions: (row) => [
        { label: "View Details", icon: "eye", onClick: () => viewAppointment(row) },
        { label: "Edit Appointment", icon: "pencil", onClick: () => openAppointmentForm(row) },
        { label: "Reschedule", icon: "clock", onClick: () => openReschedule(row) },
        { label: "View Patient Billing", icon: "card", onClick: () => goToTab("billing", { patient_id: row.patient_id, patient_name: row.patient_name }) },
        { divider: true },
        { label: "Cancel Appointment", icon: "xCircle", danger: true, onClick: () => cancelAppointment(row) },
      ],
    });

    // schedule view controls
    document.getElementById("appointments-views").addEventListener("click", (e) => {
      const button = e.target.closest("button[data-view]");
      if (button) setView(button.dataset.view);
    });
    document.getElementById("appointments-datenav").addEventListener("click", (e) => {
      const nav = e.target.closest("[data-nav]")?.dataset.nav;
      if (!nav) return;
      if (nav === "today") view.date = todayISO(); else shiftDate((nav === "next" ? 1 : -1) * (view.mode === "week" ? 7 : 1));
      loadSchedule();
    });
    document.getElementById("appointments-date").addEventListener("change", (e) => { if (e.target.value) { view.date = e.target.value; loadSchedule(); } });
    document.getElementById("appointments-schedule").addEventListener("click", (e) => {
      const card = e.target.closest(".appt-card");
      if (card) viewAppointment(e.currentTarget._items[card.dataset.id]);
    });
  },
  show() {
    optionsCache = null;                       // refresh patient / treatment lists every time
    loadKpis();
    return view.mode === "list" ? table.load() : loadSchedule();
  },
};
void icons; void hydrateIcons;
