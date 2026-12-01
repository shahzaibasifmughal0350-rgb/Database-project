/* ==========================================================================
   navigation.js - switches between the six tabs and keeps the URL hash (#patients) in sync.
   ========================================================================== */
import { toast } from "./components.js";

const TABS = ["overview", "patients", "appointments", "treatments", "billing", "reports"];
const DEFAULT_TAB = "patients";

export function initNavigation(modules) {
  const initialised = new Set();
  let current = null;

  async function showTab(tab, params = {}) {
    if (!TABS.includes(tab)) tab = DEFAULT_TAB;
    current = tab;
    document.querySelectorAll(".nav-link").forEach((link) => {
      if (link.dataset.tab === tab) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => { panel.hidden = panel.dataset.panel !== tab; });
    if (location.hash !== `#${tab}`) history.replaceState(null, "", `#${tab}`);
    try {
      const module = modules[tab];
      if (!initialised.has(tab)) { await module.init(); initialised.add(tab); }   // first visit: build the tab
      await module.show(params);                                                  // every visit: refresh its data
    } catch (error) {
      toast(error.message || "Could not open this section.", "error");
    }
  }

  document.querySelectorAll(".nav-link, .brand").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      showTab((link.dataset.tab || link.getAttribute("href").slice(1)));
    });
  });
  window.addEventListener("hashchange", () => { const tab = location.hash.slice(1); if (tab !== current) showTab(tab); });

  // other files ask for a tab switch / data refresh through these two events
  document.addEventListener("dp:navigate", (e) => showTab(e.detail.tab, e.detail.params));
  document.addEventListener("dp:data-changed", () => { if (current) modules[current].show(); });

  // Patients is the default tab
  showTab(TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : DEFAULT_TAB);
}
