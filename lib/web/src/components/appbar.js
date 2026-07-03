import { APP_NAME } from "../config.js";
import { getPosition } from "../data.js";
import { escapeHtml } from "./modal.js";

export function renderAppbar(state, ui) {
  const logoSrc = "/assets/logo-light.jpg";
  const initial = (state.manager.name || "").trim().charAt(0).toUpperCase() || "A";
  const requests = state.faceRequests || [];
  const requestCount = requests.length;

  // Bell dropdown ichidagi bildirishnomalar ro'yxati (kichik ko'rinish).
  // 'geo' — xodim ish payti hudud radiusidan chiqib ketgan ogohlantirish.
  // 'net' — xodim "Keldi" holatida, lekin telefonidan GPS kelmay qolgan
  // (internet yoki GPS o'chirilgan bo'lishi mumkin).
  const bellItems = requestCount
    ? requests
        .map((request) => {
          const employee = state.employees.find((item) => item.id === request.employeeId);
          if (!employee) return "";
          const name = `${employee.firstName} ${employee.lastName || ""}`.trim();
          const isGeo = request.type === "geo";
          const isNet = request.type === "net";
          const isIn = request.type === "in";
          const position = getPosition(state, employee.positionId);
          const info = isGeo || isNet
            ? escapeHtml(position?.name || "Lavozim belgilanmagan")
            : "FaceID aniqlanmadi";
          const badge = isNet
            ? `<span class="bell-item-type is-net">Aloqa uzildi</span>`
            : isGeo
              ? `<span class="bell-item-type is-geo">Hududda emas</span>`
              : `<span class="bell-item-type ${isIn ? "is-in" : "is-out"}">${isIn ? "Kelgan" : "Ketgan"}</span>`;
          return `
            <button type="button" class="bell-item" data-bell-request="${request.id}">
              <img class="bell-item-avatar" src="${employee.photo || ""}" alt="" />
              <div class="bell-item-info">
                <strong>${escapeHtml(name)}</strong>
                <span>${info}</span>
              </div>
              <div class="bell-item-meta">
                ${badge}
                <span>${escapeHtml(request.time)}</span>
              </div>
            </button>
          `;
        })
        .join("")
    : `<div class="bell-empty">Hozircha bildirishnomalar yo'q</div>`;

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
        <span class="brand-logo" style="background-image:url('${logoSrc}')" role="img" aria-label="EntryX"></span>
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

        <div class="bell-container">
          <button type="button" class="bell-button ${requestCount ? "has-requests" : ""}" data-bell title="Bildirishnomalar">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
            ${requestCount ? `<span class="bell-badge">${requestCount > 99 ? "99+" : requestCount}</span>` : ""}
          </button>

          <div class="bell-dropdown">
            <div class="bell-dropdown-head">
              <strong>Bildirishnomalar</strong>
              ${requestCount ? `<span class="bell-dropdown-count">${requestCount}</span>` : ""}
            </div>
            <div class="bell-dropdown-list">${bellItems}</div>
          </div>
        </div>

        <div class="user-menu-container">
          <button class="user-chip" type="button" data-menu-toggle title="${escapeHtml(state.manager.name)}">
            <span>${escapeHtml(initial)}</span>
            <strong>${escapeHtml(state.manager.name)}</strong>
          </button>

          <div class="user-dropdown">
            <div class="dropdown-header">
              <span class="user-avatar">${escapeHtml(initial)}</span>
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
