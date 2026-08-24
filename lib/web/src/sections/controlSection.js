import { API_BASE_URL } from "../config.js";
import { escapeHtml, openModal, showAlert } from "../components/modal.js";
import {
  attendanceStatusFor,
  filterEmployees,
  getPosition,
  isEmployeeActiveOn,
  pullUpdates,
  todayRecordFor,
} from "../data.js";
import { formatPhone, fullName, pad, todayKey } from "../utils.js";

// Nazorat bo'limi — xodimlar ro'yxati (amallarsiz). Xodim ustiga bosilganda
// maket telefon ochiladi: xodimning mobil ilovasidagi asosiy sahifa nusxasi.
// Boshliq shu yerdan xodim nomidan Keldi/Ketdi qila oladi — GPS ham, FaceID
// ham talab qilinmaydi (server 'admin' manbasi bilan yozadi). Xodimning
// haqiqiy telefoni sinxronda buni ko'rib, GPS kuzatuvini o'zi boshlaydi.

export function renderControlSection(state, ui) {
  const rows = filterEmployees(state, ui.search).map((employee) => row(state, employee)).join("");

  return `
    <section class="panel">
      <div class="panel-head">
        <h2 class="panel-title">Nazorat</h2>
        <span class="requests-count">Xodim nomidan Keldi/Ketdi qilish</span>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Xodimlar</th>
              <th>Ish joyi</th>
              <th>Lavozim</th>
              <th>Telefonlar</th>
              <th>Bugungi holat</th>
              <th></th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
  `;
}

export function bindControlSection(root, state, ui, render) {
  root.querySelectorAll("[data-phone-employee]").forEach((tr) => {
    tr.addEventListener("click", () => {
      const employee = state.employees.find((item) => item.id === tr.dataset.phoneEmployee);
      if (employee) openPhoneModal(state, employee, render);
    });
  });
}

function row(state, employee) {
  const position = getPosition(state, employee.positionId);
  const workplace = state.workplaces?.find((w) => w.id === employee.workplaceId);
  const status = attendanceStatusFor(state, employee);
  const phones = [employee.phone1, employee.phone2]
    .filter((p) => p && p !== "998")
    .map(formatPhone)
    .join(" / ");

  const phoneIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="3"/><line x1="12" y1="18" x2="12" y2="18"/></svg>`;

  return `
    <tr class="control-row" data-phone-employee="${employee.id}" title="Telefonni ochish">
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
      <td><span class="status-pill ${status.className}">${status.label}</span></td>
      <td class="control-open-cell"><span class="control-open">${phoneIcon}</span></td>
    </tr>
  `;
}

// ---------- Maket telefon ----------

function sortedDayLogs(state, employeeId, date) {
  const record = todayRecordFor(state, employeeId, date);
  const logs = (record?.logs || []).slice();
  logs.sort((a, b) => a.time.localeCompare(b.time));
  return logs;
}

// Mobil ilovadagi bilan bir xil mantiq: oxirgi log 'in' bo'lsa — ishda
function phoneState(state, employeeId, date) {
  const logs = sortedDayLogs(state, employeeId, date);
  const checkedIn = logs.length > 0 && logs[logs.length - 1].type === "in";
  const ins = logs.filter((l) => l.type === "in");
  const outs = logs.filter((l) => l.type === "out");
  return {
    logs,
    checkedIn,
    entryTime: ins.length ? ins[ins.length - 1].time : "--:--",
    exitTime: checkedIn ? "--:--" : outs.length ? outs[outs.length - 1].time : "--:--",
    totalTime: totalWorkTime(logs),
  };
}

function totalWorkTime(logs) {
  let total = 0;
  let entry = null;
  for (const log of logs) {
    const [h, m] = log.time.split(":").map(Number);
    const minutes = h * 60 + m;
    if (log.type === "in") {
      entry = minutes;
    } else if (log.type === "out" && entry != null) {
      total += Math.max(0, minutes - entry);
      entry = null;
    }
  }
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

// "2026-07-03" -> "03.07.2026" (telefondagi kabi)
function formatDayLabel(date) {
  const [y, m, d] = date.split("-");
  return `${d}.${m}.${y}`;
}

// Kunlik kirish/chiqish tarixi paneli — haqiqiy telefonda "Jami ish soati"
// bosilganda ochiladigan bottom-sheet nusxasi.
function historyPanelHtml(state, employee, date) {
  const logs = sortedDayLogs(state, employee.id, date);
  const inIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#009b4d" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>`;
  const outIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#e11928" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`;

  const list = logs.length
    ? logs
        .map((log) => {
          const isIn = log.type === "in";
          return `
            <div class="phone-history-item">
              <span class="phone-history-icon ${isIn ? "is-in" : "is-out"}">${isIn ? inIcon : outIcon}</span>
              <span class="phone-history-label">${isIn ? "Kirish" : "Chiqish"}</span>
              <strong class="phone-history-time">${escapeHtml(log.time)}</strong>
            </div>
          `;
        })
        .join("")
    : `<div class="phone-history-empty">Hozircha ma'lumotlar yo'q</div>`;

  return `
    <div class="phone-history-backdrop" data-phone-history-close></div>
    <div class="phone-history-sheet">
      <div class="phone-history-head">
        <strong>Kunlik tarix (${formatDayLabel(date)})</strong>
        <button type="button" class="phone-history-x" data-phone-history-close aria-label="Yopish">✕</button>
      </div>
      <div class="phone-history-list">${list}</div>
    </div>
  `;
}

function phoneBody(state, employee, date) {
  const isToday = date === todayKey();
  const info = phoneState(state, employee.id, date);
  const active = isEmployeeActiveOn(employee, todayKey());
  const firstLetter = (employee.firstName || "X").charAt(0).toUpperCase();

  const inIcon = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>`;
  const outIcon = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`;
  const timerIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M9 2h6"/></svg>`;

  // Haqiqiy telefondagi kabi: o'tgan kunlar faqat ko'rish uchun,
  // Keldi/Ketdi tugmalari faqat bugungi kunda chiqadi.
  let note;
  let action;
  if (!isToday) {
    note = "";
    action = `<div class="phone-note">O'tgan kun ma'lumotlari (faqat ko'rish uchun)</div>`;
  } else if (!active) {
    note = "";
    action = `<div class="phone-note">Xodim faol emas — davomat belgilab bo'lmaydi.</div>`;
  } else if (info.checkedIn) {
    note = `<div class="phone-admin-note">Xodim tizimga kirganda xaritada ko'rinadi</div>`;
    action = `<button type="button" class="phone-btn is-out" data-phone-action="out">Ketdi</button>`;
  } else {
    note = `<div class="phone-admin-note">Xodim tizimga kirganda xaritada ko'rinadi</div>`;
    action = `<button type="button" class="phone-btn is-in" data-phone-action="in">Keldi</button>`;
  }

  const calIcon = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;

  return `
    <div class="phone-appbar">
      <img class="phone-logo" src="/assets/logo-light.jpg" alt="" />
      <strong>EntryX</strong>
      <span class="phone-avatar">${escapeHtml(firstLetter)}</span>
    </div>
    <div class="phone-greeting">
      <div class="phone-hello">
        <strong>${escapeHtml(employee.firstName || "Xodim")} !</strong>
      </div>
      <button type="button" class="phone-date" data-phone-date-open>
        ${calIcon}<span>${formatDayLabel(date)}</span>
        <input type="date" data-phone-date value="${date}" max="${todayKey()}" tabindex="-1" />
      </button>
    </div>
    <div class="phone-cards">
      <div class="phone-card is-in">
        <span class="phone-card-icon">${inIcon}</span>
        <span class="phone-card-label">Kelgan vaqti</span>
        <strong>${escapeHtml(info.entryTime)}</strong>
      </div>
      <div class="phone-card is-out">
        <span class="phone-card-icon">${outIcon}</span>
        <span class="phone-card-label">Ketgan vaqti</span>
        <strong>${escapeHtml(info.exitTime)}</strong>
      </div>
    </div>
    <button type="button" class="phone-total" data-phone-history title="Kunlik tarix">
      <span class="phone-total-left"><span class="phone-total-icon">${timerIcon}</span> Jami ish soati</span>
      <strong>${escapeHtml(info.totalTime)}</strong>
    </button>
    <div class="phone-spacer"></div>
    ${note}
    <div class="phone-actions">${action}</div>
  `;
}

function openPhoneModal(state, employee, render) {
  // Haqiqiy telefondagi kabi: sana tanlanadi, o'tgan kunlar ham ko'riladi
  let selectedDate = todayKey();

  const body = `
    <div class="phone-wrap">
      <button type="button" class="phone-close" data-modal-close aria-label="Yopish">✕</button>
      <div class="phone-frame">
        <div class="phone-notch"></div>
        <div class="phone-screen" data-phone-screen>${phoneBody(state, employee, selectedDate)}</div>
      </div>
    </div>
  `;

  const dialog = openModal(fullName(employee), body, { variant: "modal-phone" });
  const screen = dialog.querySelector("[data-phone-screen]");
  let busy = false;
  let pickerOpenedAt = 0; // kalendar ochiq paytda avto-yangilash uni yopib qo'ymasin
  let historyPanel = null; // ochiq tarix paneli (bo'lsa avto-yangilash to'xtaydi)

  const closeHistory = () => {
    historyPanel?.remove();
    historyPanel = null;
  };

  const openHistory = () => {
    closeHistory();
    historyPanel = document.createElement("div");
    historyPanel.className = "phone-history";
    historyPanel.innerHTML = historyPanelHtml(state, employee, selectedDate);
    historyPanel.querySelectorAll("[data-phone-history-close]").forEach((el) => {
      el.addEventListener("click", closeHistory);
    });
    screen.appendChild(historyPanel);
  };

  const bindActions = () => {
    screen.querySelector("[data-phone-history]")?.addEventListener("click", openHistory);

    const dateInput = screen.querySelector("[data-phone-date]");
    dateInput?.addEventListener("change", () => {
      selectedDate = dateInput.value || todayKey();
      pickerOpenedAt = 0;
      refresh();
    });

    // Chipning istalgan joyiga bosilganda kalendar ochiladi (telefondagi kabi)
    screen.querySelector("[data-phone-date-open]")?.addEventListener("click", () => {
      pickerOpenedAt = Date.now();
      try {
        dateInput.showPicker();
      } catch {
        // showPicker qo'llab-quvvatlanmasa — inputning o'ziga fokus beramiz
        dateInput.style.pointerEvents = "auto";
        dateInput.focus();
        dateInput.click();
      }
    });

    screen.querySelectorAll("[data-phone-action]").forEach((button) => {
      button.addEventListener("click", async () => {
        if (busy) return;
        busy = true;
        button.disabled = true;
        button.textContent = "Belgilanmoqda...";
        try {
          const type = button.dataset.phoneAction;
          const path = type === "in" ? "/attendance/admin-check-in" : "/attendance/admin-check-out";
          const res = await fetch(`${API_BASE_URL}${path}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ employeeId: employee.id }),
          });
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data.error || `Server xatosi: ${res.status}`);
          }
          // Yangi davomatni serverdan tortib, maketni ham, orqadagi sahifani ham yangilaymiz
          await pullUpdates(state);
          refresh();
          render();
        } catch (error) {
          showAlert("Xatolik", error.message || "Amalni bajarib bo'lmadi.");
        } finally {
          busy = false;
        }
      });
    });
  };

  const refresh = () => {
    closeHistory(); // qayta chizishda ochiq panel qoldig'i qolmasin
    screen.innerHTML = phoneBody(state, employee, selectedDate);
    bindActions();
  };

  bindActions();

  // Maket ochiq turganda holatni jonli ushlab turamiz — xodim o'z telefonidan
  // Keldi/Ketdi qilsa ham shu yerda 4 soniyada ko'rinadi (state fon sinxronida
  // yangilanadi, biz faqat qayta chizamiz). Modal yopilsa interval to'xtaydi.
  // Boshliq sana tanlayotgan paytda qayta chizmaymiz (ochiq kalendar yopilib qolmasin).
  const ticker = setInterval(() => {
    if (!document.body.contains(screen)) {
      clearInterval(ticker);
      return;
    }
    const active = document.activeElement;
    const pickingDate =
      active?.hasAttribute?.("data-phone-date") ||
      active?.hasAttribute?.("data-phone-date-open") ||
      Date.now() - pickerOpenedAt < 30000;
    // Tarix paneli ochiq bo'lsa qayta chizmaymiz (panel yopilib qolmasin)
    if (!busy && !pickingDate && !historyPanel) refresh();
  }, 4000);
}
