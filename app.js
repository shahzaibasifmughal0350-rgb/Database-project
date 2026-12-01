/* ==========================================================================
   app.js - the entry point. Starts navigation and wires the header widgets:
   Quick Action menu, notifications, settings and profile menu.
   ========================================================================== */
import { api, ApiError } from "./api.js";
import { announceChange, buttonFooter, confirmDialog, detailList, esc, formModal, getSettings, hydrateIcons, icons,
         openMenu, openModal, openPopover, saveSettings, toast } from "./components.js";
import { initNavigation } from "./navigation.js";
import { overviewModule, QUICK_ACTIONS } from "./overview.js";
import { patientsModule } from "./patients.js";
import { appointmentsModule } from "./appointments.js";
import { treatmentsModule } from "./treatments.js";
import { billingModule } from "./billing.js";
import { reportsModule } from "./reports.js";

hydrateIcons();

/* ---------- Quick Action button (one in every page header) ---------- */
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-quick-action]");
  if (!button) return;
  openMenu(button, QUICK_ACTIONS.map((a) => ({ label: a.label, icon: a.icon, onClick: a.run })));
});

/* ---------- notifications ---------- */
const notifButton = document.getElementById("notif-btn");
const badge = document.getElementById("notif-badge");
let unread = 2;
function updateBadge() {
  badge.textContent = unread;
  badge.hidden = unread === 0 || !getSettings().showBadge;
}
updateBadge();

notifButton.addEventListener("click", async () => {
  try {
    const items = await api("/api/overview/notifications");
    const box = document.createElement("div");
    box.className = "notif-list";
    const draw = () => {
      box.innerHTML = `<div class="notif-head"><h3>Notifications</h3><button type="button" class="link-btn" data-read>Mark all as read</button></div>` +
        items.map((n) => `<div class="notif-item ${n.unread ? "unread" : ""}"><span class="dot"></span>
          <div><strong>${esc(n.title)}</strong><p>${esc(n.text)}</p><small>${esc(n.time)}</small></div></div>`).join("");
      box.querySelector("[data-read]").addEventListener("click", () => {
        items.forEach((n) => { n.unread = false; });
        unread = 0; updateBadge(); draw();
      });
    };
    draw();
    openPopover(notifButton, box);
  } catch (error) { toast(error.message, "error"); }
});

/* ---------- settings ---------- */
document.getElementById("settings-btn").addEventListener("click", () => {
  const s = getSettings();
  formModal({
    title: "Settings", subtitle: "Preferences are saved in this browser.", submitText: "Save settings", size: "sm",
    values: { pageSize: String(s.pageSize), showBadge: s.showBadge ? "yes" : "no" },
    fields: [
      { name: "pageSize", label: "Rows per page", type: "select", noPlaceholder: true, full: true,
        options: ["7", "10", "20"], help: "Applies to every table the next time it loads." },
      { name: "showBadge", label: "Show notification badge", type: "select", noPlaceholder: true, full: true,
        options: [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }] },
    ],
    onSubmit: async (v) => {
      saveSettings({ pageSize: Number(v.pageSize), showBadge: v.showBadge === "yes" });
      updateBadge();
      toast("Settings saved. Reloading to apply them...");
      setTimeout(() => location.reload(), 700);
    },
  });
});

/* ---------- profile menu ---------- */
const profileButton = document.getElementById("profile-btn");
profileButton.addEventListener("click", () => {
  openMenu(profileButton, [
    { header: "<strong>Be Confidency</strong><span>helloconfidency@gmail.com</span>" },
    { divider: true },
    { label: "My Profile", icon: "user", onClick: openProfile },
    { label: "Account Settings", icon: "settings", onClick: openAccountSettings },
    { label: "Clinic Settings", icon: "building", onClick: openClinicSettings },
    { divider: true },
    { label: "Logout", icon: "logout", danger: true, onClick: logout },
  ]);
});

function openProfile() {
  let modal;
  const body = document.createElement("div");
  body.innerHTML = detailList([["Name", "Be Confidency"], ["Initials", "Be"], ["Email", "helloconfidency@gmail.com"], ["Role", "Clinic administrator"]]);
  modal = openModal({ title: "My Profile", body, size: "sm", footer: buttonFooter([{ label: "Close", onClick: () => modal.close() }]) });
}

function openAccountSettings() {
  formModal({
    title: "Account Settings", subtitle: "Change your password (demo - nothing is stored).", submitText: "Update password", size: "sm",
    fields: [
      { name: "current", label: "Current password", type: "password", required: true, full: true },
      { name: "next", label: "New password", type: "password", required: true, full: true },
      { name: "confirm", label: "Confirm new password", type: "password", required: true, full: true },
    ],
    onSubmit: async (v) => {
      if (String(v.next).length < 8) throw new ApiError("Password too short.", 422, { next: "Use at least 8 characters." });
      if (v.next !== v.confirm) throw new ApiError("Passwords do not match.", 422, { confirm: "The passwords do not match." });
      toast("Password updated.");
    },
  });
}

function openClinicSettings() {
  const s = getSettings();
  formModal({
    title: "Clinic Settings", subtitle: "Basic information about your clinic.", submitText: "Save clinic", size: "sm",
    values: { clinicName: s.clinicName },
    fields: [{ name: "clinicName", label: "Clinic name", required: true, full: true }],
    onSubmit: async (v) => { saveSettings({ clinicName: v.clinicName }); toast("Clinic settings saved."); },
  });
}

async function logout() {
  if (!(await confirmDialog({ title: "Log out?", message: "You will be signed out of DentalPro (demo).", confirmText: "Log out" }))) return;
  document.querySelector(".app-frame").innerHTML = `<div class="state-box" style="min-height:60vh;justify-content:center">
    <span class="state-icon">${icons.logout}</span><strong>You have been signed out</strong>
    <button type="button" class="btn btn-primary" onclick="location.reload()">Sign back in</button></div>`;
}

/* ---------- start ---------- */
initNavigation({
  overview: overviewModule, patients: patientsModule, appointments: appointmentsModule,
  treatments: treatmentsModule, billing: billingModule, reports: reportsModule,
});
void announceChange;
