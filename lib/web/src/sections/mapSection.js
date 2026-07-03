import { activeMapEmployees, saveState, todayRecordFor } from "../data.js";
import { fullName } from "../utils.js";
import { escapeHtml } from "../components/modal.js";

let map;
let workplaceLayers = {}; // { id: { marker, circle } }
let employeeMarkers = [];

export function renderMapSection(state) {
  return `
    <section class="map-layout">
      <div class="map-board" id="map-container" aria-label="Xodimlar xaritasi">
        <div id="leaflet-map" style="width: 100%; height: 100%;"></div>
        
        <button class="map-toggle-btn expand-map" id="expandMap" title="To'liq ekran">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
        </button>
        
        <button class="map-toggle-btn shrink-map" id="shrinkMap" title="Kichraytirish">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="10" y1="14" x2="3" y2="21"/></svg>
        </button>
      </div>
      <aside class="map-side">
        <div class="map-employees-list">
          ${activeMapEmployees(state).map((item) => sideItem(state, item.employee)).join("") || `<div class="panel"><div class="panel-body">Xaritada xodim yo'q</div></div>`}
        </div>
      </aside>
    </section>
  `;
}

export function bindMapSection(root, state, ui, render) {
  const expandBtn = root.querySelector("#expandMap");
  const shrinkBtn = root.querySelector("#shrinkMap");
  const layout = root.querySelector(".map-layout");

  const workplaces = state.workplaces;
  const activeWpId = state.activeWorkplaceId || workplaces[0].id;
  const activeWp = workplaces.find(w => w.id === activeWpId) || workplaces[0];

  // Initialize Map
  if (map) {
    map.remove();
  }

  map = L.map('leaflet-map').setView([activeWp.lat, activeWp.lng], 15);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);

  // Render all workplaces
  workplaceLayers = {};
  workplaces.forEach(wp => {
    const isActive = wp.id === activeWpId;
    const circle = L.circle([wp.lat, wp.lng], {
      color: isActive ? '#155dfc' : '#94a3b8',
      fillColor: isActive ? '#155dfc' : '#cbd5e1',
      fillOpacity: isActive ? 0.15 : 0.1,
      radius: wp.radius
    }).addTo(map);

    const marker = L.marker([wp.lat, wp.lng], { draggable: false }).addTo(map);
    
    if (wp.name) {
      marker.bindPopup(`<b>${escapeHtml(wp.name)}</b>`);
    }

    workplaceLayers[wp.id] = { marker, circle };
  });

  // Employee Markers
  const activeEmployees = activeMapEmployees(state);
  employeeMarkers.forEach(m => m.remove());
  employeeMarkers = [];

  activeEmployees.forEach(item => {
    // Endi faqat real location ishlatiladi (mobil GPS'dan, jonli yangilanadi).
    const loc = item.record.location;
    const lat = loc?.lat;
    const lng = loc?.lng;
    const outside = loc && loc.inside === false; // radius tashqarisiga chiqib ketgan
    const live = loc && loc.live === true;

    if (lat && lng) {
      const icon = L.divIcon({
        className: 'custom-div-icon',
        html: `<div class="map-marker-leaflet ${outside ? "outside" : ""}">
                <img src="${item.employee.photo}" alt="${escapeHtml(fullName(item.employee))}" />
                <span>${escapeHtml(item.employee.firstName)}</span>
               </div>`,
        iconSize: [50, 50],
        iconAnchor: [25, 50]
      });

      const statusText = outside
        ? "⚠️ Ish joyi hududidan tashqarida"
        : `${item.record.checkIn} dan beri ish joyida`;
      const liveText = live ? "<br><small>Jonli joylashuv</small>" : "";

      const m = L.marker([lat, lng], { icon }).addTo(map)
        .bindPopup(`<b>${escapeHtml(fullName(item.employee))}</b><br>${statusText}${liveText}`);
      employeeMarkers.push(m);
    }
  });

  // Events
  expandBtn?.addEventListener("click", () => {
    layout?.classList.add("is-fullscreen");
    setTimeout(() => map.invalidateSize(), 300);
  });

  shrinkBtn?.addEventListener("click", () => {
    layout?.classList.remove("is-fullscreen");
    setTimeout(() => map.invalidateSize(), 300);
  });
}

function sideItem(state, employee) {
  const record = todayRecordFor(state, employee.id);

  return `
    <div class="map-employee">
      <img class="avatar small" src="${employee.photo}" alt="${escapeHtml(fullName(employee))}" />
      <div>
        <strong>${escapeHtml(fullName(employee))}</strong>
        <span>${record?.checkIn || "-"} dan beri ishda</span>
        <span>${escapeHtml(record?.location?.label || "Hozirgi joylashuv")}</span>
      </div>
    </div>
  `;
}
