export function pad(value) {
  return String(value).padStart(2, "0");
}

export function formatDateInput(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayKey() {
  return formatDateInput(new Date());
}

export function addDays(date, amount) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

export function dateRange(from, to) {
  const dates = [];
  const cursor = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);

  while (cursor <= end) {
    dates.push(formatDateInput(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  return dates;
}

export function shortDate(dateValue) {
  const date = new Date(`${dateValue}T00:00:00`);
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}`;
}

export function fullDate(dateValue) {
  const date = new Date(`${dateValue}T00:00:00`);
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

export function parseTime(time) {
  if (!time) return null;
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function minutesBetween(start, end) {
  const startMinutes = parseTime(start);
  const endMinutes = parseTime(end);

  if (startMinutes === null || endMinutes === null) return 0;
  return Math.max(0, endMinutes - startMinutes);
}

export function formatHours(minutes) {
  if (!minutes) return "0 soat";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} soat ${rest} daq` : `${hours} soat`;
}

export function currency(value) {
  return `${new Intl.NumberFormat("uz-UZ").format(Math.round(value))} so'm`;
}

export function fullName(employee) {
  return [employee.firstName, employee.lastName].filter(Boolean).join(" ");
}

export function createId(prefix) {
  if (window.crypto && window.crypto.randomUUID) {
    return `${prefix}-${window.crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function isWithin(dateValue, from, to) {
  return dateValue >= from && dateValue <= to;
}

export function yesterdayKey() {
  return formatDateInput(addDays(new Date(), -1));
}

export function formatPhone(value) {
  let digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("998")) {
    digits = digits.substring(3);
  }
  digits = digits.substring(0, 9);

  if (digits.length === 0) return "";

  let result = "+998";
  if (digits.length > 0) result += " " + digits.substring(0, 2);
  if (digits.length > 2) result += " " + digits.substring(2, 5);
  if (digits.length > 5) result += " " + digits.substring(5, 7);
  if (digits.length > 7) result += " " + digits.substring(7, 9);

  return result;
}

export async function validateEmployeePhoto(file) {
  if (!file) {
    throw new Error("Rasm majburiy.");
  }

  if (!file.type.startsWith("image/")) {
    throw new Error("Faqat rasm fayli yuklanadi.");
  }

  const dataUrl = await readFile(file);
  const image = await loadImage(dataUrl);

  if (image.naturalWidth < 180 || image.naturalHeight < 180) {
    throw new Error("Rasm sifati past. Yuz aniqroq ko'ringan rasm yuklang.");
  }

  if ("FaceDetector" in window) {
    const detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
    const bitmap = await createImageBitmap(file);
    const faces = await detector.detect(bitmap);

    if (!faces.length) {
      throw new Error("Rasmda inson yuzi aniqlanmadi.");
    }
  }

  return dataUrl;
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Rasmni o'qib bo'lmadi."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Rasm ochilmadi."));
    image.src = src;
  });
}
