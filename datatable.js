/* ==========================================================================
   datatable.js - one reusable table used by Patients, Appointments, Treatments and Billing.

   It draws the toolbar (title, search, Filter, Export), the table, the footer with
   "Showing X of Y results" and the pagination. Searching, filtering and paging are done
   by the Flask API; this class only builds the query string and draws the answer.
   ========================================================================== */
import { api, downloadFile } from "./api.js";
import { esc, getSettings, hydrateIcons, icons, openMenu, openPopover, closePopover, toast } from "./components.js";

/** Pages to show: 1 2 3 4 5 ... 18 when near the start (same look as the screenshot). */
export function pageList(current, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  if (current <= 4) return [1, 2, 3, 4, 5, "gap", pages];
  if (current >= pages - 3) return [1, "gap", pages - 4, pages - 3, pages - 2, pages - 1, pages];
  return [1, "gap", current - 1, current, current + 1, "gap", pages];
}

export class DataTable {
  /**
   * options:
   *  root           - element to draw into
   *  endpoint       - e.g. "/api/patients" (export uses endpoint + "/export")
   *  title          - heading text ("All Patients")
   *  columns        - [{ label, width, render(row) -> html, className }]
   *  filters        - [{ type:"select"|"range"|"date", name, label, options }]
   *  rowActions     - (row) => menu items
   *  primaryAction  - { label, icon, onClick }  (optional blue button in the toolbar)
   *  headerSearch   - selector of the search box in the page header (kept in sync)
   *  initialPage    - page to show on the very first load
   */
  constructor(options) {
    this.o = options;
    this.pageSize = getSettings().pageSize;
    this.state = { page: options.initialPage || 1, q: "", filters: {}, data: null, error: null, requestId: 0 };
    this.fixedParams = options.fixedParams || {};
    this.headerSearch = options.headerSearch ? document.querySelector(options.headerSearch) : null;
    this.build();
  }

  /* ---------------------------------------------------------------- skeleton */
  build() {
    const { root, title, columns, primaryAction, rowActions } = this.o;
    const fixed = columns.every((c) => c.width);
    const cols = columns.map((c) => `<col style="width:${c.width}">`).join("") + (rowActions ? `<col style="width:${this.o.actionWidth || "64px"}">` : "");
    root.innerHTML = `
      <div class="table-toolbar">
        <h2>${esc(title)}</h2>
        <div class="toolbar-controls">
          ${primaryAction ? `<button type="button" class="btn btn-primary" data-role="primary">${icons[primaryAction.icon || "plus"]} ${esc(primaryAction.label)}</button>` : ""}
          <label class="search-box search-box--bordered">${icons.search}
            <input type="search" placeholder="Search here..." aria-label="Search ${esc(title)}" data-role="search"></label>
          <button type="button" class="btn btn-light" data-role="filter" aria-haspopup="dialog" aria-expanded="false">
            Filter ${icons.sliders}<span class="filter-count" hidden></span></button>
          <button type="button" class="btn btn-light" data-role="export">Export ${icons.download}</button>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table ${fixed ? "data-table--fixed" : ""}">
          ${fixed ? `<colgroup>${cols}</colgroup>` : ""}
          <thead><tr>${columns.map((c) => `<th scope="col">${esc(c.label)}</th>`).join("")}${rowActions ? '<th scope="col" class="col-action">Action</th>' : ""}</tr></thead>
          <tbody></tbody>
        </table>
      </div>
      <div class="table-footer">
        <p class="result-count" aria-live="polite"></p>
        <nav class="pagination" aria-label="Pagination"></nav>
      </div>`;
    this.body = root.querySelector("tbody");
    this.searchInput = root.querySelector('[data-role="search"]');
    this.filterButton = root.querySelector('[data-role="filter"]');
    this.countEl = root.querySelector(".result-count");
    this.pagerEl = root.querySelector(".pagination");

    // live search (waits 250 ms after the last key so we don't call the API on every letter)
    let timer;
    const onType = (source, other) => () => {
      if (other) other.value = source.value;
      clearTimeout(timer);
      timer = setTimeout(() => this.setSearch(source.value), 250);
    };
    this.searchInput.addEventListener("input", onType(this.searchInput, this.headerSearch));
    if (this.headerSearch) this.headerSearch.addEventListener("input", onType(this.headerSearch, this.searchInput));

    this.filterButton.addEventListener("click", () => this.openFilters());
    root.querySelector('[data-role="export"]').addEventListener("click", () => this.export());
    root.querySelector('[data-role="primary"]')?.addEventListener("click", primaryAction.onClick);
    this.pagerEl.addEventListener("click", (event) => {
      const button = event.target.closest("[data-page]");
      if (button && !button.disabled) this.goToPage(Number(button.dataset.page));
    });
    this.body.addEventListener("click", (event) => {
      const button = event.target.closest(".row-action");
      if (!button) return;
      const row = this.state.data.items.find((r) => String(r.id) === button.dataset.id);
      if (row) openMenu(button, rowActions(row));
    });
  }

  /* ---------------------------------------------------------------- data */
  params(includePaging = true) {
    const p = { ...this.fixedParams, ...this.state.filters, q: this.state.q };
    if (includePaging) { p.page = this.state.page; p.page_size = this.pageSize; }
    return p;
  }

  async load() {
    const requestId = ++this.state.requestId;
    this.body.classList.add("row-loading");
    if (!this.state.data) this.renderMessage("loading");
    try {
      const data = await api(this.o.endpoint, { params: this.params() });
      if (requestId !== this.state.requestId) return;          // an older request finished late: ignore it
      this.state.data = data;
      this.state.page = data.page;
      this.state.error = null;
    } catch (error) {
      if (requestId !== this.state.requestId) return;
      this.state.error = error;
      toast(error.message, "error");
    }
    this.body.classList.remove("row-loading");
    this.render();
  }

  /* ---------------------------------------------------------------- drawing */
  render() {
    const { data, error } = this.state;
    if (error && !data) { this.renderMessage("error"); this.countEl.textContent = ""; this.pagerEl.innerHTML = ""; return; }
    const filtered = this.state.q || Object.keys(this.state.filters).length;
    if (!data.items.length) this.renderMessage(filtered ? "no-results" : "empty");
    else {
      const colCount = this.o.columns.length + (this.o.rowActions ? 1 : 0);
      this.body.innerHTML = data.items.map((row) => `<tr data-id="${esc(row.id)}">
        ${this.o.columns.map((c) => `<td class="${c.className || ""}">${c.render(row)}</td>`).join("")}
        ${this.o.rowActions ? `<td class="col-action"><button type="button" class="icon-btn row-action" data-id="${esc(row.id)}"
            aria-haspopup="menu" aria-expanded="false" aria-label="Actions for ${esc(row.name || row.id)}">${icons.more}</button></td>` : ""}
      </tr>`).join("");
      void colCount;
    }
    this.countEl.textContent = `Showing ${data.items.length} of ${data.total} results`;
    this.renderPager(data);
    const count = Object.keys(this.state.filters).length;
    const badge = this.filterButton.querySelector(".filter-count");
    badge.hidden = !count;
    badge.textContent = count;
  }

  renderMessage(kind) {
    const colCount = this.o.columns.length + (this.o.rowActions ? 1 : 0);
    const messages = {
      loading: `<div class="state-box"><span class="spinner" role="status" aria-label="Loading"></span><span>Loading...</span></div>`,
      error: `<div class="state-box"><span class="state-icon">${icons.alertCircle}</span><strong>We couldn't load this list</strong>
        <span>${esc(this.state.error?.message || "")}</span><button type="button" class="btn btn-light btn-sm" data-retry>Try again</button></div>`,
      "no-results": `<div class="state-box"><span class="state-icon">${icons.search}</span><strong>No results found</strong>
        <span>Try a different search or clear the filters.</span><button type="button" class="btn btn-light btn-sm" data-clear>Clear search and filters</button></div>`,
      empty: `<div class="state-box"><span class="state-icon">${icons.inbox}</span><strong>Nothing here yet</strong>
        <span>${esc(this.o.emptyText || "Add your first record to get started.")}</span></div>`,
    };
    this.body.innerHTML = `<tr><td class="cell-state" colspan="${colCount}">${messages[kind]}</td></tr>`;
    this.body.querySelector("[data-retry]")?.addEventListener("click", () => this.load());
    this.body.querySelector("[data-clear]")?.addEventListener("click", () => this.clearAll());
    if (kind !== "loading") { this.countEl.textContent = kind === "no-results" ? "Showing 0 of 0 results" : ""; }
    if (kind === "no-results" || kind === "empty") this.pagerEl.innerHTML = "";
  }

  renderPager({ page, pages }) {
    const numbers = pageList(page, pages).map((p) => p === "gap"
      ? `<span class="page-gap" aria-hidden="true">···</span>`
      : `<button type="button" class="page-btn" data-page="${p}" ${p === page ? 'aria-current="page"' : ""} aria-label="Page ${p}">${p}</button>`).join("");
    this.pagerEl.innerHTML = `
      <button type="button" class="page-nav page-nav--prev" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>${icons.chevronLeft} Previous</button>
      ${numbers}
      <button type="button" class="page-nav page-nav--next" data-page="${page + 1}" ${page >= pages ? "disabled" : ""}>Next ${icons.chevronRight}</button>`;
  }

  /* ---------------------------------------------------------------- public actions */
  setSearch(value) {
    this.state.q = value.trim();
    this.state.page = 1;
    this.searchInput.value = value;
    if (this.headerSearch) this.headerSearch.value = value;
    return this.load();
  }
  goToPage(page) { this.state.page = page; return this.load(); }
  goToLast() { this.state.page = 99999; }          // the server clamps this to the real last page
  setFixedParams(params) { this.fixedParams = params; this.state.page = 1; return this.load(); }
  setFilters(filters) { this.state.filters = filters; this.state.page = 1; return this.load(); }
  clearAll() { this.state.q = ""; this.state.filters = {}; this.searchInput.value = ""; if (this.headerSearch) this.headerSearch.value = ""; this.state.page = 1; return this.load(); }

  async export() {
    try {
      const total = this.state.data ? this.state.data.total : 0;
      const name = await downloadFile(`${this.o.endpoint}/export`, this.params(false), "export.csv");
      toast(`Exported ${total} ${total === 1 ? "record" : "records"} to ${name}`, "export");
    } catch (error) {
      toast(error.message, "error");
    }
  }

  /* ---------------------------------------------------------------- filter popover */
  openFilters() {
    const defs = this.o.filters || [];
    const current = this.state.filters;
    const form = document.createElement("form");
    form.className = "filter-panel";
    const optionsOf = (def) => (typeof def.options === "function" ? def.options() : def.options) || [];
    form.innerHTML = `<h3>Filters</h3>` + defs.map((def) => {
      if (def.type === "range") {
        const [a, b] = def.names;
        return `<div class="field"><span class="field-label">${esc(def.label)}</span><div class="range-row">
          <input type="number" min="0" max="120" name="${a}" placeholder="Min" value="${esc(current[a] ?? "")}" aria-label="${esc(def.label)} minimum">
          <input type="number" min="0" max="120" name="${b}" placeholder="Max" value="${esc(current[b] ?? "")}" aria-label="${esc(def.label)} maximum"></div></div>`;
      }
      if (def.type === "date") {
        return `<div class="field"><label>${esc(def.label)}<input type="date" name="${def.name}" value="${esc(current[def.name] ?? "")}"></label></div>`;
      }
      const options = [{ value: "", label: "All" }, ...optionsOf(def).map((o) => (typeof o === "string" ? { value: o, label: o } : o))];
      return `<div class="field"><label>${esc(def.label)}<select name="${def.name}">${options.map((o) =>
        `<option value="${esc(o.value)}" ${String(current[def.name] ?? "") === String(o.value) ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select></label></div>`;
    }).join("") + `<div class="filter-actions">
      <button type="button" class="btn btn-light btn-sm" data-reset>Reset Filters</button>
      <button type="submit" class="btn btn-primary btn-sm">Apply Filters</button></div>`;

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const next = {};
      new FormData(form).forEach((value, key) => { if (String(value).trim() !== "") next[key] = String(value).trim(); });
      if (next.age_min && next.age_max && Number(next.age_min) > Number(next.age_max)) {
        toast("The minimum age cannot be higher than the maximum age.", "warning");
        return;
      }
      closePopover();
      this.setFilters(next);
    });
    form.querySelector("[data-reset]").addEventListener("click", () => { closePopover(); this.setFilters({}); });
    openPopover(this.filterButton, form, { align: "right" });
    hydrateIcons(form);
  }
}
