import { API_BASE_URL, DATA_VERSION, STORAGE_KEY } from "./config.js";
import {
  addDays,
  dateRange,
  formatDateInput,
  fullName,
  isWithin,
  minutesBetween,
  parseTime,
  todayKey,
} from "./utils.js";

const avatarColors = [
  ["#155dfc", "#ffffff"],
  ["#009b4d", "#ffffff"],
  ["#d98200", "#101828"],
  ["#7855b8", "#ffffff"],
  ["#e11928", "#ffffff"],
  ["#1f7a8c", "#ffffff"],
  ["#27374d", "#ffffff"],
];

export function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);

  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      
      // Migrate single workplace to multiple
      if (parsed.workplace && !parsed.workplaces) {
        parsed.workplaces = [{ ...parsed.workplace, id: "wp-initial" }];
        parsed.activeWorkplaceId = "wp-initial";
        delete parsed.workplace;
      }

      if (parsed.version === DATA_VERSION) return parsed;
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }

  const state = createInitialState();
  saveState(state);
  return state;
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  schedulePush(state);
}

// ---------- Backend sinxronizatsiyasi ----------
// MySQL yagona haqiqat manbai. Web boshlanganda serverdan to'liq holatni
// tortadi, keyin davomatni (attendance) davriy ravishda yangilab turadi.
// Boshliq konfiguratsiya (xodim/ish joyi/lavozim/profil) o'zgartirsa —
// server ga PUT qilinadi. Attendance loglariga web tegmaydi (ular mobil tomonidan).

let syncReady = false;
let pushTimer = null;
let configDirty = false;   // mahalliy o'zgarish serverga hali yozilmagan
let pushInFlight = false;  // PUT hozir ketyapti

async function apiGet(path) {
  const res = await fetch(`${API_BASE_URL}${path}`, { headers: { "Content-Type": "application/json" } });
  if (!res.ok) throw new Error(`API GET ${path} -> ${res.status}`);
  return res.json();
}

async function apiSend(path, method, body) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`API ${method} ${path} -> ${res.status}`);
  return res.json();
}

function configPayload(state) {
  return {
    manager: state.manager,
    positions: state.positions,
    workplaces: state.workplaces,
    employees: state.employees,
  };
}

function schedulePush(state) {
  if (!syncReady) return;
  configDirty = true;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(async () => {
    pushInFlight = true;
    try {
      await apiSend("/state", "PUT", configPayload(state));
      configDirty = false;
    } catch (error) {
      console.warn("EntryX: serverga saqlashda xatolik", error.message);
    } finally {
      pushInFlight = false;
    }
  }, 400);
}

// Serverdan config ma'lumotini mahalliy state ga qo'yadi (o'zgargan bo'lsa true)
function applyConfig(state, server) {
  let changed = false;
  const set = (key, value) => {
    if (JSON.stringify(state[key]) !== JSON.stringify(value)) {
      state[key] = value;
      changed = true;
    }
  };

  if (server.manager) {
    const merged = { ...state.manager, ...server.manager };
    if (JSON.stringify(state.manager) !== JSON.stringify(merged)) {
      state.manager = merged;
      changed = true;
    }
  }
  if (Array.isArray(server.positions)) set("positions", server.positions);
  if (Array.isArray(server.workplaces) && server.workplaces.length) {
    set("workplaces", server.workplaces);
    if (!state.workplaces.find((w) => w.id === state.activeWorkplaceId)) {
      state.activeWorkplaceId = state.workplaces[0].id;
    }
  }
  if (Array.isArray(server.employees)) set("employees", server.employees);
  return changed;
}

// Boshlanishda serverdan to'liq holatni tortib, mahalliy state ga joylaydi
export async function pullState(state) {
  try {
    const server = await apiGet("/state");
    applyConfig(state, server);
    if (Array.isArray(server.attendance)) state.attendance = server.attendance;
    if (Array.isArray(server.faceRequests)) state.faceRequests = server.faceRequests;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    syncReady = true;
    return true;
  } catch (error) {
    // Server yo'q bo'lsa offline (faqat o'qish) rejimida davom etadi.
    // MUHIM: syncReady FALSE qoladi — serverdan hech narsa yuklamagan holda
    // eski/localStorage ma'lumotini serverga PUSH qilib, uni buzib qo'ymaymiz.
    console.warn("EntryX: serverga ulanib bo'lmadi — faqat o'qish rejimi (push o'chirilgan).", error.message);
    syncReady = false;
    return false;
  }
}

// Davriy yangilash: attendance + config o'zgarishlarini serverdan oladi.
// Config faqat mahalliy tahrir kutilmayotgan bo'lsa (configDirty=false) va
// includeConfig=true bo'lsa yangilanadi — bu boshliqning tahririni o'chirmaslik uchun.
export async function pullUpdates(state, { includeConfig = true } = {}) {
  try {
    const server = await apiGet("/state");
    let changed = false;

    if (Array.isArray(server.attendance) &&
        JSON.stringify(state.attendance) !== JSON.stringify(server.attendance)) {
      state.attendance = server.attendance;
      changed = true;
    }

    // FaceID bildirishnomalari — qo'ng'iroqcha va Bildirishnomalar bo'limi uchun
    if (Array.isArray(server.faceRequests) &&
        JSON.stringify(state.faceRequests || []) !== JSON.stringify(server.faceRequests)) {
      state.faceRequests = server.faceRequests;
      changed = true;
    }

    if (includeConfig && !configDirty && !pushInFlight) {
      if (applyConfig(state, server)) changed = true;
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return changed;
  } catch {
    return false;
  }
}

export function createInitialState() {
  const positions = [
    { id: "pos-manager", name: "Ish boshqaruvchi", dayRate: 200000, startTime: "08:00", endTime: "17:00" },
  ];

  const today = new Date();
  const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const year = today.getFullYear();

  const emp1Id = "emp-1";
  const emp2Id = "emp-2";

  const initialWorkplaces = [
    {
      id: "wp-1",
      name: "Asosiy bino",
      lat: 41.2825,
      lng: 69.1392,
      radius: 100
    }
  ];

  const employees = [
    employee(emp1Id, "Farrux", "Alimov", "pos-manager", "wp-1", "998901234567", "", "farrux", "12345678", 0, "active", { x: 30, y: 40, label: "Farrux" }),
    employee(emp2Id, "Jamshid", "Ismoilov", "pos-manager", "wp-1", "998907654321", "", "jamshid", "87654321", 1, "inactive", { x: 70, y: 40, label: "Jamshid" }, { inactiveFrom: `${year}-05-17` })
  ];

  const attendance = [];
  const historyDates = dateRange(`${year}-05-09`, `${year}-05-18`);
  
  historyDates.forEach(date => {
    attendance.push({
      employeeId: emp1Id,
      date,
      checkIn: "08:15",
      checkOut: "17:30",
      status: "on-time",
      location: { x: 30, y: 40 }
    });
    attendance.push({
      employeeId: emp2Id,
      date,
      checkIn: "08:15",
      checkOut: "17:30",
      status: "on-time",
      location: { x: 70, y: 40 }
    });
  });

  return {
    version: DATA_VERSION,
    theme: "light",
    page: "employees",
    section: "info",
    infoDate: formatDateInput(today),
    monitoring: {
      preset: "thisMonth",
      from: formatDateInput(startOfMonth),
      to: formatDateInput(today),
    },
    manager: {
      id: "manager-1",
      role: "manager",
      name: "Boshliq",
      login: "boshliq",
      password: "entryx2026",
    },
    session: null,
    positions,
    employees,
    attendance,
    workplaces: initialWorkplaces,
    activeWorkplaceId: "wp-1"
  };
}

export function employee(id, firstName, lastName, positionId, workplaceId, phone1, phone2, login, password, colorIndex, status, location, overrides = {}) {
  const initials = `${firstName[0]}${lastName ? lastName[0] : ""}`;
  const [bg, fg] = avatarColors[colorIndex % avatarColors.length];

  return {
    id,
    firstName,
    lastName,
    positionId,
    workplaceId,
    phone1,
    phone2,
    login,
    password,
    status,
    customStartTime: "",
    customEndTime: "",
    photo: avatar(initials, bg, fg),
    location,
    inactiveFrom: overrides.inactiveFrom || "",
    inactivePeriods: overrides.inactivePeriods || [],
  };
}

function avatar(initials, bg, fg) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
      <rect width="160" height="160" rx="80" fill="${bg}"/>
      <circle cx="80" cy="62" r="32" fill="${fg}" opacity="0.92"/>
      <path d="M31 140c8-31 28-48 49-48s41 17 49 48" fill="${fg}" opacity="0.92"/>
      <text x="80" y="86" text-anchor="middle" font-size="34" font-family="Arial" font-weight="700" fill="${bg}">${initials}</text>
    </svg>`;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export function getPosition(state, positionId) {
  return state.positions.find((position) => position.id === positionId);
}

export function scheduleFor(employeeItem, position) {
  return {
    startTime: employeeItem.customStartTime || position?.startTime || "08:00",
    endTime: employeeItem.customEndTime || position?.endTime || "17:00",
  };
}

export function todayRecordFor(state, employeeId, dateValue = todayKey()) {
  return state.attendance.find((record) => record.employeeId === employeeId && record.date === dateValue);
}

export function calculateWorkMinutes(record) {
  if (!record) return 0;
  
  if (record.logs && record.logs.length > 0) {
    let total = 0;
    let lastIn = null;
    const sortedLogs = [...record.logs].sort((a, b) => a.time.localeCompare(b.time));
    
    for (const log of sortedLogs) {
      if (log.type === "in") {
        lastIn = log.time;
      } else if (log.type === "out" && lastIn) {
        total += minutesBetween(lastIn, log.time);
        lastIn = null;
      }
    }
    return total;
  }
  
  if (record.checkIn && record.checkOut) {
    return minutesBetween(record.checkIn, record.checkOut);
  }
  
  return 0;
}

export function todayStats(state, dateValue = todayKey()) {
  const activeEmployees = state.employees.filter((employeeItem) => isEmployeeActiveOn(employeeItem, dateValue));
  const records = activeEmployees.map((employeeItem) => todayRecordFor(state, employeeItem.id, dateValue));
  const onTime = activeEmployees.filter((employeeItem, index) => records[index]?.status === "on-time");
  const late = activeEmployees.filter((employeeItem, index) => records[index]?.status === "late");
  const absent = activeEmployees.filter((employeeItem, index) => !records[index]?.checkIn && (!records[index]?.logs || records[index].logs.length === 0));

  return {
    total: state.employees.length,
    active: activeEmployees.length,
    onTime,
    late,
    absent,
  };
}

export function attendanceStatusFor(state, employeeItem, dateValue = todayKey()) {
  if (!isEmployeeActiveOn(employeeItem, dateValue)) {
    return { label: "Faol emas", className: "inactive" };
  }

  const record = todayRecordFor(state, employeeItem.id, dateValue);
  const hasIn = record?.checkIn || (record?.logs && record.logs.some(l => l.type === "in"));

  if (!hasIn) {
    return { label: "Kelmagan", className: "absent" };
  }

  const hasOut = record?.checkOut || (record?.logs && record.logs.some(l => l.type === "out"));
  
  if (hasOut) {
    // If we have multiple logs, we check if the last log is "out"
    if (record.logs && record.logs.length > 0) {
      const lastLog = [...record.logs].sort((a, b) => a.time.localeCompare(b.time)).pop();
      if (lastLog.type === "out") return { label: "Ketgan", className: "left" };
    } else if (record.checkOut) {
      return { label: "Ketgan", className: "left" };
    }
  }

  return record.status === "late"
    ? { label: "Kech qolgan", className: "late" }
    : { label: "Vaqtida", className: "on-time" };
}

export function activeMapEmployees(state) {
  return state.employees
    .map((employeeItem) => ({
      employee: employeeItem,
      record: todayRecordFor(state, employeeItem.id),
    }))
    .filter((item) => {
      if (!item.record?.location) return false;
      const status = attendanceStatusFor(state, item.employee);
      return status.className === "on-time" || status.className === "late";
    });
}

export function isEmployeeActiveOn(employeeItem, dateValue) {
  if (employeeItem.inactivePeriods?.some((range) => isWithin(dateValue, range.from, range.to))) {
    return false;
  }

  if (employeeItem.status === "inactive") {
    if (!employeeItem.inactiveFrom) return false;
    return dateValue < employeeItem.inactiveFrom;
  }

  return true;
}

export function monitoringForEmployee(state, employeeItem, dates) {
  const position = getPosition(state, employeeItem.positionId);
  const schedule = scheduleFor(employeeItem, position);
  const scheduledMinutes = Math.max(1, minutesBetween(schedule.startTime, schedule.endTime));

  const days = dates.map((date) => {
    const active = isEmployeeActiveOn(employeeItem, date);
    const record = state.attendance.find((item) => item.employeeId === employeeItem.id && item.date === date);
    
    // Calculate minutes regardless of active status (so total time includes inactive days)
    const minutes = calculateWorkMinutes(record);
    
    // Earning is only calculated for active days
    const earning = active ? (position?.dayRate || 0) * (minutes / scheduledMinutes) : 0;

    return { date, active, minutes, earning };
  });

  return {
    days,
    totalMinutes: days.reduce((sum, day) => sum + day.minutes, 0),
    totalEarning: days.reduce((sum, day) => sum + day.earning, 0),
  };
}

export function rangeForPreset(preset, customFrom, customTo) {
  const today = new Date();

  if (preset === "thisMonth") {
    const start = formatDateInput(new Date(today.getFullYear(), today.getMonth(), 1));
    const end = formatDateInput(today);
    return dateRange(start, end);
  }

  if (preset === "custom" && customFrom && customTo) {
    return dateRange(customFrom, customTo);
  }

  const amount = preset === "last7" ? 6 : preset === "last15" ? 14 : 6;
  return dateRange(formatDateInput(addDays(today, -amount)), formatDateInput(today));
}

export function filterEmployees(state, search) {
  const query = search.trim().toLowerCase();
  if (!query) return state.employees;

  return state.employees.filter((employeeItem) => {
    const position = getPosition(state, employeeItem.positionId);
    return [
      fullName(employeeItem),
      employeeItem.phone1,
      employeeItem.phone2,
      employeeItem.login,
      employeeItem.password,
      position?.name,
    ]
      .filter(Boolean)
      .some((value) => value.toLowerCase().includes(query));
  });
}
