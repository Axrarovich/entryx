import { createId, currency } from "../utils.js";
import { closeModal, confirmAction, escapeHtml, openModal, showAlert } from "../components/modal.js";
import { saveState } from "../data.js";

const icons = {
  edit: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>`,
  delete: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>`,
};

export function renderPositionsSection(state) {
  const rows = state.positions.map((position) => row(position)).join("");

  return `
    <section class="panel">
      <div class="panel-head">
        <h2 class="panel-title">Lavozimlar</h2>
        <button class="button" type="button" data-add-position>Yangi lavozim</button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Lavozimlar</th>
              <th>1 kunlik pul</th>
              <th>Ish vaqti</th>
              <th>Amallar</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
  `;
}

export function bindPositionsSection(root, state, ui, render) {
  root.querySelector("[data-add-position]").addEventListener("click", () => {
    openPositionModal(state, null, render);
  });

  root.querySelectorAll("[data-edit-position]").forEach((button) => {
    button.addEventListener("click", () => {
      const position = state.positions.find((item) => item.id === button.dataset.editPosition);
      openPositionModal(state, position, render);
    });
  });

  root.querySelectorAll("[data-delete-position]").forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.deletePosition;
      const position = state.positions.find(p => p.id === id);
      const used = state.employees.some((employee) => employee.positionId === id);

      if (used) {
        showAlert("Xatolik", "Bu lavozimga xodim biriktirilgan. Avval xodim lavozimini o'zgartiring.");
        return;
      }

      confirmAction({
        title: "Lavozimni o'chirish",
        message: `Haqiqatan ham "${position.name}" lavozimini o'chirmoqchimisiz?`,
        onConfirm: () => {
          state.positions = state.positions.filter((p) => p.id !== id);
          saveState(state);
          render();
        }
      });
    });
  });
}

function row(position) {
  return `
    <tr>
      <td><strong>${escapeHtml(position.name)}</strong></td>
      <td>${currency(position.dayRate)}</td>
      <td>${position.startTime} - ${position.endTime}</td>
      <td>
        <span class="row-actions">
          <button class="icon-button" type="button" data-edit-position="${position.id}" title="Tahrirlash">${icons.edit}</button>
          <button class="icon-button delete" type="button" data-delete-position="${position.id}" title="O'chirish">${icons.delete}</button>
        </span>
      </td>
    </tr>
  `;
}

function openPositionModal(state, position, render) {
  const isEdit = Boolean(position);
  const body = `
    <form data-position-form>
      <div class="form-grid">
        <label class="field">
          <span>Lavozim nomi</span>
          <input name="name" value="${escapeHtml(position?.name || "")}" required />
        </label>
        <label class="field">
          <span>1 kun uchun pul</span>
          <input name="dayRate" type="number" min="0" step="1000" value="${position?.dayRate || ""}" required />
        </label>
        <label class="field">
          <span>Ish boshlanishi</span>
          <input name="startTime" type="time" value="${position?.startTime || "08:00"}" required />
        </label>
        <label class="field">
          <span>Ish tugashi</span>
          <input name="endTime" type="time" value="${position?.endTime || "17:00"}" required />
        </label>
      </div>
      <div class="form-actions">
        <button class="button secondary" type="button" data-modal-close>Bekor qilish</button>
        <button class="button" type="submit">Saqlash</button>
      </div>
    </form>
  `;

  const dialog = openModal(isEdit ? "Lavozimni tahrirlash" : "Yangi lavozim", body);
  dialog.querySelector("[data-position-form]").addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const payload = {
      id: position?.id || createId("pos"),
      name: String(data.get("name")).trim(),
      dayRate: Number(data.get("dayRate")),
      startTime: String(data.get("startTime")),
      endTime: String(data.get("endTime")),
    };

    if (isEdit) {
      state.positions = state.positions.map((item) => (item.id === position.id ? payload : item));
    } else {
      state.positions.push(payload);
    }

    saveState(state);
    closeModal();
    render();
  });
}
