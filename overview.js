/* ==========================================================================
   overview.js - Overview tab: clinic-wide KPIs, summaries, activity feed, quick actions.
   ========================================================================== */
import { api } from "./api.js";
import { esc, formatAmounts, icons, renderKpis, toast } from "./components.js";
import { openPatientForm } from "./patients.js";
import { openAppointmentForm } from "./appointments.js";
import { openTreatmentForm } from "./treatments.js";
import { openInvoiceForm } from "./billing.js";

export const QUICK_ACTIONS = [
  { label: "Add New Patient", short: "Add Patient", icon: "users", run: () => openPatientForm() },
  { label: "Schedule Appointment", short: "Book Appointment", icon: "calendarPlus", run: () => openAppointmentForm() },
  { label: "Add Treatment", short: "Add Treatment", icon: "briefcase", run: () => openTreatmentForm() },
  { label: "Create Invoice", short: "Create Invoice", icon: "card", run: () => openInvoiceForm() },
];

const ACTIVITY_ICONS = { patient: "users", appointment: "calendar", payment: "dollar", treatment: "briefcase" };

function timeAgo(iso) {
  const minutes = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} h ago`;
  return `${Math.round(minutes / 1440)} d ago`;
}

const row = (label, value) => `<div class="stat-row"><span>${esc(label)}</span><strong>${value}</strong></div>`;

export const overviewModule = {
  init() {
    const grid = document.getElementById("overview-quick");
    grid.innerHTML = QUICK_ACTIONS.map((a, i) => `<button type="button" class="quick-tile" data-i="${i}">
      <span class="kpi-icon">${icons[a.icon]}</span>${esc(a.short)}</button>`).join("");
    grid.addEventListener("click", (e) => {
      const tile = e.target.closest("[data-i]");
      if (tile) QUICK_ACTIONS[tile.dataset.i].run();
    });
  },
  async show() {
    try {
      const [s, activities] = await Promise.all([api("/api/overview/stats"), api("/api/overview/activities")]);
      renderKpis(document.getElementById("overview-kpis"), [
        { title: "Total Patients", value: s.total_patients.toLocaleString("en-US"), icon: "users", foot: "<span>Registered clinic-wide</span>" },
        { title: "Today's Appointments", value: s.todays_appointments, icon: "calendar", foot: "<span>Scheduled for today</span>" },
        { title: "Total Revenue", value: esc(formatAmounts(s.total_revenue)), icon: "dollar", small: true, foot: "<span>Payments received</span>" },
        { title: "Pending Payments", value: esc(formatAmounts(s.pending_payments.amounts)), icon: "hourglass", small: true,
          foot: `<span>${s.pending_payments.count} unpaid invoices</span>` },
      ]);
      const a = s.appointment_summary;
      document.getElementById("overview-appointments").innerHTML =
        row("Today's appointments", a.today) + row("Upcoming appointments", a.upcoming) +
        row("Completed appointments", a.completed) + row("Cancelled appointments", a.cancelled);
      const r = s.revenue_summary;
      document.getElementById("overview-revenue").innerHTML =
        row("Total revenue", esc(formatAmounts(r.total))) + row("Monthly revenue", esc(formatAmounts(r.monthly))) +
        row("Outstanding balances", esc(formatAmounts(r.outstanding)));
      document.getElementById("overview-activities").innerHTML = activities.map((item) => `
        <li><span class="activity-icon activity-icon--${esc(item.kind)}">${icons[ACTIVITY_ICONS[item.kind]] || icons.clock}</span>
        <div><p>${esc(item.message)}</p><small>${timeAgo(item.timestamp)}</small></div></li>`).join("")
        || '<li class="empty-note">No recent activity.</li>';
    } catch (error) { toast(error.message, "error"); }
  },
};
