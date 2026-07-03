import { API_BASE_URL } from "../config.js";
import { closeModal, escapeHtml, openModal, showAlert } from "../components/modal.js";
import { getPosition } from "../data.js";
import { fullName } from "../utils.js";

// FaceID bildirishnomalari — mobil ilovada yuz 3 marta tasdiqlanmaganda keladi.
// Boshliq qabul qilsa so'rovda saqlangan Kelgan/Ketgan vaqti bazaga yoziladi,
// rad etsa hech narsa yozilmaydi.
// 'geo' turi — xodim ish payti hudud radiusidan chiqib ketganda keladigan
// ogohlantirish: Qabul qilish ro'yxatdan o'chiradi, Rad etish esa faqat
// modalni yopadi (so'rov ro'yxatda qoladi).
// 'net' turi — xodim "Keldi" holatida telefonidan GPS kelmay qolganda
// (internet/GPS o'chirilgan) keladigan ogohlantirish — geo kabi ishlaydi.

// Urinish suratlari keshi (so'rov id -> data URL). Surat ro'yxat bilan kelmaydi
// (og'ir), modal ochilganda alohida yuklanadi. Bir marta yuklangach keshda qoladi,
// shuning uchun modalni yopib qayta ochganda darrov ko'rinadi (qayta fetch shart
// emas). Qaror qabul qilinib so'rov ro'yxatdan o'chsa, kesh ham tozalanadi.
const attemptPhotoCache = new Map();

function pruneAttemptCache(state) {
  const alive = new Set((state.faceRequests || []).map((r) => String(r.id)));
  for (const id of attemptPhotoCache.keys()) {
    if (!alive.has(String(id))) attemptPhotoCache.delete(id);
  }
}

// Suratni butun ekranga ochadi (bosilganda yopiladi yoki Esc bilan)
function openLightbox(src) {
  if (!src) return;
  const overlay = document.createElement("div");
  overlay.className = "photo-lightbox";
  overlay.innerHTML = `<img src="${src}" alt="" />`;
  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (event) => {
    if (event.key === "Escape") close();
  };
  overlay.addEventListener("click", close);
  document.addEventListener("keydown", onKey);
  document.body.appendChild(overlay);
}

function renderAttemptPhoto(requestId, photo) {
  // Closure'dagi (yopilib qolgan) modal emas — hozir ochiq turgan modalning shu
  // so'rovga tegishli katakchasini topamiz. Bu eski fetch yangi modalni buzishining
  // (race) oldini oladi.
  const box = document.querySelector(`[data-attempt-photo][data-req-id="${requestId}"]`);
  if (!box) return;
  box.innerHTML = photo
    ? `<img src="${photo}" alt="Kamera surati" />`
    : `<span class="request-attempt-empty">Surat yuborilmagan</span>`;
}

export function renderRequestsSection(state) {
  const requests = state.faceRequests || [];

  if (!requests.length) {
    return `
      <section class="panel">
        <div class="panel-head">
          <h2 class="panel-title">Bildirishnomalar</h2>
        </div>
        <div class="requests-empty">
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
          <p>Hozircha bildirishnomalar yo'q</p>
          <span>Xodimning yuzi tasdiqlanmasa, ish vaqtida hududdan tashqarida bo'lsa yoki telefoni bilan aloqa uzilsa shu yerga bildirishnoma keladi.</span>
        </div>
      </section>
    `;
  }

  const items = requests.map((request) => requestItem(state, request)).join("");

  return `
    <section class="panel">
      <div class="panel-head">
        <h2 class="panel-title">Bildirishnomalar</h2>
        <span class="requests-count">${requests.length} ta so'rov</span>
      </div>
      <div class="requests-list">${items}</div>
    </section>
  `;
}

function requestItem(state, request) {
  const employee = state.employees.find((item) => item.id === request.employeeId);
  if (!employee) return "";

  const position = getPosition(state, employee.positionId);
  const isGeo = request.type === "geo";
  const isNet = request.type === "net";
  const isIn = request.type === "in";
  const badge = isNet
    ? `<span class="request-type is-net">Aloqa uzildi</span>`
    : isGeo
      ? `<span class="request-type is-geo">Hududda emas</span>`
      : `<span class="request-type ${isIn ? "is-in" : "is-out"}">${isIn ? "Kelgan" : "Ketgan"}</span>`;

  return `
    <button type="button" class="request-item" data-request-id="${request.id}">
      <img class="request-avatar" src="${employee.photo || ""}" alt="${escapeHtml(fullName(employee))}" />
      <div class="request-info">
        <strong>${escapeHtml(fullName(employee))}</strong>
        <span>${escapeHtml(position?.name || "Lavozim belgilanmagan")}</span>
      </div>
      <div class="request-meta">
        ${badge}
        <span class="request-time">${escapeHtml(request.date)} • ${escapeHtml(request.time)}</span>
      </div>
    </button>
  `;
}

export function bindRequestsSection(root, state, ui, render) {
  pruneAttemptCache(state);
  root.querySelectorAll("[data-request-id]").forEach((button) => {
    button.addEventListener("click", () => {
      const request = (state.faceRequests || []).find(
        (item) => String(item.id) === button.dataset.requestId
      );
      if (request) openDecisionModal(state, request, render);
    });
  });
}

function openDecisionModal(state, request, render) {
  const employee = state.employees.find((item) => item.id === request.employeeId);
  const position = employee ? getPosition(state, employee.positionId) : null;
  const isGeo = request.type === "geo";
  const isNet = request.type === "net";
  const isIn = request.type === "in";

  const badge = isNet
    ? `<span class="request-type is-net">Aloqa uzildi</span>`
    : isGeo
      ? `<span class="request-type is-geo">Hududda emas</span>`
      : `<span class="request-type ${isIn ? "is-in" : "is-out"}">${isIn ? "Kelgan" : "Ketgan"}</span>`;
  const question = isNet
    ? "Xodim bilan aloqa uzuldi. Tasdiqlaysizmi?"
    : isGeo
      ? "Xodim hududda emas. Tasdiqlaysizmi?"
      : "FaceID aniqlanmadi. Qabul qilasizmi?";

  // FaceID so'rovida profil rasmi va kameradan olingan urinish surati yonma-yon
  // ko'rsatiladi — boshliq aynan xodimning o'zi urinayotganini tekshirishi uchun.
  // Surat ro'yxat bilan kelmaydi (og'ir) — modal ochilganda alohida yuklanadi.
  const isFace = !isGeo && !isNet;
  const photoBlock = isFace
    ? `
      <div class="request-compare">
        <figure>
          <img src="${employee?.photo || ""}" alt="" />
          <figcaption>Profil rasmi</figcaption>
        </figure>
        <figure>
          <div class="request-attempt" data-attempt-photo data-req-id="${request.id}">
            <span class="request-attempt-empty">Yuklanmoqda...</span>
          </div>
          <figcaption>Kamera surati</figcaption>
        </figure>
      </div>
    `
    : `<img class="request-modal-avatar" src="${employee?.photo || ""}" alt="" />`;

  const body = `
    <div class="request-modal-content">
      ${photoBlock}
      <h3>${escapeHtml(employee ? fullName(employee) : "Xodim")}</h3>
      <p class="request-modal-position">${escapeHtml(position?.name || "")}</p>
      <div class="request-modal-detail">
        ${badge}
        <span>${escapeHtml(request.date)} • ${escapeHtml(request.time)}</span>
      </div>
      <p class="request-modal-question">${question}</p>
    </div>
    <div class="sticky-footer is-centered">
      <button class="button danger" type="button" data-reject-request>Rad etish</button>
      <button class="button" type="button" data-approve-request>Qabul qilish</button>
    </div>
  `;

  const dialog = openModal(
    isNet ? "Aloqa ogohlantirishi" : isGeo ? "Hudud ogohlantirishi" : "FaceID so'rovi",
    body,
    { variant: "modal-confirm" }
  );

  if (isFace) {
    // Ikkala surat (profil rasmi va kamera surati) ustiga bosilganda butun
    // ekranga ochiladi. Delegatsiya — kamera surati keyin yuklansa ham ishlaydi.
    dialog.querySelector(".request-compare")?.addEventListener("click", (event) => {
      const img = event.target.closest("img");
      if (img?.src) openLightbox(img.src);
    });

    if (attemptPhotoCache.has(request.id)) {
      // Avval yuklangan — darrov ko'rsatamiz (qayta fetch shart emas)
      renderAttemptPhoto(request.id, attemptPhotoCache.get(request.id));
    } else {
      fetch(`${API_BASE_URL}/face-requests/photo?id=${request.id}`)
        .then((res) => (res.ok ? res.json() : { photo: null }))
        .catch(() => ({ photo: null }))
        .then(({ photo }) => {
          // Muvaffaqiyatli suratni keshlaymiz; xato/bo'sh bo'lsa keshlamaymiz —
          // keyingi ochilishda qayta urinadi.
          if (photo) attemptPhotoCache.set(request.id, photo);
          renderAttemptPhoto(request.id, photo);
        });
    }
  }

  const decide = async (action) => {
    const buttons = dialog.querySelectorAll("[data-approve-request], [data-reject-request]");
    buttons.forEach((btn) => { btn.disabled = true; });
    try {
      const res = await fetch(`${API_BASE_URL}/face-requests/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: request.id, action }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Server xatosi: ${res.status}`);
      }
      // Mahalliy ro'yxatdan olib tashlaymiz — server keyingi sinxronda tasdiqlaydi
      state.faceRequests = (state.faceRequests || []).filter((item) => item.id !== request.id);
      attemptPhotoCache.delete(request.id);
      closeModal();
      render();
    } catch (error) {
      closeModal();
      showAlert("Xatolik", error.message || "So'rovni bajarib bo'lmadi.");
    }
  };

  dialog.querySelector("[data-approve-request]").addEventListener("click", () => decide("approve"));
  // Geo va net ogohlantirishlarida Rad etish qaror emas — shunchaki modalni
  // yopadi, so'rov ro'yxatda qoladi.
  dialog.querySelector("[data-reject-request]").addEventListener("click", () => {
    if (isGeo || isNet) {
      closeModal();
      return;
    }
    decide("reject");
  });
}
