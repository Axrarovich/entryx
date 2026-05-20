import { createId } from "../utils.js";
import { closeModal, confirmAction, escapeHtml, openModal, showAlert } from "../components/modal.js";
import { saveState } from "../data.js";

const icons = {
  edit: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>`,
  delete: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>`,
  expand: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>`,
  shrink: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>`,
  locate: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="1" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="23"/><line x1="1" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="23" y2="12"/></svg>`,
};

export function renderWorkplacesSection(state) {
  const rows = (state.workplaces || []).map((wp) => row(wp)).join("");

  return `
    <section class="panel">
      <div class="panel-head">
        <h2 class="panel-title">Ish joylari</h2>
        <button class="button" type="button" data-add-workplace>Yangi ish joyi</button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Nomi</th>
              <th>Koordinatalar</th>
              <th>Radius (m)</th>
              <th>Amallar</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
  `;
}

export function bindWorkplacesSection(root, state, ui, render) {
  root.querySelector("[data-add-workplace]").addEventListener("click", () => {
    openWorkplaceModal(state, null, render);
  });

  root.querySelectorAll("[data-edit-workplace]").forEach((button) => {
    button.addEventListener("click", () => {
      const wp = state.workplaces.find((item) => item.id === button.dataset.editWorkplace);
      openWorkplaceModal(state, wp, render);
    });
  });

  root.querySelectorAll("[data-delete-workplace]").forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.deleteWorkplace;
      const wp = state.workplaces.find(item => item.id === id);

      if (state.workplaces.length <= 1) {
        showAlert("Taqiq", "Kamida bitta ish joyi bo'lishi kerak.");
        return;
      }

      confirmAction({
        title: "Ish joyini o'chirish",
        message: `Haqiqatan ham "${wp.name}" ish joyini o'chirmoqchimisiz?`,
        onConfirm: () => {
          state.workplaces = state.workplaces.filter((item) => item.id !== id);
          if (state.activeWorkplaceId === id) {
            state.activeWorkplaceId = state.workplaces[0].id;
          }
          saveState(state);
          render();
        }
      });
    });
  });
}

function row(wp) {
  return `
    <tr>
      <td><strong>${escapeHtml(wp.name)}</strong></td>
      <td>${wp.lat.toFixed(6)}, ${wp.lng.toFixed(6)}</td>
      <td>${wp.radius}</td>
      <td>
        <span class="row-actions">
          <button class="icon-button" type="button" data-edit-workplace="${wp.id}" title="Tahrirlash">${icons.edit}</button>
          <button class="icon-button delete" type="button" data-delete-workplace="${wp.id}" title="O'chirish">${icons.delete}</button>
        </span>
      </td>
    </tr>
  `;
}

function openWorkplaceModal(state, wp, render) {
  const isEdit = Boolean(wp);
  const initialLat = wp?.lat || 41.3111;
  const initialLng = wp?.lng || 69.2797;
  const initialRadius = wp?.radius || 100;

  const body = `
    <form data-workplace-form>
      <div class="form-grid">
        <label class="field" style="grid-column: span 1;">
          <span>Nomi</span>
          <input name="name" value="${escapeHtml(wp?.name || "")}" placeholder="Masalan: Bosh ofis" required />
        </label>
        <label class="field" style="grid-column: span 1;">
          <span>Radius (metrda)</span>
          <input name="radius" type="number" min="1" value="${initialRadius}" required />
        </label>
        
        <input type="hidden" name="lat" value="${initialLat}">
        <input type="hidden" name="lng" value="${initialLng}">

        <div class="field" style="grid-column: span 2;">
          <span>Xaritadan manzilni tanlang</span>
          <div class="map-container-relative" data-map-container>
            <button type="button" class="map-toggle-btn" data-toggle-fullscreen title="Butun ekranda ochish">
              ${icons.expand}
            </button>
            <button type="button" class="map-toggle-btn" data-locate-me title="Turgan joyni aniqlash" style="top: 64px;">
              ${icons.locate}
            </button>
            <div id="modal-map" style="width: 100%; height: 300px; border-radius: 8px; border: 1px solid #e2e8f0; margin-top: 8px;"></div>
          </div>
        </div>
      </div>
      <div class="form-actions" style="margin-top: 24px;">
        <button class="button secondary" type="button" data-modal-close>Bekor qilish</button>
        <button class="button" type="submit">Saqlash</button>
      </div>
    </form>
  `;

  const dialog = openModal(isEdit ? "Ish joyini tahrirlash" : "Yangi ish joyi", body);
  
  // Initialize Leaflet Map
  setTimeout(() => {
    const mapEl = document.getElementById('modal-map');
    if (!mapEl) return;

    const modalMap = L.map('modal-map').setView([initialLat, initialLng], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap'
    }).addTo(modalMap);

    const marker = L.marker([initialLat, initialLng], { draggable: true }).addTo(modalMap);
    const circle = L.circle([initialLat, initialLng], {
      color: '#155dfc',
      fillColor: '#155dfc',
      fillOpacity: 0.15,
      radius: initialRadius
    }).addTo(modalMap);

    const updateCoords = (lat, lng) => {
      dialog.querySelector('input[name="lat"]').value = lat;
      dialog.querySelector('input[name="lng"]').value = lng;
      marker.setLatLng([lat, lng]);
      circle.setLatLng([lat, lng]);
    };

    marker.on('drag', (e) => {
      const pos = e.target.getLatLng();
      circle.setLatLng(pos);
    });

    marker.on('dragend', (e) => {
      const pos = e.target.getLatLng();
      updateCoords(pos.lat, pos.lng);
    });

    modalMap.on('click', (e) => {
      updateCoords(e.latlng.lat, e.latlng.lng);
    });

    const radiusInput = dialog.querySelector('input[name="radius"]');
    radiusInput.addEventListener('input', (e) => {
      circle.setRadius(Number(e.target.value) || 0);
    });

    // Locate me logic
    const locateBtn = dialog.querySelector('[data-locate-me]');
    locateBtn.addEventListener('click', () => {
      if (!navigator.geolocation) {
        showAlert("Xatolik", "Brauzeringiz geolokatsiyani qo'llab-quvvatlamaydi.");
        return;
      }
      
      locateBtn.style.opacity = '0.5';
      locateBtn.style.pointerEvents = 'none';
      
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          updateCoords(latitude, longitude);
          modalMap.setView([latitude, longitude], 17);
          locateBtn.style.opacity = '1';
          locateBtn.style.pointerEvents = 'auto';
        },
        (error) => {
          console.error(error);
          showAlert("Xatolik", "Joylashuvni aniqlashda xatolik yuz berdi.");
          locateBtn.style.opacity = '1';
          locateBtn.style.pointerEvents = 'auto';
        },
        { enableHighAccuracy: true }
      );
    });

    // Fullscreen toggle logic
    const container = dialog.querySelector('[data-map-container]');
    const toggleBtn = dialog.querySelector('[data-toggle-fullscreen]');
    
    toggleBtn.addEventListener('click', () => {
      const isFullscreen = container.classList.toggle('is-fullscreen');
      toggleBtn.innerHTML = isFullscreen ? icons.shrink : icons.expand;
      toggleBtn.title = isFullscreen ? "Kichraytirish" : "Butun ekranda ochish";
      
      // Update map size after transition
      setTimeout(() => {
        modalMap.invalidateSize();
      }, 10);
    });

    // Fix for Leaflet in dynamic containers
    modalMap.invalidateSize();
  }, 100);

  dialog.querySelector("[data-workplace-form]").addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const payload = {
      id: wp?.id || createId("wp"),
      name: String(data.get("name")).trim(),
      lat: Number(data.get("lat")),
      lng: Number(data.get("lng")),
      radius: Number(data.get("radius")),
    };

    if (isEdit) {
      state.workplaces = state.workplaces.map((item) => (item.id === wp.id ? payload : item));
    } else {
      if (!state.workplaces) state.workplaces = [];
      state.workplaces.push(payload);
    }

    saveState(state);
    closeModal();
    render();
  });
}
