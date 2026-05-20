import { attendanceStatusFor, filterEmployees, getPosition, todayRecordFor, todayStats, saveState } from "../data.js";
import { fullName, todayKey } from "../utils.js";
import { escapeHtml, openModal } from "../components/modal.js";

export function renderInfoPanel(state, ui) {
  const selectedDate = state.infoDate || todayKey();
  const stats = todayStats(state, selectedDate);
  const rows = filterEmployees(state, ui.search).map((employee) => employeeRow(state, employee, selectedDate)).join("");

  const isToday = selectedDate === todayKey();
  const title = isToday ? "Bugungi xodimlar ro'yxati" : `${selectedDate} dagi xodimlar ro'yxati`;

  return `
    <section>
      <div class="stats-grid">
        ${statCard("Jami xodimlar", stats.total, `${stats.active} faol xodim`, "blue")}
        ${statCard("Vaqtida kelganlar", stats.onTime.length, "O'z vaqtida kelganlar", "green", "on-time")}
        ${statCard("Kech qolganlar", stats.late.length, "Kech kelganlar", "orange", "late")}
        ${statCard("Kelmaganlar", stats.absent.length, "Kelmaganlar", "red", "absent")}
      </div>

      <section class="panel">
        <div class="panel-head">
          <h2 class="panel-title">${title}</h2>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Xodimlar</th>
                <th>Lavozim</th>
                <th>Keldi</th>
                <th>Ketdi</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </section>
    </section>
  `;
}

export function bindInfoPanel(root, state, ui, render) {
  const dateInput = root.querySelector("[data-info-date]");
  if (dateInput) {
    dateInput.parentElement.addEventListener("click", (e) => {
      if (e.target !== dateInput) {
        try {
          dateInput.showPicker();
        } catch (err) {
          dateInput.focus();
        }
      }
    });

    dateInput.addEventListener("change", () => {
      state.infoDate = dateInput.value;
      saveState(state);
      render();
    });
  }

  root.querySelectorAll("[data-status-modal]").forEach((button) => {
    button.addEventListener("click", () => {
      const selectedDate = state.infoDate || todayKey();
      const stats = todayStats(state, selectedDate);
      const groups = {
        "on-time": ["Vaqtida kelganlar", stats.onTime],
        late: ["Kech qolganlar", stats.late],
        absent: ["Kelmaganlar", stats.absent],
      };
      
      const modalKey = button.dataset.statusModal;
      const [title, employees] = groups[modalKey];
      const body = employees.length
        ? `<div class="status-list">${employees.map((emp) => statusPerson(state, emp, modalKey, selectedDate)).join("")}</div>`
        : `<div class="empty-panel">Ro'yxat bo'sh</div>`;

      openModal(title, body);
    });
  });
}

function statCard(title, count, hint, tone, modalKey = "") {
  return `
    <article class="stat-card ${tone}">
      ${modalKey ? `<button class="stat-open" type="button" data-status-modal="${modalKey}" aria-label="${title}">&#8599;</button>` : ""}
      <h3>${title}</h3>
      <strong>${count}</strong>
      <p>${hint}</p>
    </article>
  `;
}

function employeeRow(state, employee, dateValue) {
  const position = getPosition(state, employee.positionId);
  const record = todayRecordFor(state, employee.id, dateValue);
  const status = attendanceStatusFor(state, employee, dateValue);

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
      <td>${escapeHtml(position?.name || "-")}</td>
      <td>${record?.checkIn || "-"}</td>
      <td>${record?.checkOut || "-"}</td>
      <td><span class="status-pill ${status.className}">${status.label}</span></td>
    </tr>
  `;
}

function statusPerson(state, employee, modalKey, dateValue) {
  const record = todayRecordFor(state, employee.id, dateValue);
  const status = attendanceStatusFor(state, employee, dateValue);

  let extra = "";
  if (modalKey === "on-time" || modalKey === "late") {
    extra = `<strong class="status-time">${record?.checkIn || "--:--"}</strong>`;
  } else if (modalKey === "absent") {
    extra = `<span class="status-pill ${status.className}">${status.label}</span>`;
  }

  return `
    <div class="status-person">
      <img class="avatar" src="${employee.photo}" alt="${escapeHtml(fullName(employee))}" />
      <strong>${escapeHtml(fullName(employee))}</strong>
      ${extra ? `<div class="status-aside">${extra}</div>` : ""}
    </div>
  `;
}
