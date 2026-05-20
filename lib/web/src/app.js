import { APP_NAME } from "./config.js";
import { loadState, saveState } from "./data.js";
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

  bindShell();
  restoreSearchFocus();

  if (ui.page === "employees") {
    bindEmployeesPage(app, state, ui, render);
  }
}

function renderLogin() {
  return `
    <main class="login-page">
      <section class="login-panel">
        <div class="brand">
          <span class="brand-mark">EX</span>
          <span>${APP_NAME}</span>
        </div>
        <h1>Boshliq login</h1>
        <p>EntryX web paneli</p>
        <form data-login-form>
          <label class="field">
            <span>Login</span>
            <input name="login" value="${escapeHtml(state.manager.login)}" required autocomplete="username" />
          </label>
          <label class="field">
            <span>Parol</span>
            <input name="password" type="password" value="${escapeHtml(state.manager.password)}" required autocomplete="current-password" />
          </label>
          <div class="form-actions">
            <button class="button" type="submit">Kirish</button>
          </div>
          <div class="field-hint" data-login-message></div>
        </form>
      </section>
    </main>
  `;
}

function bindLogin() {
  const form = app.querySelector("[data-login-form]");
  const message = app.querySelector("[data-login-message]");

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const login = String(data.get("login")).trim();
    const password = String(data.get("password")).trim();

    if (login !== state.manager.login || password !== state.manager.password) {
      message.textContent = "Login yoki parol noto'g'ri.";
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

  const menuToggle = app.querySelector("[data-menu-toggle]");
  if (menuToggle) {
    menuToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      ui.menuOpen = !ui.menuOpen;
      ui.pageMenuOpen = false;
      render();
    });
  }

  const pageMenuToggle = app.querySelector("[data-page-menu-toggle]");
  if (pageMenuToggle) {
    pageMenuToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      ui.pageMenuOpen = !ui.pageMenuOpen;
      ui.menuOpen = false;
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

render();
