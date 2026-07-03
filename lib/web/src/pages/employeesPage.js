import { renderControlSection, bindControlSection } from "../sections/controlSection.js";
import { renderEmployeesSection, bindEmployeesSection } from "../sections/employeesSection.js";
import { renderInfoPanel, bindInfoPanel } from "../sections/infoPanel.js";
import { renderMapSection, bindMapSection } from "../sections/mapSection.js";
import { renderMonitoringSection, bindMonitoringSection } from "../sections/monitoringSection.js";
import { renderPositionsSection, bindPositionsSection } from "../sections/positionsSection.js";
import { renderRequestsSection, bindRequestsSection } from "../sections/requestsSection.js";
import { renderProfileSection, bindProfileSection } from "../sections/profileSection.js";
import { renderWorkplacesSection, bindWorkplacesSection } from "../sections/workplacesSection.js";
import { saveState } from "../data.js";
import { todayKey } from "../utils.js";

const icons = {
  info: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,
  profile: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  map: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>`,
  monitoring: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`,
  requests: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`,
  workplaces: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M9 8h1"/><path d="M9 12h1"/><path d="M9 16h1"/><path d="M14 8h1"/><path d="M14 12h1"/><path d="M14 16h1"/><path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16"/></svg>`,
  positions: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="7" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`,
  employees: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  control: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/></svg>`,
};

export const sections = [
  { id: "info", label: "Infopanel" },
  { id: "profile", label: "Profil" },
  { id: "map", label: "Xarita" },
  { id: "monitoring", label: "Monitoring" },
  { id: "requests", label: "Bildirishnomalar" },
  { id: "workplaces", label: "Ish joylari" },
  { id: "positions", label: "Lavozimlar" },
  { id: "employees", label: "Xodimlar" },
  { id: "control", label: "Nazorat" },
];

const renderers = {
  info: renderInfoPanel,
  profile: renderProfileSection,
  map: renderMapSection,
  monitoring: renderMonitoringSection,
  requests: renderRequestsSection,
  workplaces: renderWorkplacesSection,
  positions: renderPositionsSection,
  employees: renderEmployeesSection,
  control: renderControlSection,
};

const binders = {
  info: bindInfoPanel,
  profile: bindProfileSection,
  map: bindMapSection,
  monitoring: bindMonitoringSection,
  requests: bindRequestsSection,
  workplaces: bindWorkplacesSection,
  positions: bindPositionsSection,
  employees: bindEmployeesSection,
  control: bindControlSection,
};

export function renderEmployeesPage(state, ui) {
  const activeSection = ui.section || "info";
  const currentSection = sections.find((s) => s.id === activeSection);
  const tabs = sections
    .map((section) => `
      <button type="button" data-section="${section.id}" class="sidebar-item ${activeSection === section.id ? "is-active" : ""}">
        ${icons[section.id]}
        <span>${section.label}</span>
      </button>
    `)
    .join("");

  const headerActions = activeSection === "info" ? `
    <div class="header-toolbar">
      <label class="compact-field">
        <span>Sana:</span>
        <input type="date" data-info-date value="${state.infoDate || todayKey()}" max="${todayKey()}" />
      </label>
    </div>
  ` : "";

  return `
    <div class="page-with-sidebar">
      <aside class="page-sidebar">
        <nav class="sidebar-nav" aria-label="Xodimlar bo'limlari">
          ${tabs}
        </nav>
      </aside>
      <main class="page-content">
        <div class="page-head">
          <h1 class="page-title">${currentSection ? currentSection.label : "Xodimlar"}</h1>
          ${headerActions}
        </div>
        <div data-section-root>${renderers[activeSection](state, ui)}</div>
      </main>
    </div>
  `;
}

export function bindEmployeesPage(root, state, ui, render) {
  root.querySelectorAll("[data-section]").forEach((button) => {
    button.addEventListener("click", () => {
      const nextSection = button.dataset.section;
      if (ui.section !== nextSection) {
        state.infoDate = undefined;
        state.monitoring = undefined;
      }
      ui.section = nextSection;
      state.section = ui.section;
      saveState(state);
      render();
    });
  });

  const binder = binders[ui.section || "info"];
  if (binder) binder(root.querySelector(".page-content"), state, ui, render);
}
