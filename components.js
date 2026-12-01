/* ==========================================================================
   components.js - reusable UI building blocks:
   icons, toasts, popovers & menus, modals, confirm dialog, form dialog, KPI cards, helpers.
   ========================================================================== */
import { ApiError } from "./api.js";

/* ------------------------------------------------------------------ helpers */
/** Escape text before putting it into HTML (prevents broken markup / injection). */
export const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const money = (amount, symbol = "€") => {
  const value = Number(amount) || 0;
  const text = Number.isInteger(value) ? value.toLocaleString("en-US") :
    value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${symbol}${text}`;
};

/** {EUR: 100, USD: 50} -> "€100 · $50" (currencies are listed separately, never converted). */
export function formatAmounts(amounts) {
  const symbols = { EUR: "€", USD: "$" };
  const parts = Object.entries(amounts || {}).filter(([, v]) => v > 0).map(([c, v]) => money(v, symbols[c] || c));
  return parts.length ? parts.join(" · ") : "€0";
}

export const formatDate = (iso) => (iso ? iso.split("-").reverse().join("/") : "-");
export const todayISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export const initials = (name) => String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
export function avatar(name, key = name) {
  let hash = 0;
  for (const ch of String(key)) hash = (hash * 31 + ch.charCodeAt(0)) % 8;
  return `<span class="avatar avatar--${hash}" aria-hidden="true">${esc(initials(name))}</span>`;
}

export const pill = (label, extra = "") =>
  `<span class="pill pill-${String(label).toLowerCase().replace(/\s+/g, "-")} ${extra}">${esc(label)}</span>`;

/* ------------------------------------------------------------------ icons (Lucide-style, 24x24 grid) */
const svg = (inner, fill = "none") =>
  `<svg class="icon" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

export const icons = {
  tooth: svg('<path d="M7.500 4C5.500 4 4 5.600 4 7.800c0 1.600.500 2.800 1 4 .600 1.500.600 3.200 1 5 .300 1.400 1.100 2.700 2.200 2.700 1.300 0 1.400-1.900 2-3.700.300-.900.700-1.500.800-1.500s.500.600.800 1.500c.600 1.800.700 3.700 2 3.700 1.100 0 1.900-1.300 2.200-2.700.400-1.800.400-3.500 1-5 .500-1.200 1-2.400 1-4C20 5.600 18.500 4 16.500 4c-1.600 0-2.700.800-4.500.800S9.100 4 7.500 4Z"/>'),
  search: svg('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.300-4.300"/>'),
  plus: svg('<path d="M5 12h14"/><path d="M12 5v14"/>'),
  bell: svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.300 21a1.940 1.940 0 0 0 3.400 0"/>'),
  settings: svg('<path d="M12.220 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.730l-.43.250a2 2 0 0 1-2 0l-.15-.080a2 2 0 0 0-2.730.730l-.22.380a2 2 0 0 0 .730 2.730l.15.100a2 2 0 0 1 1 1.720v.510a2 2 0 0 1-1 1.740l-.15.090a2 2 0 0 0-.730 2.730l.22.380a2 2 0 0 0 2.730.730l.15-.080a2 2 0 0 1 2 0l.43.250a2 2 0 0 1 1 1.730V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.730l.43-.250a2 2 0 0 1 2 0l.15.080a2 2 0 0 0 2.730-.730l.22-.390a2 2 0 0 0-.730-2.730l-.15-.080a2 2 0 0 1-1-1.740v-.5a2 2 0 0 1 1-1.740l.15-.090a2 2 0 0 0 .730-2.730l-.22-.380a2 2 0 0 0-2.730-.730l-.15.080a2 2 0 0 1-2 0l-.43-.250a2 2 0 0 1-1-1.730V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'),
  sliders: svg('<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>'),
  download: svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>'),
  more: svg('<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>'),
  chevronDown: svg('<path d="m6 9 6 6 6-6"/>'),
  chevronLeft: svg('<path d="m15 18-6-6 6-6"/>'),
  chevronRight: svg('<path d="m9 18 6-6-6-6"/>'),
  users: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.870"/><path d="M16 3.130a4 4 0 0 1 0 7.750"/>'),
  shieldCheck: svg('<path d="M20 13c0 5-3.500 7.500-7.660 8.950a1 1 0 0 1-.67-.01C7.500 20.500 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.500-1.200 6.240-2.720a1.170 1.170 0 0 1 1.520 0C14.510 3.810 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>'),
  calendar: svg('<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>'),
  calendarPlus: svg('<path d="M8 2v4"/><path d="M16 2v4"/><path d="M21 13V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8"/><path d="M3 10h18"/><path d="M16 19h6"/><path d="M19 16v6"/>'),
  hourglass: svg('<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.170a2 2 0 0 0-.590-1.410L12 12l-4.410 4.420A2 2 0 0 0 7 17.830V22"/><path d="M7 2v4.170a2 2 0 0 0 .590 1.410L12 12l4.410-4.410A2 2 0 0 0 17 6.170V2"/>'),
  trendingUp: svg('<polyline points="22 7 13.500 15.500 8.500 10.500 2 17"/><polyline points="16 7 22 7 22 13"/>'),
  x: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  user: svg('<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'),
  building: svg('<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/>'),
  logout: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>'),
  eye: svg('<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>'),
  pencil: svg('<path d="M17 3a2.850 2.830 0 1 1 4 4L7.500 20.500 2 22l1.500-5.500Z"/><path d="m15 5 4 4"/>'),
  card: svg('<rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/>'),
  trash: svg('<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>'),
  check: svg('<path d="M20 6 9 17l-5-5"/>'),
  checkCircle: svg('<path d="M22 11.080V12a10 10 0 1 1-5.930-9.140"/><path d="m9 11 3 3L22 4"/>'),
  xCircle: svg('<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>'),
  alertCircle: svg('<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.010" y1="16" y2="16"/>'),
  info: svg('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>'),
  clock: svg('<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>'),
  fileText: svg('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>'),
  dollar: svg('<line x1="12" x2="12" y1="2" y2="22"/><path d="M17 5H9.500a3.500 3.500 0 0 0 0 7h5a3.500 3.500 0 0 1 0 7H6"/>'),
  printer: svg('<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/>'),
  briefcase: svg('<rect width="20" height="14" x="2" y="7" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>'),
  star: svg('<polygon points="12 2 15.090 8.260 22 9.270 17 14.140 18.180 21.020 12 17.770 5.820 21.020 7 14.140 2 9.270 8.910 8.260 12 2"/>'),
  tag: svg('<path d="M12.590 2.590A2 2 0 0 0 11.170 2H4a2 2 0 0 0-2 2v7.170a2 2 0 0 0 .590 1.410l8.700 8.700a2.430 2.430 0 0 0 3.420 0l6.580-6.580a2.430 2.430 0 0 0 0-3.420z"/><circle cx="7.500" cy="7.500" r=".5" fill="currentColor"/>'),
  clipboard: svg('<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>'),
  inbox: svg('<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.450 5.110 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.450-6.890A2 2 0 0 0 16.760 4H7.240a2 2 0 0 0-1.790 1.110z"/>'),
};

/** Replace every <span data-icon="name"> in the page (or inside `root`) with the real SVG. */
export function hydrateIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((el) => {
    if (icons[el.dataset.icon]) el.innerHTML = icons[el.dataset.icon];
  });
}

/* ------------------------------------------------------------------ settings (saved in the browser) */
const SETTINGS_KEY = "dentalpro.settings";
export function getSettings() {
  const defaults = { pageSize: 7, showBadge: true, clinicName: "DentalPro Clinic" };
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") }; } catch (e) { return defaults; }
}
export function saveSettings(values) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...getSettings(), ...values })); } catch (e) { /* storage blocked */ }
}

/* ------------------------------------------------------------------ toast notifications */
const TOAST_ICONS = { success: "checkCircle", error: "alertCircle", delete: "trash", export: "download", warning: "alertCircle", info: "info" };
export function toast(message, type = "success", timeout = 4000) {
  const region = document.getElementById("toast-region");
  const el = document.createElement("div");
  el.className = `toast toast--${type}`;
  el.setAttribute("role", type === "error" ? "alert" : "status");
  el.innerHTML = `<span class="toast-icon">${icons[TOAST_ICONS[type]] || icons.info}</span><span>${esc(message)}</span>
    <button type="button" aria-label="Dismiss">${icons.x}</button>`;
  const remove = () => el.remove();
  el.querySelector("button").addEventListener("click", remove);
  region.appendChild(el);
  setTimeout(remove, timeout);
}

/* ------------------------------------------------------------------ popovers & menus */
let activePopover = null;

export function closePopover() {
  if (!activePopover) return;
  activePopover.el.remove();
  activePopover.anchor.setAttribute("aria-expanded", "false");
  activePopover = null;
}

/** Show `content` (a DOM node) under the `anchor` element. Clicking the anchor again closes it. */
export function openPopover(anchor, content, { align = "right", className = "" } = {}) {
  if (activePopover && activePopover.anchor === anchor) { closePopover(); return null; }
  closePopover();
  const el = document.createElement("div");
  el.className = `popover ${className}`;
  el.appendChild(content);
  document.body.appendChild(el);
  const rect = anchor.getBoundingClientRect();
  let left = align === "right" ? rect.right + window.scrollX - el.offsetWidth : rect.left + window.scrollX;
  left = Math.max(8, Math.min(left, window.scrollX + document.documentElement.clientWidth - el.offsetWidth - 8));
  el.style.left = `${left}px`;
  el.style.top = `${rect.bottom + window.scrollY + 8}px`;
  anchor.setAttribute("aria-expanded", "true");
  activePopover = { el, anchor };
  return el;
}

/** items: [{ label, icon, danger, onClick }, { divider: true }, { header: html }] */
export function openMenu(anchor, items, options) {
  const list = document.createElement("ul");
  list.className = "menu";
  list.setAttribute("role", "menu");
  items.forEach((item) => {
    const li = document.createElement("li");
    li.setAttribute("role", "none");
    if (item.divider) { li.innerHTML = "<hr>"; }
    else if (item.header) { li.className = "menu-head"; li.innerHTML = item.header; }
    else {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "menuitem");
      if (item.danger) button.className = "danger";
      button.innerHTML = `${item.icon ? icons[item.icon] : ""}<span>${esc(item.label)}</span>`;
      button.addEventListener("click", () => { closePopover(); item.onClick(); });
      li.appendChild(button);
    }
    list.appendChild(li);
  });
  const el = openPopover(anchor, list, options);
  if (el) el.querySelector("button")?.focus();
  return el;
}

// Close popovers when the user clicks elsewhere, presses Escape, or resizes the window.
document.addEventListener("click", (event) => {
  if (activePopover && !activePopover.el.contains(event.target) && !activePopover.anchor.contains(event.target)) closePopover();
});
window.addEventListener("resize", closePopover);

/* ------------------------------------------------------------------ modals */
const modalStack = [];

/**
 * Open a dialog. Pass `body` (+ optional `footer`) nodes, or `content` to supply your own body/footer.
 * Returns { el, close }.
 */
export function openModal({ title, subtitle = "", body, footer, content, size = "md", onClose }) {
  closePopover();
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  const titleId = `modal-title-${Math.random().toString(36).slice(2, 8)}`;
  overlay.innerHTML = `
    <div class="modal modal--${size}" role="dialog" aria-modal="true" aria-labelledby="${titleId}">
      <div class="modal-header">
        <div><h2 id="${titleId}">${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div>
        <button type="button" class="icon-btn" data-close aria-label="Close dialog">${icons.x}</button>
      </div>
    </div>`;
  const dialog = overlay.querySelector(".modal");
  if (content) dialog.appendChild(content);
  else {
    const bodyEl = document.createElement("div");
    bodyEl.className = "modal-body";
    if (typeof body === "string") bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body);
    dialog.appendChild(bodyEl);
    if (footer) { footer.classList.add("modal-footer"); dialog.appendChild(footer); }
  }
  const previousFocus = document.activeElement;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    overlay.remove();
    modalStack.splice(modalStack.indexOf(handle), 1);
    document.body.classList.remove("printing-modal");
    if (previousFocus && previousFocus.focus) previousFocus.focus();
    if (onClose) onClose();
  };
  const handle = { el: dialog, close };
  overlay.addEventListener("mousedown", (event) => { if (event.target === overlay) close(); });
  overlay.querySelector("[data-close]").addEventListener("click", close);
  document.getElementById("modal-root").appendChild(overlay);
  modalStack.push(handle);
  hydrateIcons(dialog);
  (dialog.querySelector("input:not([readonly]), select, textarea, .modal-footer button") || dialog.querySelector("[data-close]")).focus();
  return handle;
}

// Escape closes the top-most modal (or an open popover); Tab stays inside the modal.
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (activePopover) closePopover();
    else if (modalStack.length) modalStack[modalStack.length - 1].close();
  }
  if (event.key === "Tab" && modalStack.length) {
    const focusable = [...modalStack[modalStack.length - 1].el.querySelectorAll(
      'button:not([disabled]), input:not([disabled]), select, textarea, a[href]')].filter((el) => el.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
});

/** Make a footer with Cancel / primary buttons. */
export function buttonFooter(buttons) {
  const footer = document.createElement("div");
  buttons.forEach(({ label, className = "btn-light", onClick, type = "button" }) => {
    const button = document.createElement("button");
    button.type = type;
    button.className = `btn ${className}`;
    button.textContent = label;
    if (onClick) button.addEventListener("click", onClick);
    footer.appendChild(button);
  });
  return footer;
}

/** Yes/No confirmation. Returns a Promise<boolean>. */
export function confirmDialog({ title, message, confirmText = "Confirm", danger = false }) {
  return new Promise((resolve) => {
    let answer = false;
    const body = document.createElement("div");
    body.innerHTML = `${danger ? `<div class="confirm-icon">${icons.trash}</div>` : ""}<p style="color:var(--text-2);line-height:1.5">${esc(message)}</p>`;
    let modal;
    const footer = buttonFooter([
      { label: "Cancel", onClick: () => modal.close() },
      { label: confirmText, className: danger ? "btn-danger" : "btn-primary", onClick: () => { answer = true; modal.close(); } },
    ]);
    modal = openModal({ title, body, footer, size: "sm", onClose: () => resolve(answer) });
    footer.lastChild.focus();
  });
}

/* ------------------------------------------------------------------ form dialog */
function buildField(field, value) {
  const wrap = document.createElement("div");
  wrap.className = `field${field.full ? " field--full" : ""}`;
  const id = `f-${field.name}-${Math.random().toString(36).slice(2, 6)}`;
  let control;
  if (field.type === "select") {
    control = document.createElement("select");
    const options = (field.options || []).map((o) => (typeof o === "string" ? { value: o, label: o } : o));
    if (!field.noPlaceholder) control.innerHTML = `<option value="">${esc(field.placeholder || "Select...")}</option>`;
    options.forEach((o) => control.insertAdjacentHTML("beforeend", `<option value="${esc(o.value)}">${esc(o.label)}</option>`));
  } else if (field.type === "textarea") {
    control = document.createElement("textarea");
    if (field.placeholder) control.placeholder = field.placeholder;
  } else {
    control = document.createElement("input");
    control.type = field.type || "text";
    if (field.placeholder) control.placeholder = field.placeholder;
    ["min", "max", "step"].forEach((attr) => { if (field[attr] !== undefined) control.setAttribute(attr, field[attr]); });
  }
  control.id = id;
  control.name = field.name;
  control.value = value ?? field.default ?? "";
  if (field.readonly) { control.readOnly = true; if (field.type === "select") control.disabled = true; }
  if (field.required) control.setAttribute("aria-required", "true");
  control.setAttribute("aria-describedby", `${id}-err`);
  wrap.innerHTML = `<label for="${id}">${esc(field.label)}${field.required ? '<span class="req" aria-hidden="true">*</span>' : ""}</label>`;
  wrap.appendChild(control);
  if (field.help) wrap.insertAdjacentHTML("beforeend", `<span class="field-help">${esc(field.help)}</span>`);
  wrap.insertAdjacentHTML("beforeend", `<p class="field-error" id="${id}-err" role="alert"></p>`);
  return { wrap, control };
}

/**
 * Open a dialog with a form. fields: [{ name, label, type, required, options, min, max, full, onChange }]
 * onSubmit(values) must return a Promise; throwing ApiError shows its field messages.
 */
export function formModal({ title, subtitle, fields, values = {}, submitText = "Save", onSubmit, size = "md" }) {
  const form = document.createElement("form");
  form.noValidate = true;
  const grid = document.createElement("div");
  grid.className = "modal-body";
  const inner = document.createElement("div");
  inner.className = "form-grid";
  grid.appendChild(inner);
  form.appendChild(grid);

  const controls = {};
  const setError = (name, message) => {
    const entry = controls[name];
    if (!entry) return;
    entry.wrap.classList.toggle("has-error", Boolean(message));
    entry.wrap.querySelector(".field-error").textContent = message || "";
    if (message) entry.control.setAttribute("aria-invalid", "true"); else entry.control.removeAttribute("aria-invalid");
  };
  const helpers = { get: (name) => controls[name].control.value, set: (name, v) => { controls[name].control.value = v; } };

  fields.forEach((field) => {
    const entry = buildField(field, values[field.name]);
    controls[field.name] = { ...entry, field };
    inner.appendChild(entry.wrap);
    entry.control.addEventListener("input", () => setError(field.name, ""));
    if (field.onChange) entry.control.addEventListener("change", () => field.onChange(entry.control.value, helpers));
  });

  const footer = buttonFooter([
    { label: "Cancel", onClick: () => modal.close() },
    { label: submitText, className: "btn-primary", type: "submit" },
  ]);
  footer.classList.add("modal-footer");
  form.appendChild(footer);
  const submitButton = footer.lastChild;

  function collect() {
    const result = {};
    let valid = true;
    fields.forEach((field) => {
      const { control } = controls[field.name];
      let value = control.value.trim();
      let message = "";
      if (field.required && value === "") message = `${field.label} is required.`;
      else if (value !== "" && field.type === "number") {
        const number = Number(value);
        if (Number.isNaN(number)) message = `${field.label} must be a number.`;
        else if (field.min !== undefined && number < field.min) message = `${field.label} must be at least ${field.min}.`;
        else if (field.max !== undefined && number > field.max) message = `${field.label} must be at most ${field.max}.`;
        value = number;
      } else if (value !== "" && field.type === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) message = "Enter a valid email address.";
      setError(field.name, message);
      if (message) valid = false;
      result[field.name] = value;
    });
    return valid ? result : null;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = collect();
    if (!data) {
      toast("Please fix the highlighted fields.", "warning");
      form.querySelector(".has-error input, .has-error select, .has-error textarea")?.focus();
      return;
    }
    submitButton.disabled = true;
    submitButton.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px"></span> Saving...';
    try {
      await onSubmit(data);
      modal.close();
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.details).length) {
        Object.entries(error.details).forEach(([name, message]) => setError(name, message));
        toast(error.message, "warning");
      } else {
        toast(error.message || "Something went wrong.", "error");
      }
      submitButton.disabled = false;
      submitButton.textContent = submitText;
    }
  });

  const modal = openModal({ title, subtitle, content: form, size });
  return modal;
}

/* ------------------------------------------------------------------ KPI cards */
/** items: [{ title, value, icon, foot (html), small }]  -> one white bar with 4 separated cards */
export function renderKpis(container, items) {
  container.innerHTML = items.map((item) => `
    <article class="kpi">
      <div>
        <div class="kpi-title">${esc(item.title)}</div>
        <div class="kpi-value${item.small ? " kpi-value--small" : ""}">${item.value}</div>
        <div class="kpi-foot">${item.foot || ""}</div>
      </div>
      <span class="kpi-icon">${icons[item.icon] || ""}</span>
    </article>`).join("");
}
export const trendPill = (text) => `<span class="pill-trend">${icons.trendingUp}${esc(text)}</span>`;

/* ------------------------------------------------------------------ small shared pieces */
/** <dl> of label/value pairs. pairs: [[label, htmlValue, fullWidth?]] */
export function detailList(pairs) {
  return `<dl class="detail-list">${pairs.map(([label, value, full]) =>
    `<div class="${full ? "full" : ""}"><dt>${esc(label)}</dt><dd>${value}</dd></div>`).join("")}</dl>`;
}

/** Ask the rest of the app to reload (navigation.js listens for this). */
export function announceChange(entity) {
  document.dispatchEvent(new CustomEvent("dp:data-changed", { detail: { entity } }));
}
/** Ask navigation.js to switch tab. */
export function goToTab(tab, params = {}) {
  document.dispatchEvent(new CustomEvent("dp:navigate", { detail: { tab, params } }));
}
