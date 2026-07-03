// EntryX yuz tekshiruvi (FaceID) moduli.
// Sof JavaScript (WASM backend) — qo'shimcha dastur o'rnatish talab qilinmaydi.
// Xodim profil rasmidan "descriptor" (128 sonlik yuz izi) hisoblanadi va
// employees.face_descriptor da keshlanadi. Mobil yuborgan rasm bilan
// Euclidean masofa solishtiriladi: masofa <= THRESHOLD bo'lsa yuz mos.
const path = require("path");
const crypto = require("crypto");
const tf = require("@tensorflow/tfjs");
const wasm = require("@tensorflow/tfjs-backend-wasm");
const faceapi = require("@vladmandic/face-api/dist/face-api.node-wasm.js");
const jpeg = require("jpeg-js");
const { PNG } = require("pngjs");
const { pool } = require("./db");

// Shu masofadan kichik bo'lsa "bir xil odam" deb hisoblanadi.
// 0.6 — bu model uchun standart qiymat (har xil odamlar odatda 0.65+ chiqadi).
// Qattiqroq qilish uchun kichraytiring (masalan 0.5), yumshatish uchun oshiring.
const THRESHOLD = Number(process.env.FACE_THRESHOLD || 0.6);

// Katta rasmlar aniqlashdan oldin shu o'lchamgacha kichraytiriladi (tezlik uchun)
const MAX_SIDE = 640;

const MODEL_PATH = path.join(__dirname, "..", "..", "node_modules", "@vladmandic", "face-api", "model");
const WASM_PATH = path.join(__dirname, "..", "..", "node_modules", "@tensorflow", "tfjs-backend-wasm", "dist") + path.sep;

let readyPromise = null;

// Modellarni birinchi so'rovda bir marta yuklaydi (~2-3 soniya)
function ensureReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      wasm.setWasmPaths(WASM_PATH);
      try {
        await tf.setBackend("wasm");
      } catch {
        await tf.setBackend("cpu"); // zaxira: sekinroq, lekin ishlaydi
      }
      await tf.ready();
      await faceapi.nets.ssdMobilenetv1.loadFromDisk(MODEL_PATH);
      await faceapi.nets.faceLandmark68Net.loadFromDisk(MODEL_PATH);
      await faceapi.nets.faceRecognitionNet.loadFromDisk(MODEL_PATH);
      console.log(`EntryX FaceID tayyor (backend: ${tf.getBackend()}, threshold: ${THRESHOLD})`);
    })();
    readyPromise.catch(() => { readyPromise = null; }); // xatoda keyingi urinishga ruxsat
  }
  return readyPromise;
}

// data URL ("data:image/jpeg;base64,...") -> {data: RGBA, width, height} yoki null
function decodeDataUrl(dataUrl) {
  const match = /^data:image\/([a-z+.-]+);base64,(.+)$/i.exec(String(dataUrl || ""));
  if (!match) return null;
  const type = match[1].toLowerCase();
  const buf = Buffer.from(match[2], "base64");
  try {
    if (type === "jpeg" || type === "jpg") {
      return jpeg.decode(buf, { useTArray: true, maxMemoryUsageInMB: 1024 });
    }
    if (type === "png") {
      const png = PNG.sync.read(buf);
      return { data: png.data, width: png.width, height: png.height };
    }
  } catch {
    return null;
  }
  return null; // svg va boshqa formatlarda yuz izlanmaydi
}

// RGBA buffer -> RGB int32 tensor
function toTensor(decoded) {
  const { width, height, data } = decoded;
  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    rgb[j] = data[i];
    rgb[j + 1] = data[i + 1];
    rgb[j + 2] = data[i + 2];
  }
  return tf.tensor3d(rgb, [height, width, 3], "int32");
}

// Bir vaqtda bitta inference (parallel bildirishnomalarda xotirani asrash uchun navbat)
let queue = Promise.resolve();
function enqueue(job) {
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
}

// Katta rasmni MAX_SIDE gacha kichraytiradi (asl tensor dispose qilinadi)
function downscale(tensor) {
  const [h, w] = tensor.shape;
  const scale = MAX_SIDE / Math.max(h, w);
  if (scale >= 1) return tensor;
  const resized = tf.tidy(() =>
    tf.image.resizeBilinear(tensor.toFloat(), [Math.round(h * scale), Math.round(w * scale)])
  );
  tensor.dispose();
  return resized;
}

// Rasmni 90°/180°/270° buradi (yangi tensor qaytaradi, aslini saqlaydi)
function rotate(tensor, turns) {
  return tf.tidy(() => {
    if (turns === 2) return tensor.reverse([0, 1]);
    const transposed = tensor.transpose([1, 0, 2]);
    return turns === 1 ? transposed.reverse(1) : transposed.reverse(0);
  });
}

async function detectDescriptor(tensor) {
  const result = await faceapi
    .detectSingleFace(tensor, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.4 }))
    .withFaceLandmarks()
    .withFaceDescriptor();
  return result ? Array.from(result.descriptor) : null;
}

// Rasmni 4 orientatsiyada (0°/90°/270°/180°) ko'rib chiqadi. Har topilgan
// descriptor uchun onDescriptor chaqiriladi; u true qaytarsa qidiruv to'xtaydi.
// Telefon rasmlari EXIF tufayli yon o'girilgan bo'lishi mumkin — yon o'girilgan
// yuz ba'zan "topiladi" lekin descriptori noto'g'ri chiqadi, shuning uchun
// mos kelmasa ham boshqa burilishlarni sinab ko'ramiz.
async function searchDescriptors(dataUrl, onDescriptor) {
  await ensureReady();
  const decoded = decodeDataUrl(dataUrl);
  if (!decoded) return { anyFace: false, matched: false };

  return enqueue(async () => {
    const base = downscale(toTensor(decoded));
    let anyFace = false;
    try {
      for (const turns of [0, 1, 3, 2]) {
        const tensor = turns === 0 ? base : rotate(base, turns);
        try {
          const descriptor = await detectDescriptor(tensor);
          if (descriptor) {
            anyFace = true;
            if (await onDescriptor(descriptor)) return { anyFace, matched: true };
          }
        } finally {
          if (turns !== 0) tensor.dispose();
        }
      }
      return { anyFace, matched: false };
    } finally {
      base.dispose();
    }
  });
}

// Rasmdan birinchi topilgan yuz descriptorini oladi (profil rasmi uchun).
async function descriptorFromDataUrl(dataUrl) {
  let found = null;
  await searchDescriptors(dataUrl, async (descriptor) => {
    found = descriptor;
    return true;
  });
  return found;
}

function sha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

// Profil rasmi descriptorini keshdan oladi yoki hisoblab keshlaydi.
// Natija: {descriptor} | {error: 'no_photo' | 'no_face_in_profile'}
async function profileDescriptor(employeeRow) {
  const photo = employeeRow.photo || "";
  if (!photo.startsWith("data:image/")) return { error: "no_photo" };
  // Generatsiya qilingan SVG avatar — haqiqiy rasm emas
  if (photo.startsWith("data:image/svg")) return { error: "no_photo" };

  const hash = sha256(photo);
  if (employeeRow.face_photo_hash === hash && employeeRow.face_descriptor) {
    try {
      const cached = JSON.parse(employeeRow.face_descriptor);
      if (Array.isArray(cached) && cached.length) return { descriptor: cached };
    } catch {
      // kesh buzilgan — qayta hisoblaymiz
    }
  }

  const descriptor = await descriptorFromDataUrl(photo);
  if (!descriptor) return { error: "no_face_in_profile" };

  await pool.query(
    "UPDATE employees SET face_descriptor = ?, face_photo_hash = ? WHERE id = ?",
    [JSON.stringify(descriptor), hash, employeeRow.id]
  );
  return { descriptor };
}

function euclideanDistance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

// Asosiy tekshiruv. Yuborilgan rasmni barcha orientatsiyalarda profil bilan
// solishtiradi — bittasi chegaradan o'tsa yetarli (to'g'ri holat birinchi
// tekshirilgani uchun oddiy holatda bitta urinishda tugaydi). Natija:
//   { verified: true,  distance }
//   { verified: false, distance?, reason: 'no_photo'|'no_face_in_profile'|'no_face_in_capture'|'mismatch' }
async function verifyFace(employeeRow, capturedDataUrl) {
  const profile = await profileDescriptor(employeeRow);
  if (profile.error) return { verified: false, reason: profile.error };

  let best = null;
  const result = await searchDescriptors(capturedDataUrl, async (descriptor) => {
    const distance = euclideanDistance(profile.descriptor, descriptor);
    if (best == null || distance < best) best = distance;
    return distance <= THRESHOLD;
  });

  if (result.matched) return { verified: true, distance: best };
  if (!result.anyFace) return { verified: false, reason: "no_face_in_capture" };
  return { verified: false, distance: best, reason: "mismatch" };
}

// Server ishga tushishi bilan modellarni oldindan yuklaymiz — birinchi
// Keldi/Ketdi so'rovi ham tez ishlashi uchun (fonda, xato bo'lsa jim o'tadi)
ensureReady().catch(() => {});

module.exports = { verifyFace, THRESHOLD };
