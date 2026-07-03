import { APP_NAME } from "./config.js";
import { loadState, pullState, pullUpdates, saveState } from "./data.js";
import { renderAppbar } from "./components/appbar.js";
import { escapeHtml } from "./components/modal.js";
import { renderCashflowPage } from "./pages/cashflowPage.js";
import { bindEmployeesPage, renderEmployeesPage } from "./pages/employeesPage.js";

const app = document.getElementById("app");
const state = loadState();
const ui = {
  page: state.page || "employees",
  section: state.section || "info",
  search: "",
  monitoring: null,
  focusSearch: false,
  menuOpen: false,
  pageMenuOpen: false,
  bellOpen: false,
  sidebarOpen: true,
};

document.title = APP_NAME;

function render() {
  document.body.dataset.theme = state.theme || "light";

  if (!state.session) {
    app.innerHTML = renderLogin();
    bindLogin();
    return;
  }

  const page = ui.page === "cashflow" ? renderCashflowPage(state, ui) : renderEmployeesPage(state, ui);
  app.innerHTML = `
    <div class="app-shell ${ui.sidebarOpen ? "sidebar-open" : "sidebar-closed"}">
      ${renderAppbar(state, ui)}
      ${page}
    </div>
  `;

  if (ui.menuOpen) {
    app.querySelector(".user-menu-container")?.classList.add("is-open");
  }
  if (ui.pageMenuOpen) {
    app.querySelector(".page-select-container")?.classList.add("is-open");
  }
  if (ui.bellOpen) {
    app.querySelector(".bell-container")?.classList.add("is-open");
  }

  bindShell();
  restoreSearchFocus();

  if (ui.page === "employees") {
    bindEmployeesPage(app, state, ui, render);
  }
}

function renderLogin() {
  return `
    <main class="login-page">
      <div class="login-orb orb-1"></div>
      <div class="login-orb orb-2"></div>
      <div class="login-orb orb-3"></div>

      <section class="login-card">
        <div class="login-logo">
          <img class="login-logo-img" src="/assets/logo-light.jpg" alt="${APP_NAME}" />
        </div>

        <div class="login-heading">
          <h1>Xush kelibsiz</h1>
          <p>Boshqaruv paneliga kirish uchun hisobingizga kiring</p>
        </div>

        <form data-login-form class="login-form" autocomplete="on">
          <label class="login-field">
            <span class="login-label">Login</span>
            <div class="login-input">
              <svg class="login-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              <input name="login" value="${escapeHtml(state.manager.login)}" required autocomplete="username" placeholder="Loginni kiriting" />
            </div>
          </label>

          <label class="login-field">
            <span class="login-label">Parol</span>
            <div class="login-input">
              <svg class="login-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
              <input name="password" type="password" value="${escapeHtml(state.manager.password)}" required autocomplete="current-password" placeholder="Parolni kiriting" />
              <button type="button" class="login-eye" data-toggle-password aria-label="Parolni ko'rsatish">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>
              </button>
            </div>
          </label>

          <div class="login-message" data-login-message></div>

          <button class="login-submit" type="submit">
            <span>Kirish</span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
          </button>
        </form>

        <p class="login-foot">EntryX • Xodimlar davomat tizimi</p>
      </section>
    </main>
  `;
}

function bindLogin() {
  const form = app.querySelector("[data-login-form]");
  const message = app.querySelector("[data-login-message]");
  const card = app.querySelector(".login-card");

  const toggle = app.querySelector("[data-toggle-password]");
  if (toggle) {
    const passInput = form.elements.password;
    toggle.addEventListener("click", () => {
      const show = passInput.type === "password";
      passInput.type = show ? "text" : "password";
      toggle.classList.toggle("is-active", show);
    });
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const login = String(data.get("login")).trim();
    const password = String(data.get("password")).trim();

    if (login !== state.manager.login || password !== state.manager.password) {
      message.textContent = "Login yoki parol noto'g'ri.";
      message.classList.add("is-error");
      card?.classList.remove("shake");
      void card?.offsetWidth; // reflow — animatsiyani qayta ishga tushirish
      card?.classList.add("shake");
      return;
    }

    state.session = { role: "manager", loggedAt: new Date().toISOString() };
    saveState(state);
    render();
  });
}

function bindShell() {
  app.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => {
      const nextPage = button.dataset.page;
      if (ui.page !== nextPage) {
        state.infoDate = undefined;
        state.monitoring = undefined;
      }
      ui.page = nextPage;
      state.page = ui.page;
      saveState(state);
      ui.menuOpen = false;
      ui.pageMenuOpen = false;
      render();
    });
  });

  const search = app.querySelector("[data-search]");
  if (search) {
    search.addEventListener("input", () => {
      ui.search = search.value;
      ui.focusSearch = true;
      render();
    });
  }

  const sidebarToggle = app.querySelector("[data-sidebar-toggle]");
  if (sidebarToggle) {
    sidebarToggle.addEventListener("click", () => {
      ui.sidebarOpen = !ui.sidebarOpen;
      render();
    });
  }

  // Qo'ng'iroqcha — kichik dropdown ochadi (bildirishnomalar ro'yxati)
  const bell = app.querySelector("[data-bell]");
  if (bell) {
    bell.addEventListener("click", (e) => {
      e.stopPropagation();
      ui.bellOpen = !ui.bellOpen;
      ui.menuOpen = false;
      ui.pageMenuOpen = false;
      render();
    });
  }

  // Dropdown ichidagi so'rov bosilganda — Bildirishnomalar sahifasiga o'tamiz
  app.querySelectorAll("[data-bell-request]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.bellOpen = false;
      ui.page = "employees";
      ui.section = "requests";
      state.page = ui.page;
      state.section = ui.section;
      saveState(state);
      render();
    });
  });

  const menuToggle = app.querySelector("[data-menu-toggle]");
  if (menuToggle) {
    menuToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      ui.menuOpen = !ui.menuOpen;
      ui.pageMenuOpen = false;
      ui.bellOpen = false;
      render();
    });
  }

  const pageMenuToggle = app.querySelector("[data-page-menu-toggle]");
  if (pageMenuToggle) {
    pageMenuToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      ui.pageMenuOpen = !ui.pageMenuOpen;
      ui.menuOpen = false;
      ui.bellOpen = false;
      render();
    });
  }

  document.addEventListener("click", (e) => {
    let changed = false;
    if (ui.menuOpen && !e.target.closest(".user-menu-container")) {
      ui.menuOpen = false;
      changed = true;
    }
    if (ui.pageMenuOpen && !e.target.closest(".page-select-container")) {
      ui.pageMenuOpen = false;
      changed = true;
    }
    if (ui.bellOpen && !e.target.closest(".bell-container")) {
      ui.bellOpen = false;
      changed = true;
    }
    if (changed) render();
  }, { once: true });

  app.querySelectorAll("[data-theme-set]").forEach((button) => {
    button.addEventListener("click", () => {
      state.theme = button.dataset.themeSet;
      ui.menuOpen = false;
      saveState(state);
      render();
    });
  });

  const logoutBtn = app.querySelector("[data-logout]");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      state.session = null;
      ui.menuOpen = false;
      saveState(state);
      render();
    });
  }
}

function restoreSearchFocus() {
  if (!ui.focusSearch) return;

  const search = app.querySelector("[data-search]");
  if (!search) return;

  search.focus();
  search.setSelectionRange(search.value.length, search.value.length);
  ui.focusSearch = false;
}

// Avval keshdan (localStorage) tez chizamiz, keyin serverdan yangilaymiz
render();
initSync();

async function initSync() {
  await pullState(state);
  render();

  // Har 4 soniyada serverdan yangilanishlarni tortamiz:
  // - attendance (mobil check-in/out)
  // - config (DB yoki boshqa joyda o'zgargan xodim/ish joyi/lavozim/profil)
  // Modal ochiq bo'lsa config tortilmaydi (boshliq tahririni buzmaslik uchun).
  setInterval(async () => {
    if (!state.session) return;

    const modalOpen = document.getElementById("modal-root")?.children.length > 0;
    const typingSearch = document.activeElement?.hasAttribute?.("data-search");

    const changed = await pullUpdates(state, { includeConfig: !modalOpen });
    if (!changed) return;

    // Modal ochiq yoki qidiruvda yozayotgan bo'lsa qayta chizmaymiz (state baribir yangilangan)
    if (modalOpen || typingSearch) return;
    render();
  }, 4000);
}
