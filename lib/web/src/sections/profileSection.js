import { saveState } from "../data.js";
import { escapeHtml } from "../components/modal.js";

export function renderProfileSection(state) {
  const initials = state.manager.name ? state.manager.name.charAt(0).toUpperCase() : "A";

  return `
    <div class="profile-container">
      <section class="panel profile-panel">
        <div class="panel-head">
          <h2 class="panel-title">Profil sozlamalari</h2>
        </div>
        <div class="panel-body">
          <div class="profile-header-brief">
            <div class="profile-avatar-large">${initials}</div>
            <div class="profile-info-meta">
              <h3>${escapeHtml(state.manager.name)}</h3>
              <p>Tizim administratori</p>
            </div>
          </div>

          <form data-profile-form class="modern-form">
            <div class="form-section">
              <h4 class="form-section-subtitle">Asosiy ma'lumotlar</h4>
              <div class="form-grid">
                <div class="field">
                  <label for="prof-name">F.I.SH (Ism)</label>
                  <div class="input-with-icon">
                    <span class="input-icon">📝</span>
                    <input id="prof-name" name="name" value="${escapeHtml(state.manager.name)}" required placeholder="Ismingizni kiriting" />
                  </div>
                </div>
              </div>
            </div>

            <div class="form-section">
              <h4 class="form-section-subtitle">Kirish ma'lumotlari</h4>
              <div class="form-grid">
                <div class="field">
                  <label for="prof-login">Login</label>
                  <div class="input-with-icon">
                    <span class="input-icon">👤</span>
                    <input id="prof-login" name="login" value="${escapeHtml(state.manager.login)}" required placeholder="Loginni kiriting" />
                  </div>
                </div>
                <div class="field">
                  <label for="prof-pass">Parol</label>
                  <div class="input-with-icon">
                    <span class="input-icon">🔒</span>
                    <input id="prof-pass" name="password" type="text" value="${escapeHtml(state.manager.password)}" required placeholder="Parolni kiriting" />
                  </div>
                </div>
              </div>
            </div>

            <div class="form-actions profile-actions">
              <button class="button primary-gradient" type="submit">
                <span class="btn-icon">💾</span>
                O'zgarishlarni saqlash
              </button>
            </div>
            
            <div id="profile-status-msg" class="message-container" data-profile-message></div>
          </form>
        </div>
      </section>
      
      <div class="profile-helper-cards">
        <div class="helper-card">
          <div class="helper-icon">🛡️</div>
          <h4>Xavfsizlik</h4>
          <p>Hisobingiz xavfsizligini ta'minlash uchun kuchli va takrorlanmas paroldan foydalaning.</p>
        </div>
        <div class="helper-card">
          <div class="helper-icon">📱</div>
          <h4>Mobil kirish</h4>
          <p>Ushbu login va parol orqali mobil ilovaga ham kirishingiz mumkin.</p>
        </div>
      </div>
    </div>
  `;
}

export function bindProfileSection(root, state, ui, render) {
  const form = root.querySelector("[data-profile-form]");
  const message = root.querySelector("[data-profile-message]");
  const submitBtn = form.querySelector('button[type="submit"]');

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    
    state.manager.name = String(data.get("name")).trim();
    state.manager.login = String(data.get("login")).trim();
    state.manager.password = String(data.get("password")).trim();
    saveState(state);

    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span>✅</span> Saqlandi`;
    submitBtn.classList.add("success-state");

    message.innerHTML = `
      <div class="alert-info success">
        <span>✅</span> Ma'lumotlar muvaffaqiyatli yangilandi.
      </div>
    `;

    setTimeout(() => {
      render();
    }, 1500);
  });
}
