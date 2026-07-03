import { filterEmployees, getPosition, monitoringForEmployee, rangeForPreset, scheduleFor, todayRecordFor, isEmployeeActiveOn, saveState, calculateWorkMinutes } from "../data.js";
import { currency, formatDateInput, formatHours, fullName, shortDate, fullDate, todayKey, minutesBetween } from "../utils.js";
import { escapeHtml, openModal } from "../components/modal.js";

const shortMonths = ["YAN", "FEV", "MAR", "APR", "MAY", "IYN", "IYL", "AVG", "SENT", "OKT", "NOY", "DEK"];
const dayNames = ["YK", "DS", "SE", "CH", "PY", "JU", "SH"];

function formatHeaderDate(dateValue) {
  const date = new Date(`${dateValue}T00:00:00`);
  return `
    <div class="table-date-header">
      <span class="month">${shortMonths[date.getMonth()]}</span>
      <span class="day"><strong>${date.getDate()}</strong> ${dayNames[date.getDay()]}</span>
    </div>
  `;
}

export function renderMonitoringSection(state, ui) {
  const monitoring = state.monitoring || defaultMonitoring();
  const dates = rangeForPreset(monitoring.preset, monitoring.from, monitoring.to);
  const rows = filterEmployees(state, ui.search)
    .map((employee) => row(state, employee, dates))
    .join("");

  const dateHeaders = dates.map(date => `<th class="date-col">${formatHeaderDate(date)}</th>`).join("");
  const today = todayKey();

  return `
    <section class="panel">
      <div class="panel-head">
        <h2 class="panel-title">Monitoring</h2>
      </div>
      <div class="panel-body">
        <div class="monitor-toolbar">
          <div class="segmented" data-monitoring-presets>
            ${presetButton("thisMonth", "Joriy oy", monitoring.preset)}
            ${presetButton("last7", "Oxirgi 7 kun", monitoring.preset)}
            ${presetButton("last15", "Oxirgi 15 kun", monitoring.preset)}
            ${presetButton("custom", "Sana oralig'i", monitoring.preset)}
          </div>
          <div style="display: flex; gap: 10px;">
            <label class="field clickable-field">
              <span>Boshlanish</span>
              <input type="date" data-monitor-from value="${monitoring.from}" max="${today}" />
            </label>
            <label class="field clickable-field">
              <span>Tugash</span>
              <input type="date" data-monitor-to value="${monitoring.to}" max="${today}" />
            </label>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table monitoring-table">
            <thead>
              <tr>
                <th class="sticky-col">Xodimlar</th>
                ${dateHeaders}
                <th>Jami vaqt</th>
                <th>Ishlagan puli</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    </section>
  `;
}

export function bindMonitoringSection(root, state, ui, render) {
  if (!state.monitoring) {
    state.monitoring = defaultMonitoring();
    saveState(state);
  }

  root.querySelectorAll("[data-preset]").forEach((button) => {
    button.addEventListener("click", () => {
      const preset = button.dataset.preset;
      state.monitoring.preset = preset;
      
      const today = new Date();
      if (preset === "thisMonth") {
        state.monitoring.from = formatDateInput(new Date(today.getFullYear(), today.getMonth(), 1));
        state.monitoring.to = formatDateInput(today);
      } else if (preset === "last7") {
        state.monitoring.from = formatDateInput(new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000));
        state.monitoring.to = formatDateInput(today);
      } else if (preset === "last15") {
        state.monitoring.from = formatDateInput(new Date(today.getTime() - 14 * 24 * 60 * 60 * 1000));
        state.monitoring.to = formatDateInput(today);
      }
      
      saveState(state);
      render();
    });
  });

  const from = root.querySelector("[data-monitor-from]");
  const to = root.querySelector("[data-monitor-to]");

  if (from && to) {
    [from, to].forEach((input) => {
      input.parentElement.addEventListener("click", (e) => {
        if (e.target !== input) {
          try {
            input.showPicker();
          } catch (err) {
            input.focus();
          }
        }
      });

      input.addEventListener("change", () => {
        state.monitoring.preset = "custom";
        state.monitoring.from = from.value;
        state.monitoring.to = to.value;
        saveState(state);
        render();
      });
    });
  }

  root.querySelectorAll("[data-day-details]").forEach(chip => {
    chip.addEventListener("click", () => {
      const employeeId = chip.dataset.employeeId;
      const date = chip.dataset.dayDetails;
      showDayDetails(state, employeeId, date);
    });
  });
}

function defaultMonitoring() {
  const today = new Date();
  const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  return {
    preset: "thisMonth",
    from: formatDateInput(startOfMonth),
    to: formatDateInput(today),
  };
}

function presetButton(preset, label, active) {
  return `<button type="button" data-preset="${preset}" class="${active === preset ? "is-active" : ""}">${label}</button>`;
}

function row(state, employee, dates) {
  const position = getPosition(state, employee.positionId);
  const monitoring = monitoringForEmployee(state, employee, dates);
  
  const dateCells = monitoring.days.map(day => {
    const h = Math.floor(day.minutes / 60);
    const m = day.minutes % 60;
    const timeStr = day.minutes > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : "0h";
    
    let statusClass = "";
    if (!day.active) {
      statusClass = "inactive";
    } else if (day.minutes === 0) {
      statusClass = "empty";
    }

    return `
      <td class="date-cell">
        <div class="day-chip ${statusClass}" data-day-details="${day.date}" data-employee-id="${employee.id}" style="cursor: pointer">
          <span class="chip-date">${shortDate(day.date)}</span>
          <strong class="chip-time">${timeStr}</strong>
        </div>
      </td>
    `;
  }).join("");

  return `
    <tr>
      <td class="sticky-col">
        <div class="employee-cell">
          <img class="avatar" src="${employee.photo}" alt="${escapeHtml(fullName(employee))}" />
          <div>
            <strong>${escapeHtml(fullName(employee))}</strong>
            <span>${escapeHtml(position?.name || "-")}</span>
          </div>
        </div>
      </td>
      ${dateCells}
      <td><strong>${formatHours(monitoring.totalMinutes)}</strong></td>
      <td><span class="money">${currency(monitoring.totalEarning)}</span></td>
    </tr>
  `;
}

function showDayDetails(state, employeeId, date) {
  const employee = state.employees.find(e => e.id === employeeId);
  if (!employee) return;
  
  const position = getPosition(state, employee.positionId);
  const schedule = scheduleFor(employee, position);
  const record = todayRecordFor(state, employeeId, date);
  const active = isEmployeeActiveOn(employee, date);

  let content = "";
  const inactiveBadge = !active ? `<div class="status-badge inactive" style="margin-bottom: 15px;">Faol emas</div>` : "";

  const hasIn = record?.checkIn || (record?.logs && record.logs.some(l => l.type === "in"));

  if (!record || !hasIn) {
    content = `
      ${inactiveBadge}
      <div class="status-badge absent" style="margin-bottom: 20px; font-size: 18px; padding: 15px;">
        Ishga kelmagan
      </div>
      <div class="info-list">
        <div class="info-item">
          <span>Rejadagi ish vaqti:</span>
          <strong>${schedule.startTime} - ${schedule.endTime}</strong>
        </div>
      </div>
    `;
  } else {
    const minutes = calculateWorkMinutes(record);
    const scheduledMinutes = minutesBetween(schedule.startTime, schedule.endTime);
    const diff = minutes - scheduledMinutes;
    
    const diffText = diff === 0 
      ? "Reja bo'yicha ishlangan" 
      : diff > 0 
        ? `<span class="text-green">${formatHours(diff)} ko'p ishlangan</span>`
        : `<span class="text-red">${formatHours(Math.abs(diff))} kam ishlangan</span>`;

    let logsHtml = "";
    if (record.logs && record.logs.length > 0) {
      const sortedLogs = [...record.logs].sort((a, b) => a.time.localeCompare(b.time));
      logsHtml = `
        <div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid var(--line);">
          <div style="font-weight: 600; margin-bottom: 10px; font-size: 14px; color: var(--text-light);">Kunlik harakatlar:</div>
          ${sortedLogs.map(log => `
            <div class="info-item" style="padding: 6px 0;">
              <span style="display: flex; align-items: center; gap: 8px;">
                <span style="width: 8px; height: 8px; border-radius: 50%; background: ${log.type === 'in' ? '#10b981' : '#ef4444'}"></span>
                ${log.type === 'in' ? 'Kelgan' : 'Ketgan'} vaqti:
              </span>
              <strong>${log.time}</strong>
            </div>
          `).join("")}
        </div>
      `;
    } else {
      logsHtml = `
        <div class="info-item">
          <span>Kelgan vaqti:</span>
          <strong>${record.checkIn}</strong>
        </div>
        <div class="info-item">
          <span>Ketgan vaqti:</span>
          <strong>${record.checkOut || "Hali ketmagan"}</strong>
        </div>
      `;
    }

    content = `
      ${inactiveBadge}
      <div class="info-list">
        ${logsHtml}
        <div class="info-item" style="border-top: 1px solid var(--line); margin-top: 10px; padding-top: 10px;">
          <span>Jami ishlangan vaqti:</span>
          <strong>${formatHours(minutes)}</strong>
        </div>
        <div class="info-item">
          <span>Rejadagi ish vaqti:</span>
          <strong>${schedule.startTime} - ${schedule.endTime}</strong>
        </div>
        <div class="info-item" style="border-top: 1px solid var(--line); margin-top: 10px; padding-top: 15px;">
          <span>Farq:</span>
          <strong>${diffText}</strong>
        </div>
      </div>
    `;
  }

  const title = `${fullName(employee)} - ${fullDate(date)}`;
  openModal(title, `
    <div style="padding: 10px 0;">
      ${content}
      <div class="form-actions" style="margin-top: 24px;">
        <button class="button primary" style="width: 100%" data-modal-close>Yopish</button>
      </div>
    </div>
  `);
}
