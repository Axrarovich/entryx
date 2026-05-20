export function openModal(title, body, options = {}) {
  const root = document.getElementById("modal-root");
  root.innerHTML = `
    <div class="modal-backdrop" data-modal-close>
      <section class="modal-dialog ${options.variant || ""}" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <header class="modal-head">
          <h2>${escapeHtml(title)}</h2>
          <button class="icon-button" type="button" data-modal-close aria-label="Yopish">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </header>
        <div class="modal-body">${body}</div>
      </section>
    </div>
  `;

  root.querySelectorAll("[data-modal-close]").forEach((element) => {
    element.addEventListener("click", (event) => {
      if (event.target === element || event.currentTarget.matches("button")) {
        closeModal();
      }
    });
  });

  if (options.afterOpen) options.afterOpen(root.querySelector(".modal-dialog"));
  return root.querySelector(".modal-dialog");
}

export function closeModal() {
  const root = document.getElementById("modal-root");
  root.innerHTML = "";
}

/**
 * @param {{ title: string, message: string, confirmText?: string, cancelText?: string, onConfirm: () => void }} params
 */
export function confirmAction({ title, message, confirmText = "Ha, o'chirish", cancelText = "Bekor qilish", onConfirm }) {
  const body = `
    <div class="confirm-content">
      <p>${escapeHtml(message)}</p>
    </div>
    <div class="sticky-footer">
      <button class="button secondary" type="button" data-modal-close>${escapeHtml(cancelText)}</button>
      <button class="button danger" type="button" data-confirm-btn>${escapeHtml(confirmText)}</button>
    </div>
  `;

  const dialog = openModal(title, body, { variant: "modal-confirm" });
  dialog.querySelector("[data-confirm-btn]").addEventListener("click", () => {
    onConfirm();
    closeModal();
  });
}

/**
 * @param {string} title
 * @param {string} message
 */
export function showAlert(title, message) {
  const body = `
    <div class="confirm-content">
      <p>${escapeHtml(message)}</p>
    </div>
    <div class="sticky-footer">
      <button class="button" type="button" data-modal-close>Tushunarli</button>
    </div>
  `;

  openModal(title, body, { variant: "modal-confirm" });
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
