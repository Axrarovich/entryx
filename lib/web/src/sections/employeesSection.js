import { closeModal, confirmAction, escapeHtml, openModal } from "../components/modal.js";
import { filterEmployees, getPosition, saveState, scheduleFor } from "../data.js";
import { createId, formatPhone, fullName, todayKey, validateEmployeePhoto, yesterdayKey } from "../utils.js";

const icons = {
  edit: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>`,
  delete: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>`,
  camera: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
};

export function renderEmployeesSection(state, ui) {
  const rows = filterEmployees(state, ui.search).map((employee) => row(state, employee)).join("");

  return `
    <section class="panel">
      <div class="panel-head">
        <h2 class="panel-title">Xodimlar</h2>
        <button class="button" type="button" data-add-employee>Yangi xodim</button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Xodimlar</th>
              <th>Ish joyi</th>
              <th>Lavozim</th>
              <th>Telefonlar</th>
              <th>Ish vaqti</th>
              <th>Login</th>
              <th>Parol</th>
              <th>Status</th>
              <th>Amallar</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
  `;
}

export function bindEmployeesSection(root, state, ui, render) {
  root.querySelector("[data-add-employee]").addEventListener("click", () => {
    openEmployeeModal(state, null, render);
  });

  root.querySelectorAll("[data-edit-employee]").forEach((button) => {
    button.addEventListener("click", () => {
      const employee = state.employees.find((item) => item.id === button.dataset.editEmployee);
      openEmployeeModal(state, employee, render);
    });
  });

  root.querySelectorAll("[data-delete-employee]").forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.deleteEmployee;
      const employee = state.employees.find(e => e.id === id);
      
      confirmAction({
        title: "Xodimni o'chirish",
        message: `Haqiqatan ham ${fullName(employee)}ni o'chirmoqchimisiz?`,
        onConfirm: () => {
          state.employees = state.employees.filter((e) => e.id !== id);
          state.attendance = state.attendance.filter((record) => record.employeeId !== id);
          saveState(state);
          render();
        }
      });
    });
  });
}

function row(state, employee) {
  const position = getPosition(state, employee.positionId);
  const workplace = state.workplaces?.find(w => w.id === employee.workplaceId);
  const schedule = scheduleFor(employee, position);
  const phones = [employee.phone1, employee.phone2]
    .filter((p) => p && p !== "998")
    .map(formatPhone)
    .join(" / ");

  return `
    <tr>
      <td>
        <div class="employee-cell">
          <img class="avatar" src="${employee.photo}" alt="${escapeHtml(fullName(employee))}" />
          <div>
            <strong>${escapeHtml(fullName(employee))}</strong>
          </div>
        </div>
      </td>
      <td>${escapeHtml(workplace?.name || "-")}</td>
      <td>${escapeHtml(position?.name || "-")}</td>
      <td>${escapeHtml(phones)}</td>
      <td>${schedule.startTime} - ${schedule.endTime}</td>
      <td>${escapeHtml(employee.login)}</td>
      <td>${escapeHtml(employee.password)}</td>
      <td><span class="status-pill ${employee.status}">${employee.status === "active" ? "Faol" : "Faol emas"}</span></td>
      <td>
        <span class="row-actions">
          <button class="icon-button" type="button" data-edit-employee="${employee.id}" title="Tahrirlash">${icons.edit}</button>
          <button class="icon-button delete" type="button" data-delete-employee="${employee.id}" title="O'chirish">${icons.delete}</button>
        </span>
      </td>
    </tr>
  `;
}

function openEmployeeModal(state, employee, render) {
  const isEdit = Boolean(employee);
  const positionOptions = state.positions
    .map((position) => `<option value="${position.id}" ${position.id === employee?.positionId ? "selected" : ""}>${escapeHtml(position.name)}</option>`)
    .join("");

  const workplaceOptions = (state.workplaces || [])
    .map((wp) => `<option value="${wp.id}" ${wp.id === employee?.workplaceId ? "selected" : ""}>${escapeHtml(wp.name)}</option>`)
    .join("");

  const body = `
    <form data-employee-form style="display: contents;">
      <div class="modal-body">
        <div class="photo-upload-zone">
          <div class="photo-wrapper">
            <img class="photo-preview-big" data-photo-preview src="${employee?.photo || ""}" alt="" />
            <label class="photo-edit-label">
              <input name="photo" type="file" accept="image/*" class="sr-only" ${isEdit ? "" : "required"} />
              ${icons.camera}
            </label>
          </div>
          <span class="field-hint" data-photo-message>${isEdit ? "Rasm o'zgartirish uchun bosing" : "Surat yuklash majburiy"}</span>
        </div>

        <div class="form-section">
          <h3 class="section-title">Asosiy ma'lumotlar</h3>
          <div class="form-grid">
            <label class="field">
              <span>Ismi</span>
              <input name="firstName" value="${escapeHtml(employee?.firstName || "")}" placeholder="Ism" required />
            </label>
            <label class="field">
              <span>Familiyasi</span>
              <input name="lastName" value="${escapeHtml(employee?.lastName || "")}" placeholder="Familiya" />
            </label>
            <label class="field">
              <span>Ish joyi</span>
              <select name="workplaceId" required>
                <option value="">Tanlang</option>
                ${workplaceOptions}
              </select>
            </label>
            <label class="field">
              <span>Lavozim</span>
              <select name="positionId" required>
                <option value="">Tanlang</option>
                ${positionOptions}
              </select>
            </label>
            <label class="field">
              <span>Status</span>
              <select name="status">
                <option value="active" ${employee?.status !== "inactive" ? "selected" : ""}>Faol</option>
                <option value="inactive" ${employee?.status === "inactive" ? "selected" : ""}>Faol emas</option>
              </select>
            </label>
          </div>
        </div>

        <div class="form-section">
          <h3 class="section-title">Aloqa va Kirish</h3>
          <div class="form-grid">
            <label class="field">
              <span>Telefon raqam 1</span>
              <input name="phone1" value="${formatPhone(employee?.phone1 || "")}" placeholder="+998" required maxlength="17" />
            </label>
            <label class="field">
              <span>Telefon raqam 2</span>
              <input name="phone2" value="${formatPhone(employee?.phone2 || "")}" placeholder="+998" maxlength="17" />
            </label>
            <label class="field">
              <span>Login</span>
              <input name="login" value="${escapeHtml(employee?.login || "")}" placeholder="Login" required />
            </label>
            <label class="field">
              <span>Parol</span>
              <input name="password" value="${escapeHtml(employee?.password || "")}" placeholder="••••••••" required />
            </label>
          </div>
        </div>

        <div class="form-section">
          <h3 class="section-title">Ish grafigi</h3>
          <div class="form-grid">
            <label class="field">
              <span>Ish boshlanishi (ixtiyoriy)</span>
              <input name="customStartTime" type="time" value="${employee?.customStartTime || ""}" />
            </label>
            <label class="field">
              <span>Ish tugashi (ixtiyoriy)</span>
              <input name="customEndTime" type="time" value="${employee?.customEndTime || ""}" />
            </label>
          </div>
        </div>
      </div>

      <div class="form-error" data-form-error></div>

      <div class="sticky-footer">
        <button class="button secondary" type="button" data-modal-close>Bekor qilish</button>
        <button class="button" type="submit">Saqlash</button>
      </div>
    </form>
  `;

  const dialog = openModal(isEdit ? "Xodimni tahrirlash" : "Yangi xodim", body);
  const form = dialog.querySelector("[data-employee-form]");
  const fileInput = form.elements.photo;
  const preview = dialog.querySelector("[data-photo-preview]");
  const message = dialog.querySelector("[data-photo-message]");
  const errorBox = dialog.querySelector("[data-form-error]");
  let nextPhoto = employee?.photo || "";

  // Xatolikni formaning o'zida ko'rsatadi — modal yopilmaydi, maydonlar saqlanadi
  const showFormError = (text, input) => {
    errorBox.textContent = text;
    errorBox.classList.add("is-visible");
    errorBox.scrollIntoView({ block: "nearest", behavior: "smooth" });
    input?.focus();
  };
  const clearFormError = () => {
    errorBox.textContent = "";
    errorBox.classList.remove("is-visible");
  };
  form.addEventListener("input", clearFormError);

  [form.elements.phone1, form.elements.phone2].forEach((input) => {
    input.addEventListener("input", (e) => {
      const cursor = e.target.selectionStart;
      const oldLen = e.target.value.length;
      e.target.value = formatPhone(e.target.value);
      const newLen = e.target.value.length;
      e.target.setSelectionRange(cursor + (newLen - oldLen), cursor + (newLen - oldLen));
    });
  });

  fileInput.addEventListener("change", async () => {
    message.textContent = "";
    if (!fileInput.files.length) return;

    try {
      nextPhoto = await validateEmployeePhoto(fileInput.files[0]);
      preview.src = nextPhoto;
      message.textContent = "Rasm yangilandi.";
    } catch (error) {
      fileInput.value = "";
      nextPhoto = employee?.photo || "";
      preview.src = nextPhoto;
      message.textContent = error.message;
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!nextPhoto) {
      message.textContent = "Rasm majburiy.";
      message.style.color = "var(--red)";
      return;
    }

    const phone1Value = form.elements.phone1.value.replace(/\D/g, "");
    let phone2Value = form.elements.phone2.value.replace(/\D/g, "");

    if (phone2Value === "998") {
      phone2Value = "";
    }

    if (phone1Value.length !== 12) {
      showFormError("Telefon raqam 1 noto'g'ri kiritilgan.", form.elements.phone1);
      return;
    }

    if (phone2Value.length > 0 && phone2Value.length !== 12) {
      showFormError("Telefon raqam 2 noto'g'ri kiritilgan.", form.elements.phone2);
      return;
    }

    // Login yagona (unique) bo'lishi kerak — bazada UNIQUE, oldindan tekshiramiz
    const loginValue = String(form.elements.login.value).trim();
    const duplicate = state.employees.find(
      (item) => item.id !== employee?.id && item.login.toLowerCase() === loginValue.toLowerCase()
    );
    if (duplicate) {
      showFormError(
        `"${loginValue}" logini ${fullName(duplicate)}da mavjud. Boshqa login kiriting.`,
        form.elements.login
      );
      return;
    }
    if (loginValue.toLowerCase() === String(state.manager.login || "").toLowerCase()) {
      showFormError("Bu login boshliq hisobiga tegishli. Boshqa login kiriting.", form.elements.login);
      return;
    }

    const data = new FormData(form);
    const previousStatus = employee?.status || "active";
    const nextStatus = String(data.get("status"));
    const payload = {
      id: employee?.id || createId("emp"),
      firstName: String(data.get("firstName")).trim(),
      lastName: String(data.get("lastName")).trim(),
      positionId: String(data.get("positionId")),
      workplaceId: String(data.get("workplaceId")),
      phone1: phone1Value,
      phone2: phone2Value,
      login: String(data.get("login")).trim(),
      password: String(data.get("password")).trim(),
      status: nextStatus,
      customStartTime: String(data.get("customStartTime")),
      customEndTime: String(data.get("customEndTime")),
      photo: nextPhoto,
      location: employee?.location || { x: 50, y: 50, label: "Yangi manzil" },
      inactiveFrom: employee?.inactiveFrom || "",
      inactivePeriods: employee?.inactivePeriods || [],
    };

    if (previousStatus !== nextStatus) {
      if (nextStatus === "inactive") {
        payload.inactiveFrom = todayKey();
      } else {
        if (employee?.inactiveFrom) {
          payload.inactivePeriods = [
            ...(employee.inactivePeriods || []),
            { from: employee.inactiveFrom, to: yesterdayKey() },
          ];
        }
        payload.inactiveFrom = "";
      }
    }

    if (isEdit) {
      state.employees = state.employees.map((item) => (item.id === employee.id ? payload : item));
    } else {
      state.employees.push(payload);
    }

    saveState(state);
    closeModal();
    render();
  });
}
