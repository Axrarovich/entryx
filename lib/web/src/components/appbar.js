import { APP_NAME } from "../config.js";
import { escapeHtml } from "./modal.js";

export function renderAppbar(state, ui) {
  const pages = [
    ["employees", "Xodimlar"],
    ["cashflow", "Kirim chiqim"],
  ];

  const currentPageLabel = pages.find(([p]) => p === ui.page)?.[1] || "Sahifa";

  const pageItems = pages
    .map(([page, label]) => `
      <button type="button" class="page-select-item ${ui.page === page ? "is-active" : ""}" data-page="${page}">
        <div class="item-content">
          <span class="icon">❐</span>
          <span>${label}</span>
        </div>
        <span class="check">✓</span>
      </button>
    `)
    .join("");

  const menuIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="18" x2="20" y2="18"/></svg>`;
  const backIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`;

  const toggleIcon = ui.sidebarOpen ? backIcon : menuIcon;

  return `
    <header class="topbar">
      <div class="brand">
        <button type="button" class="sidebar-toggle" data-sidebar-toggle title="${ui.sidebarOpen ? "Yopish" : "Ochish"}">
          ${toggleIcon}
        </button>
        <span class="brand-mark">EX</span>
        <span>${APP_NAME}</span>
      </div>

      <div class="topbar-actions">
        <div class="page-select-container">
          <button class="page-select-button" type="button" data-page-menu-toggle>
            <span class="icon">❐</span>
            <span>${currentPageLabel}</span>
            <span class="chevron">▼</span>
          </button>
          
          <div class="page-select-dropdown">
            ${pageItems}
          </div>
        </div>

        <label class="search-field">
          <span>🔍</span>
          <input type="search" data-search value="${escapeHtml(ui.search)}" placeholder="Qidirish" />
        </label>
        
        <div class="user-menu-container">
          <button class="user-chip" type="button" data-menu-toggle title="${escapeHtml(state.manager.name)}">
            <span>B</span>
            <strong>${escapeHtml(state.manager.name)}</strong>
          </button>
          
          <div class="user-dropdown">
            <div class="dropdown-header">
              <span class="user-avatar">B</span>
              <div class="user-info">
                <strong>${escapeHtml(state.manager.name)}</strong>
                <span>Admin</span>
              </div>
            </div>
            
            <div class="dropdown-divider"></div>
            
            <div class="theme-switcher-group">
              <div class="theme-switcher">
                <button type="button" data-theme-set="light" class="${state.theme !== "dark" ? "is-active" : ""}">
                  ☀️ Yorug'
                </button>
                <button type="button" data-theme-set="dark" class="${state.theme === "dark" ? "is-active" : ""}">
                  🌙 Tun
                </button>
              </div>
            </div>
            
            <div class="dropdown-divider"></div>
            
            <button class="dropdown-item logout-item" type="button" data-logout>
              <span class="icon">⇥</span>
              <span>Chiqish</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  `;
}
