const { pool } = require("./db");
const { verifyFace } = require("./face");

// ---------- Helpers ----------

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 20 * 1024 * 1024) {
        reject(new Error("Body too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function nowParts() {
  const now = new Date();
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
  };
}

// Attendance record shape web kutgan ko'rinishga keltiriladi
function timeToMinutes(time) {
  if (!time) return null;
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

// ---------- Data mappers ----------

function mapPosition(row) {
  return {
    id: row.id,
    name: row.name,
    dayRate: Number(row.day_rate),
    startTime: row.start_time,
    endTime: row.end_time,
  };
}

function mapWorkplace(row) {
  return {
    id: row.id,
    name: row.name,
    lat: Number(row.lat),
    lng: Number(row.lng),
    radius: Number(row.radius),
  };
}

function toDateStr(value) {
  if (!value) return "";
  if (typeof value === "string") return value.slice(0, 10);
  // Date object
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

function mapEmployee(row, periods) {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name || "",
    positionId: row.position_id || "",
    workplaceId: row.workplace_id || "",
    phone1: row.phone1 || "",
    phone2: row.phone2 || "",
    login: row.login,
    password: row.password,
    status: row.status || "active",
    customStartTime: row.custom_start_time || "",
    customEndTime: row.custom_end_time || "",
    photo: row.photo || "",
    inactiveFrom: row.inactive_from ? toDateStr(row.inactive_from) : "",
    inactivePeriods: (periods || []).map((p) => ({ from: toDateStr(p.from_date), to: toDateStr(p.to_date) })),
    location: null,
  };
}

// Bir kunlik loglardan web kutgan attendance record yasaydi
function buildAttendanceRecord(employee, workplaces, positions, date, logs, liveLoc = null) {
  const sorted = [...logs].sort((a, b) => a.time.localeCompare(b.time));
  const simpleLogs = sorted.map((l) => ({ type: l.type, time: l.time }));

  const firstIn = sorted.find((l) => l.type === "in");
  const lastLog = sorted[sorted.length - 1];
  const lastIn = [...sorted].reverse().find((l) => l.type === "in");

  const checkIn = firstIn ? firstIn.time : null;
  const checkOut = lastLog && lastLog.type === "out" ? lastLog.time : null;

  // Status: kech qolganmi?
  const position = positions.find((p) => p.id === employee.positionId);
  const startTime = employee.customStartTime || (position && position.startTime) || "08:00";
  let status = "on-time";
  if (checkIn && timeToMinutes(checkIn) > timeToMinutes(startTime)) {
    status = "late";
  }

  // Lokatsiya: xodim hali ishda bo'lsa (chiqmagan) — jonli (real-time) GPS,
  // aks holda oxirgi "in" logining koordinatasi.
  let location = null;
  const wp = workplaces.find((w) => w.id === employee.workplaceId);
  if (!checkOut && liveLoc && liveLoc.lat != null && liveLoc.lng != null) {
    location = {
      lat: Number(liveLoc.lat),
      lng: Number(liveLoc.lng),
      inside: liveLoc.inside == null ? true : Boolean(liveLoc.inside),
      label: wp ? wp.name : "Hozirgi joylashuv",
      live: true,
    };
  } else if (lastIn && lastIn.lat != null && lastIn.lng != null) {
    location = { lat: Number(lastIn.lat), lng: Number(lastIn.lng), label: wp ? wp.name : "Hozirgi joylashuv" };
  }

  return {
    employeeId: employee.id,
    date,
    checkIn,
    checkOut,
    status,
    location,
    logs: simpleLogs,
  };
}

// ---------- Endpoint handlers ----------

async function getFullState() {
  const [posRows] = await pool.query("SELECT * FROM positions");
  const [wpRows] = await pool.query("SELECT * FROM workplaces ORDER BY created_at ASC, id ASC");
  const [empRows] = await pool.query("SELECT * FROM employees");
  const [periodRows] = await pool.query("SELECT * FROM employee_inactive_periods");
  const [mgrRows] = await pool.query("SELECT * FROM managers LIMIT 1");
  const [logRows] = await pool.query("SELECT * FROM attendance_logs");
  const [liveRows] = await pool.query("SELECT * FROM employee_live_location");
  const faceRequests = await listFaceRequests("pending");

  const liveByEmp = {};
  liveRows.forEach((r) => { liveByEmp[r.employee_id] = r; });
  const todayStr = nowParts().date;

  const positions = posRows.map(mapPosition);
  const workplaces = wpRows.map(mapWorkplace);
  const periodsByEmp = {};
  periodRows.forEach((p) => {
    (periodsByEmp[p.employee_id] = periodsByEmp[p.employee_id] || []).push(p);
  });
  const employees = empRows.map((e) => mapEmployee(e, periodsByEmp[e.id]));

  const manager = mgrRows[0]
    ? { id: mgrRows[0].id, role: mgrRows[0].role || "manager", name: mgrRows[0].name, login: mgrRows[0].login, password: mgrRows[0].password }
    : { id: "manager-1", role: "manager", name: "Boshliq", login: "boshliq", password: "entryx2026" };

  // attendance loglarni (employee, date) bo'yicha guruhlash
  const grouped = {};
  logRows.forEach((l) => {
    const date = toDateStr(l.work_date);
    const key = `${l.employee_id}|${date}`;
    (grouped[key] = grouped[key] || []).push({ type: l.type, time: l.time, lat: l.lat, lng: l.lng });
  });

  const attendance = [];
  Object.keys(grouped).forEach((key) => {
    const [employeeId, date] = key.split("|");
    const employee = employees.find((e) => e.id === employeeId);
    if (!employee) return;
    // Jonli lokatsiya faqat bugungi kunga tegishli
    const liveLoc = date === todayStr ? liveByEmp[employeeId] : null;
    attendance.push(buildAttendanceRecord(employee, workplaces, positions, date, grouped[key], liveLoc));
  });

  return { manager, positions, workplaces, employees, attendance, faceRequests };
}

// Web -> backend: config (manager, positions, workplaces, employees) ni saqlash.
// Attendance loglarga TEGMAYDI (ular mobil tomonidan boshqariladi).
async function saveFullState(state) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Manager
    if (state.manager) {
      const m = state.manager;
      await conn.query(
        `INSERT INTO managers (id, name, login, password, role)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name=VALUES(name), login=VALUES(login), password=VALUES(password), role=VALUES(role)`,
        [m.id || "manager-1", m.name || "", m.login, m.password, m.role || "manager"]
      );
    }

    // Positions
    const positions = state.positions || [];
    const posIds = positions.map((p) => p.id);
    for (const p of positions) {
      await conn.query(
        `INSERT INTO positions (id, name, day_rate, start_time, end_time)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name=VALUES(name), day_rate=VALUES(day_rate), start_time=VALUES(start_time), end_time=VALUES(end_time)`,
        [p.id, p.name, p.dayRate || 0, p.startTime || "08:00", p.endTime || "17:00"]
      );
    }
    if (posIds.length) {
      await conn.query(`DELETE FROM positions WHERE id NOT IN (${posIds.map(() => "?").join(",")})`, posIds);
    }
    // XAVFSIZLIK: bo'sh ro'yxatda hammasini o'chirmaymiz (yaroqsiz push himoyasi)

    // Workplaces
    const workplaces = state.workplaces || [];
    const wpIds = workplaces.map((w) => w.id);
    for (const w of workplaces) {
      await conn.query(
        `INSERT INTO workplaces (id, name, lat, lng, radius)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name=VALUES(name), lat=VALUES(lat), lng=VALUES(lng), radius=VALUES(radius)`,
        [w.id, w.name, w.lat, w.lng, w.radius]
      );
    }
    if (wpIds.length) {
      await conn.query(`DELETE FROM workplaces WHERE id NOT IN (${wpIds.map(() => "?").join(",")})`, wpIds);
    }
    // XAVFSIZLIK: bo'sh ro'yxatda hammasini o'chirmaymiz (yaroqsiz push himoyasi)

    // Employees
    const employees = state.employees || [];
    const empIds = employees.map((e) => e.id);
    for (const e of employees) {
      await conn.query(
        `INSERT INTO employees
           (id, position_id, workplace_id, first_name, last_name, phone1, phone2, login, password, status, custom_start_time, custom_end_time, photo, inactive_from)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           position_id=VALUES(position_id), workplace_id=VALUES(workplace_id), first_name=VALUES(first_name),
           last_name=VALUES(last_name), phone1=VALUES(phone1), phone2=VALUES(phone2), login=VALUES(login),
           password=VALUES(password), status=VALUES(status), custom_start_time=VALUES(custom_start_time),
           custom_end_time=VALUES(custom_end_time), photo=VALUES(photo), inactive_from=VALUES(inactive_from)`,
        [
          e.id,
          e.positionId || null,
          e.workplaceId || null,
          e.firstName,
          e.lastName || null,
          e.phone1 || "",
          e.phone2 || null,
          e.login,
          e.password,
          e.status || "active",
          e.customStartTime || null,
          e.customEndTime || null,
          e.photo || null,
          e.inactiveFrom || null,
        ]
      );

      // inactive periods: qayta yozamiz
      await conn.query("DELETE FROM employee_inactive_periods WHERE employee_id = ?", [e.id]);
      for (const period of e.inactivePeriods || []) {
        if (period.from && period.to) {
          await conn.query(
            "INSERT INTO employee_inactive_periods (employee_id, from_date, to_date) VALUES (?, ?, ?)",
            [e.id, period.from, period.to]
          );
        }
      }
    }
    if (empIds.length) {
      await conn.query(`DELETE FROM employees WHERE id NOT IN (${empIds.map(() => "?").join(",")})`, empIds);
    }
    // XAVFSIZLIK: bo'sh ro'yxat kelsa xodimlarni O'CHIRMAYMIZ — bu odatda eski/
    // yuklanmagan mijozdan kelgan yaroqsiz push bo'ladi. Aks holda barcha xodim
    // va ularning davomati (ON DELETE CASCADE) o'chib ketardi.

    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function login(body) {
  const loginValue = String(body.login || "").trim();
  const password = String(body.password || "").trim();

  const [mgr] = await pool.query("SELECT * FROM managers WHERE login = ? AND password = ? LIMIT 1", [loginValue, password]);
  if (mgr.length) {
    const m = mgr[0];
    return {
      token: `mgr-${m.id}`,
      role: "manager",
      user: { id: m.id, name: m.name, login: m.login, role: "manager" },
    };
  }

  const [emp] = await pool.query("SELECT * FROM employees WHERE login = ? AND password = ? LIMIT 1", [loginValue, password]);
  if (emp.length) {
    const e = emp[0];
    let workplace = null;
    if (e.workplace_id) {
      const [wp] = await pool.query("SELECT * FROM workplaces WHERE id = ? LIMIT 1", [e.workplace_id]);
      if (wp.length) workplace = mapWorkplace(wp[0]);
    }
    return {
      token: `emp-${e.id}`,
      role: "employee",
      user: {
        id: e.id,
        firstName: e.first_name,
        lastName: e.last_name || "",
        login: e.login,
        workplaceId: e.workplace_id || "",
        workplace,
        role: "employee",
      },
    };
  }

  return null;
}

// source: 'mobile' — xodim o'z telefonidan (GPS+FaceID bilan),
//         'admin'  — boshliq webdagi maket telefondan (tekshiruvlarsiz).
async function attendanceCheck(body, type, source = "mobile") {
  const employeeId = String(body.employeeId || "");
  if (!employeeId) throw new Error("employeeId majburiy");

  const now = nowParts();
  const date = body.date || (body.checkedAt ? toDateStr(body.checkedAt) : now.date);
  const time = body.time || now.time;
  const lat = type === "in" && body.location ? body.location.lat : null;
  const lng = type === "in" && body.location ? body.location.lng : null;

  await pool.query(
    "INSERT INTO attendance_logs (employee_id, work_date, type, time, lat, lng, source) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [employeeId, date, type, time, lat, lng, source]
  );

  if (type === "in" && lat != null && lng != null) {
    // Check-in paytida jonli lokatsiyani boshlaymiz
    await upsertLiveLocation(employeeId, lat, lng);
  } else if (type === "out") {
    // Ketdi qilinganda jonli kuzatuvni to'xtatamiz
    await pool.query("DELETE FROM employee_live_location WHERE employee_id = ?", [employeeId]);
  }

  return { ok: true, employeeId, date, time, type };
}

// Xodimning oxirgi GPS koordinatasini saqlaydi (radius ichida/tashqarida flag bilan)
async function upsertLiveLocation(employeeId, lat, lng) {
  // inside ni server tomonida xodim ish joyi radiusiga qarab hisoblaymiz
  let inside = 1;
  const [emp] = await pool.query("SELECT workplace_id FROM employees WHERE id = ? LIMIT 1", [employeeId]);
  if (emp.length && emp[0].workplace_id) {
    const [wp] = await pool.query("SELECT lat, lng, radius FROM workplaces WHERE id = ? LIMIT 1", [emp[0].workplace_id]);
    if (wp.length) {
      const dist = haversineMeters(lat, lng, Number(wp[0].lat), Number(wp[0].lng));
      inside = dist <= Number(wp[0].radius) ? 1 : 0;
    }
  }

  // Radius ichidan tashqariga chiqish (1 -> 0) — boshliqqa ogohlantirish
  const [prev] = await pool.query(
    "SELECT inside FROM employee_live_location WHERE employee_id = ? LIMIT 1",
    [employeeId]
  );
  if (prev.length && Number(prev[0].inside) === 1 && inside === 0) {
    await createGeoAlert(employeeId, lat, lng);
  }

  await pool.query(
    `INSERT INTO employee_live_location (employee_id, lat, lng, inside)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE lat=VALUES(lat), lng=VALUES(lng), inside=VALUES(inside)`,
    [employeeId, lat, lng, inside]
  );
  return inside;
}

// Xodim ish payti hududdan chiqib ketganda 'geo' turidagi ogohlantirish yaratadi.
// Bu shunchaki xabar — boshliq qabul qilsa ham, rad etsa ham hech narsa yozilmaydi.
async function createGeoAlert(employeeId, lat, lng) {
  const now = nowParts();
  // Bugungi kutayotgan geo ogohlantirish bo'lsa dublikat qilmaymiz —
  // birinchi chiqib ketgan vaqt saqlanib qoladi
  const [existing] = await pool.query(
    "SELECT id FROM face_requests WHERE employee_id = ? AND type = 'geo' AND work_date = ? AND status = 'pending' LIMIT 1",
    [employeeId, now.date]
  );
  if (existing.length) return;

  await pool.query(
    "INSERT INTO face_requests (employee_id, type, work_date, time, lat, lng) VALUES (?, 'geo', ?, ?, ?, ?)",
    [employeeId, now.date, now.time, lat, lng]
  );
}

// Aloqa uzilishi ogohlantirishi ('net'): xodim "Keldi" holatida (jonli lokatsiya
// qatori bor), lekin telefondan GPS shu vaqtdan beri kelmayapti — internet yoki
// GPS ataylab o'chirilgan bo'lishi mumkin. Har bir uzilish davri uchun bitta
// ogohlantirish yaratiladi: kutayotgan 'net' so'rovi bo'lsa yoki oxirgi lokatsiyadan
// keyin allaqachon ogohlantirish berilgan bo'lsa — dublikat qilinmaydi.
const NET_ALERT_SECONDS = Number(process.env.NET_ALERT_SECONDS || 180);

async function checkStaleConnections() {
  const now = nowParts();
  const [rows] = await pool.query(
    `SELECT l.employee_id, l.lat, l.lng
     FROM employee_live_location l
     WHERE l.updated_at < NOW() - INTERVAL ? SECOND
       AND NOT EXISTS (
         SELECT 1 FROM face_requests r
         WHERE r.employee_id = l.employee_id
           AND r.type = 'net'
           AND (r.status = 'pending' OR r.created_at >= l.updated_at)
       )`,
    [NET_ALERT_SECONDS]
  );
  for (const row of rows) {
    // Faqat BUGUN "Keldi" holatidagi (oxirgi logi 'in') xodim uchun signal
    // beramiz — qoldiq lokatsiya qatori (masalan, kecha Ketdi bosilmagan yoki
    // boshqa yo'l bilan yaratilgan) bugun ishga kelmagan xodimga yolg'on
    // "Aloqa uzildi" chiqarmasin.
    const [logs] = await pool.query(
      "SELECT type FROM attendance_logs WHERE employee_id = ? AND work_date = ? ORDER BY time DESC, id DESC LIMIT 1",
      [row.employee_id, now.date]
    );
    if (!logs.length || logs[0].type !== "in") continue;

    await pool.query(
      "INSERT INTO face_requests (employee_id, type, work_date, time, lat, lng) VALUES (?, 'net', ?, ?, ?, ?)",
      [row.employee_id, now.date, now.time, row.lat, row.lng]
    );
  }
}

// Birinchi tekshiruv NET_ALERT_SECONDS dan keyin — server qayta ishga tushganda
// telefonlar ping yuborishga ulgursin (aks holda server o'chiq turgan vaqt uchun
// hamma xodimga yolg'on "aloqa uzildi" ketib qolardi).
setTimeout(() => {
  const run = () => checkStaleConnections().catch((e) => console.warn("Net alert check:", e.message));
  run();
  setInterval(run, 60 * 1000);
}, NET_ALERT_SECONDS * 1000);

// Ikki koordinata orasidagi masofa (metr) — Haversine formulasi
function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// ---------- FaceID (yuz tekshiruvi) ----------

// Yuzni tekshirib, mos kelsa davomatni yozadi.
// Natija: { verified: true, attendance } yoki { verified: false, reason }
async function faceCheck(body) {
  const employeeId = String(body.employeeId || "");
  const type = body.type === "out" ? "out" : "in";
  const photo = String(body.photo || "");
  if (!employeeId) throw new Error("employeeId majburiy");
  if (!photo.startsWith("data:image/")) throw new Error("photo (data URL) majburiy");

  const [rows] = await pool.query("SELECT * FROM employees WHERE id = ? LIMIT 1", [employeeId]);
  if (!rows.length) return { status: 404, data: { error: "Xodim topilmadi" } };

  const result = await verifyFace(rows[0], photo);
  if (!result.verified) {
    return {
      status: 200,
      data: { verified: false, reason: result.reason, distance: result.distance ?? null },
    };
  }

  const attendance = await attendanceCheck(body, type);
  return { status: 200, data: { verified: true, distance: result.distance, attendance } };
}

// 3 marta yuz tasdiqlanmaganda mobil yuboradigan so'rov — boshliq ko'rib chiqadi.
// Kelgan/Ketgan vaqti so'rovda saqlanadi; tasdiqlangachga qadar bazaga YOZILMAYDI.
async function createFaceRequest(body) {
  const employeeId = String(body.employeeId || "");
  if (!employeeId) throw new Error("employeeId majburiy");

  const [rows] = await pool.query("SELECT id FROM employees WHERE id = ? LIMIT 1", [employeeId]);
  if (!rows.length) return { status: 404, data: { error: "Xodim topilmadi" } };

  const now = nowParts();
  const type = body.type === "out" ? "out" : "in";
  const date = body.date || now.date;
  const time = body.time || now.time;
  const lat = body.location ? Number(body.location.lat) : null;
  const lng = body.location ? Number(body.location.lng) : null;

  // Bir xil turdagi kutayotgan so'rovni dublikat qilmaymiz — vaqtini yangilaymiz
  const [existing] = await pool.query(
    "SELECT id FROM face_requests WHERE employee_id = ? AND type = ? AND work_date = ? AND status = 'pending' LIMIT 1",
    [employeeId, type, date]
  );
  if (existing.length) {
    await pool.query(
      "UPDATE face_requests SET time = ?, lat = ?, lng = ?, photo = ?, created_at = CURRENT_TIMESTAMP WHERE id = ?",
      [time, lat, lng, body.photo || null, existing[0].id]
    );
    return { status: 200, data: { ok: true, id: existing[0].id, updated: true } };
  }

  const [insert] = await pool.query(
    "INSERT INTO face_requests (employee_id, type, work_date, time, lat, lng, photo) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [employeeId, type, date, time, lat, lng, body.photo || null]
  );
  return { status: 200, data: { ok: true, id: insert.insertId } };
}

// Bildirishnomalar ro'yxati (photo YUBORILMAYDI — web 4 soniyada bir tortadi, og'ir bo'lmasin)
async function listFaceRequests(status) {
  const [rows] = await pool.query(
    `SELECT id, employee_id, type, work_date, time, lat, lng, status, created_at
     FROM face_requests WHERE status = ? ORDER BY created_at DESC`,
    [status]
  );
  return rows.map((r) => ({
    id: r.id,
    employeeId: r.employee_id,
    type: r.type,
    date: toDateStr(r.work_date),
    time: r.time,
    lat: r.lat != null ? Number(r.lat) : null,
    lng: r.lng != null ? Number(r.lng) : null,
    status: r.status,
    createdAt: r.created_at,
  }));
}

// Boshliq qarori. approve -> so'rovda saqlangan vaqt bilan attendance_logs ga
// yoziladi. reject -> hech narsa yozilmaydi, so'rov yopiladi.
async function decideFaceRequest(body) {
  const id = Number(body.id);
  const action = String(body.action || "");
  if (!id || !["approve", "reject"].includes(action)) {
    return { status: 400, data: { error: "id va action ('approve'|'reject') majburiy" } };
  }

  const [rows] = await pool.query("SELECT * FROM face_requests WHERE id = ? LIMIT 1", [id]);
  if (!rows.length) return { status: 404, data: { error: "So'rov topilmadi" } };
  const request = rows[0];
  if (request.status !== "pending") {
    return { status: 409, data: { error: "So'rov allaqachon ko'rib chiqilgan" } };
  }

  // 'geo' va 'net' — shunchaki ogohlantirish: ikkala qarorda ham faqat so'rov
  // yopiladi, davomatga hech narsa yozilmaydi.
  if (action === "approve" && request.type !== "geo" && request.type !== "net") {
    const date = toDateStr(request.work_date);
    await pool.query(
      "INSERT INTO attendance_logs (employee_id, work_date, type, time, lat, lng) VALUES (?, ?, ?, ?, ?, ?)",
      [request.employee_id, date, request.type, request.time, request.lat, request.lng]
    );
    // Bugungi "keldi" tasdiqlangan bo'lsa jonli kuzatuvni ham boshlaymiz
    if (request.type === "in" && date === nowParts().date && request.lat != null && request.lng != null) {
      await upsertLiveLocation(request.employee_id, Number(request.lat), Number(request.lng));
    }
    if (request.type === "out") {
      await pool.query("DELETE FROM employee_live_location WHERE employee_id = ?", [request.employee_id]);
    }
  }

  // Urinish surati faqat boshliq "aynan shu xodimmi" deb tekshirishi uchun
  // kerak edi — qaror qabul qilingach ikkala holatda ham o'chiriladi
  // (baza shishmasin, rad etilganda esa xuddi hech narsa yuborilmagandek bo'lsin).
  await pool.query(
    "UPDATE face_requests SET status = ?, decided_at = CURRENT_TIMESTAMP, photo = NULL WHERE id = ?",
    [action === "approve" ? "approved" : "rejected", id]
  );
  return { status: 200, data: { ok: true, id, status: action === "approve" ? "approved" : "rejected" } };
}

// Bitta so'rovning urinish suratini qaytaradi — ro'yxatga qo'shilmaydi (og'ir),
// faqat boshliq bildirishnoma modalini ochganda bir marta so'raladi.
async function faceRequestPhoto(id) {
  const [rows] = await pool.query("SELECT photo FROM face_requests WHERE id = ? LIMIT 1", [id]);
  if (!rows.length) return { status: 404, data: { error: "So'rov topilmadi" } };
  return { status: 200, data: { photo: rows[0].photo || null } };
}

// Mobil o'z so'rovining holatini bilishi uchun (kutmoqda/qabul/rad).
// 'geo' ogohlantirishlari mobil FaceID oqimiga aloqasiz — chiqarilmaydi.
async function faceRequestStatus(employeeId, date) {
  const [rows] = await pool.query(
    `SELECT id, type, work_date, time, status FROM face_requests
     WHERE employee_id = ? AND work_date = ? AND type IN ('in', 'out')
     ORDER BY created_at DESC`,
    [employeeId, date]
  );
  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    date: toDateStr(r.work_date),
    time: r.time,
    status: r.status,
  }));
}

async function attendanceForEmployee(employeeId, date) {
  const [rows] = await pool.query(
    "SELECT type, time, lat, lng FROM attendance_logs WHERE employee_id = ? AND work_date = ? ORDER BY time ASC",
    [employeeId, date]
  );
  const logs = rows.map((r) => ({ type: r.type, time: r.time, lat: r.lat, lng: r.lng }));
  const firstIn = logs.find((l) => l.type === "in");
  const lastLog = logs[logs.length - 1];
  return {
    employeeId,
    date,
    checkIn: firstIn ? firstIn.time : null,
    checkOut: lastLog && lastLog.type === "out" ? lastLog.time : null,
    logs,
  };
}

// ---------- Router ----------

async function handleApi(req, res, pathname) {
  // pathname bu "/api" dan keyingi qism, masalan "/auth/login"
  const method = req.method.toUpperCase();

  if (method === "OPTIONS") {
    sendJson(res, 204, {});
    return;
  }

  try {
    // GET /api/state
    if (pathname === "/state" && method === "GET") {
      const state = await getFullState();
      return sendJson(res, 200, state);
    }

    // PUT /api/state
    if (pathname === "/state" && method === "PUT") {
      const body = await readBody(req);
      await saveFullState(body);
      return sendJson(res, 200, { ok: true });
    }

    // POST /api/auth/login
    if (pathname === "/auth/login" && method === "POST") {
      const body = await readBody(req);
      const result = await login(body);
      if (!result) return sendJson(res, 401, { error: "Login yoki parol noto'g'ri" });
      return sendJson(res, 200, result);
    }

    // POST /api/attendance/check-in
    if (pathname === "/attendance/check-in" && method === "POST") {
      const body = await readBody(req);
      const result = await attendanceCheck(body, "in");
      return sendJson(res, 200, result);
    }

    // POST /api/attendance/check-out
    if (pathname === "/attendance/check-out" && method === "POST") {
      const body = await readBody(req);
      const result = await attendanceCheck(body, "out");
      return sendJson(res, 200, result);
    }

    // POST /api/attendance/admin-check-in  (boshliq maket telefondan xodim
    // nomidan Keldi qiladi — GPS ham, FaceID ham talab qilinmaydi. Lokatsiya
    // yuborilmagani uchun jonli kuzatuv qatori yaratilmaydi: xodimning haqiqiy
    // telefoni sinxronda holatni ko'rib, GPS oqimini o'zi boshlaydi.)
    if (pathname === "/attendance/admin-check-in" && method === "POST") {
      const body = await readBody(req);
      const result = await attendanceCheck(body, "in", "admin");
      return sendJson(res, 200, result);
    }

    // POST /api/attendance/admin-check-out  (boshliq maket telefondan Ketdi)
    if (pathname === "/attendance/admin-check-out" && method === "POST") {
      const body = await readBody(req);
      const result = await attendanceCheck(body, "out", "admin");
      return sendJson(res, 200, result);
    }

    // POST /api/attendance/verify-face  (yuz tekshirib Keldi/Ketdi yozish)
    if (pathname === "/attendance/verify-face" && method === "POST") {
      const body = await readBody(req);
      const result = await faceCheck(body);
      return sendJson(res, result.status, result.data);
    }

    // POST /api/face-requests  (3 xatodan keyin boshliqqa so'rov)
    if (pathname === "/face-requests" && method === "POST") {
      const body = await readBody(req);
      const result = await createFaceRequest(body);
      return sendJson(res, result.status, result.data);
    }

    // GET /api/face-requests?status=pending
    if (pathname === "/face-requests" && method === "GET") {
      const url = new URL(req.url, "http://localhost");
      const status = url.searchParams.get("status") || "pending";
      const requests = await listFaceRequests(status);
      return sendJson(res, 200, { requests });
    }

    // GET /api/face-requests/photo?id=..  (boshliq modalni ochganda urinish surati)
    if (pathname === "/face-requests/photo" && method === "GET") {
      const url = new URL(req.url, "http://localhost");
      const id = Number(url.searchParams.get("id"));
      if (!id) return sendJson(res, 400, { error: "id majburiy" });
      const result = await faceRequestPhoto(id);
      return sendJson(res, result.status, result.data);
    }

    // GET /api/face-requests/mine?employeeId=..&date=YYYY-MM-DD  (mobil holat so'rovi)
    if (pathname === "/face-requests/mine" && method === "GET") {
      const url = new URL(req.url, "http://localhost");
      const employeeId = url.searchParams.get("employeeId");
      const date = url.searchParams.get("date") || nowParts().date;
      if (!employeeId) return sendJson(res, 400, { error: "employeeId majburiy" });
      const requests = await faceRequestStatus(employeeId, date);
      return sendJson(res, 200, { requests });
    }

    // POST /api/face-requests/decide  (boshliq: approve | reject)
    if (pathname === "/face-requests/decide" && method === "POST") {
      const body = await readBody(req);
      const result = await decideFaceRequest(body);
      return sendJson(res, result.status, result.data);
    }

    // POST /api/attendance/location  (mobil fon rejimidan davriy GPS ping)
    if (pathname === "/attendance/location" && method === "POST") {
      const body = await readBody(req);
      const employeeId = String(body.employeeId || "");
      const lat = body.lat != null ? Number(body.lat) : (body.location ? Number(body.location.lat) : null);
      const lng = body.lng != null ? Number(body.lng) : (body.location ? Number(body.location.lng) : null);
      if (!employeeId || lat == null || lng == null || Number.isNaN(lat) || Number.isNaN(lng)) {
        return sendJson(res, 400, { error: "employeeId, lat, lng majburiy" });
      }
      const inside = await upsertLiveLocation(employeeId, lat, lng);
      return sendJson(res, 200, { ok: true, inside: Boolean(inside) });
    }

    // GET /api/attendance/all  (web davriy yangilash uchun — faqat attendance)
    if (pathname === "/attendance/all" && method === "GET") {
      const state = await getFullState();
      return sendJson(res, 200, { attendance: state.attendance });
    }

    // GET /api/attendance?employeeId=..&date=YYYY-MM-DD
    if (pathname === "/attendance" && method === "GET") {
      const url = new URL(req.url, "http://localhost");
      const employeeId = url.searchParams.get("employeeId");
      const date = url.searchParams.get("date") || nowParts().date;
      if (!employeeId) return sendJson(res, 400, { error: "employeeId majburiy" });
      const result = await attendanceForEmployee(employeeId, date);
      return sendJson(res, 200, result);
    }

    // GET /api/employee?employeeId=..  (mobil o'z ma'lumotini yangilab turishi uchun)
    if (pathname === "/employee" && method === "GET") {
      const url = new URL(req.url, "http://localhost");
      const employeeId = url.searchParams.get("employeeId");
      if (!employeeId) return sendJson(res, 400, { error: "employeeId majburiy" });

      const [rows] = await pool.query("SELECT * FROM employees WHERE id = ? LIMIT 1", [employeeId]);
      if (!rows.length) return sendJson(res, 404, { error: "Xodim topilmadi" });

      const e = rows[0];
      let workplace = null;
      if (e.workplace_id) {
        const [wp] = await pool.query("SELECT * FROM workplaces WHERE id = ? LIMIT 1", [e.workplace_id]);
        if (wp.length) workplace = mapWorkplace(wp[0]);
      }
      return sendJson(res, 200, {
        id: e.id,
        firstName: e.first_name,
        lastName: e.last_name || "",
        login: e.login,
        status: e.status || "active",
        workplaceId: e.workplace_id || "",
        workplace,
      });
    }

    // GET /api/attendance/today?employeeId=..
    if (pathname === "/attendance/today" && method === "GET") {
      const url = new URL(req.url, "http://localhost");
      const employeeId = url.searchParams.get("employeeId");
      if (!employeeId) return sendJson(res, 400, { error: "employeeId majburiy" });
      const result = await attendanceForEmployee(employeeId, nowParts().date);
      return sendJson(res, 200, result);
    }

    // GET /api/health
    if (pathname === "/health" && method === "GET") {
      await pool.query("SELECT 1");
      return sendJson(res, 200, { ok: true, service: "EntryX API" });
    }

    return sendJson(res, 404, { error: "Not found", path: pathname });
  } catch (error) {
    console.error("API error:", error.message);
    return sendJson(res, 500, { error: error.message || "Server error" });
  }
}

module.exports = { handleApi };
