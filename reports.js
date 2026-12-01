/* ==========================================================================
   reports.js - Reports tab: date range, charts (CSS / SVG), CSV export, print.
   ========================================================================== */
import { api, downloadFile } from "./api.js";
import { esc, formatAmounts, icons, money, renderKpis, toast } from "./components.js";

const SYMBOLS = { EUR: "€", USD: "$" };
let last = null;       // last report received, so the currency switch can redraw without calling the API

const range = () => ({
  start: document.getElementById("reports-start").value,
  end: document.getElementById("reports-end").value,
  period: document.getElementById("reports-period").value,
});

/* ---- tiny chart helpers ---- */
function barChart(labels, values, formatter = (v) => v) {
  const max = Math.max(...values, 1);
  return `<div class="bar-chart" role="img" aria-label="Bar chart">${values.map((v, i) => `
    <div class="bar-col"><b>${v ? esc(formatter(v)) : ""}</b><div class="bar" style="height:${(v / max) * 78}%"></div><small>${esc(labels[i])}</small></div>`).join("")}</div>`;
}

function lineChart(labels, values) {
  const w = 600, h = 170, pad = 22;
  const min = Math.min(...values), max = Math.max(...values, min + 1);
  const x = (i) => pad + (i * (w - pad * 2)) / Math.max(values.length - 1, 1);
  const y = (v) => h - pad - ((v - min) / (max - min)) * (h - pad * 2);
  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  return `<svg class="line-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Line chart" preserveAspectRatio="none">
    <polyline fill="none" stroke="#1554D1" stroke-width="2.5" points="${points}"/>
    ${values.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="3.5" fill="#1554D1"/>`).join("")}
    <text x="${pad}" y="${h - 4}">${esc(labels[0] || "")}</text>
    <text x="${w - pad}" y="${h - 4}" text-anchor="end">${esc(labels[labels.length - 1] || "")}</text>
    <text x="${pad}" y="12">${max}</text></svg>`;
}

function hBars(items, valueLabel, colorClass = "") {
  if (!items.length) return '<p class="empty-note">No data for this period.</p>';
  const max = Math.max(...items.map((i) => i.value), 1);
  return items.map((i) => `<div class="hbar"><div class="hbar-top"><span>${esc(i.name)}</span><strong>${esc(valueLabel(i.value))}</strong></div>
    <div class="hbar-track"><div class="hbar-fill ${colorClass}" style="width:${(i.value / max) * 100}%"></div></div></div>`).join("");
}

const tile = (label, value) => `<div class="stat-tile"><span>${esc(label)}</span><strong>${value}</strong></div>`;

/* ---- drawing ---- */
function draw() {
  const d = last;
  if (!d) return;
  const cur = document.getElementById("reports-currency").value;
  const sym = SYMBOLS[cur];
  renderKpis(document.getElementById("reports-kpis"), [
    { title: "Total Patients", value: d.kpis.total_patients.toLocaleString("en-US"), icon: "users", foot: "<span>Registered clinic-wide</span>" },
    { title: "Total Revenue", value: esc(formatAmounts(d.kpis.total_revenue)), icon: "dollar", small: true, foot: "<span>Received in this period</span>" },
    { title: "Completed Appointments", value: d.kpis.completed_appointments, icon: "checkCircle", foot: "<span>In this period</span>" },
    { title: "Treatment Performance", value: esc(d.kpis.treatment_performance.name), icon: "star", small: true,
      foot: `<span>${d.kpis.treatment_performance.count} procedures (top treatment)</span>` },
  ]);

  const p = d.patients, a = d.appointments, f = d.financial, t = d.treatments;
  const statusColor = { Completed: "hbar-fill--green", Cancelled: "hbar-fill--red", "No Show": "hbar-fill--amber" };
  document.getElementById("reports-panels").innerHTML = `
    <section class="card panel"><h2>Patient Reports</h2>
      <div class="stat-grid">${tile("Total registered", p.total_registered.toLocaleString("en-US"))}${tile("New registrations", p.new_in_range)}
        ${tile("Active (sample data)", p.active)}${tile("Inactive (sample data)", p.inactive)}</div>
      <h3>Patient growth</h3>${lineChart(d.labels, p.growth)}</section>

    <section class="card panel"><h2>Appointment Reports</h2>
      <div class="stat-grid">${tile("Total appointments", a.total)}${tile("Completed", a.completed)}
        ${tile("Cancelled", a.cancelled)}${tile("No-shows", `${a.no_show} (${a.no_show_rate}%)`)}</div>
      <h3>By status</h3>${Object.entries(a.by_status).map(([name, value]) => hBars([{ name, value }], (v) => v, statusColor[name] || "")).join("")}</section>

    <section class="card panel"><h2>Financial Reports</h2>
      <div class="stat-grid">${tile("Total revenue", esc(formatAmounts(f.total_revenue)))}${tile("Paid invoices", `${f.paid_invoices} of ${f.invoice_count}`)}
        ${tile("Outstanding", esc(formatAmounts(f.outstanding)))}${tile("Showing currency", cur)}</div>
      <h3>Revenue per ${d.range.period === "weekly" ? "week" : "month"} (${cur})</h3>
      ${barChart(d.labels, f.monthly_revenue[cur], (v) => money(Math.round(v), sym))}</section>

    <section class="card panel"><h2>Treatment Reports</h2>
      <h3 style="margin-top:0">Most popular treatments</h3>${hBars(t.popular.map((i) => ({ name: i.name, value: i.count })), (v) => `${v} bookings`)}
      <h3>Treatment revenue (${cur})</h3>${hBars(t.revenue[cur].map((i) => ({ name: i.name, value: i.amount })), (v) => money(Math.round(v), sym), "hbar-fill--green")}
      <h3>Treatment categories</h3>${hBars(t.categories.map((i) => ({ name: i.name, value: i.count })), (v) => `${v} bookings`, "hbar-fill--amber")}</section>`;
}

async function load() {
  try {
    last = await api("/api/reports/summary", { params: range() });
    document.getElementById("reports-start").value = last.range.start;
    document.getElementById("reports-end").value = last.range.end;
    draw();
  } catch (error) {
    toast(error.message, "error");
    if (error.details && Object.keys(error.details).length) document.getElementById("reports-panels").innerHTML = "";
  }
}

export const reportsModule = {
  init() {
    document.getElementById("reports-apply").addEventListener("click", load);
    document.getElementById("reports-currency").addEventListener("change", draw);
    document.getElementById("reports-period").addEventListener("change", load);
    document.getElementById("reports-print").addEventListener("click", () => window.print());
    document.getElementById("reports-export").addEventListener("click", async () => {
      try {
        const name = await downloadFile("/api/reports/export", range(), "dentalpro_report.csv");
        toast(`Report exported to ${name}`, "export");
      } catch (error) { toast(error.message, "error"); }
    });
  },
  show() { return load(); },
};
void icons;
