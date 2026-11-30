'use strict';
const FUEL_LABEL = { gas: '휘발유', diesel: '경유', lpg: 'LPG' };
// 착한가격업소 업종 → 화면 분류(칩 이름, 지도 아이콘)
const CAT_GROUP = { '한식': '한식', '중식': '중식', '일식': '일식', '양식': '양식', '기타요식업': '분식·기타', '베이커리': '카페·빵', '커피': '카페·빵',
  '미용업': '이·미용', '이용업': '이·미용', '세탁업': '세탁', '숙박업': '숙박', '목욕업': '목욕', '기타비요식업': '기타' };
const CAT_ICON = { '한식': '🍚', '중식': '🥟', '일식': '🍣', '양식': '🍝', '분식·기타': '🍜', '카페·빵': '🥐', '이·미용': '💇', '세탁': '👕', '숙박': '🛏️', '목욕': '♨️', '기타': '🏷️' };
const groupOf = (cat) => CAT_GROUP[cat] || (/비요식/.test(cat) ? '기타' : /요식|식/.test(cat) ? '분식·기타' : '기타');

const state = { mode: 'oil', fuel: 'gas', cat: '전체', sort: 'price', me: null, sel: null, stations: [], shops: [] };
const $ = (s) => document.querySelector(s);

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

const map = L.map('map', { zoomControl: false, attributionControl: true }).setView([36.815, 127.14], 12);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, attribution: '&copy; OpenStreetMap',
}).addTo(map);
L.control.zoom({ position: 'bottomright' }).addTo(map);
const layer = L.layerGroup().addTo(map);
let lastFar = null;
map.on('zoomend', () => { const far = map.getZoom() < 14; if (far !== lastFar) { lastFar = far; render(); } });
let meMarker = null;

function distKm(a, b) {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const won = (n) => n.toLocaleString('ko-KR');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shortName = (n) => n.replace(/^\s*(\(주\)|㈜|주식회사)\s*/, '');
const bare = (n) => n.replace(/\(주\)|㈜|주식회사|\s/g, '').toLowerCase();
const sameName = (a, b) => bare(a) === bare(b);
const distText = (d) => (d != null ? `${d < 1 ? Math.round(d * 1000) + 'm' : d.toFixed(1) + 'km'} · ` : '');
const shortAddr = (a) => a.replace(/^(충청남도 )?천안시 /, '');
const fullAddr = (s) => (s.addr.startsWith('충청남도') ? s.addr : '충청남도 ' + s.addr).replace(/\s+/g, ' ').trim();
const minPrice = (s) => Math.min(...s.menus.map((m) => m[1]).filter((p) => p > 0), Infinity);

function render() {
  if (state.mode === 'oil') renderOil(); else renderGood();
}

// ───────── 천안사랑카드 주유소 ─────────
function visibleOil() {
  const f = state.fuel;
  const rows = state.stations.filter((s) => s[f]).map((s) => ({ ...s, d: state.me ? distKm(state.me, s) : null }));
  const byPrice = [...rows].sort((a, b) => a[f] - b[f]);
  const cut = byPrice.length ? byPrice[Math.min(2, byPrice.length - 1)][f] : 0; // 3위 가격 이하(동률 포함)
  const min = byPrice.length ? byPrice[0][f] : 0;
  rows.forEach((s) => {
    s.cheap = s[f] <= cut; s.best = s[f] === min;
    s.priceRank = byPrice.filter((x) => x[f] < s[f]).length + 1; // 동률은 같은 순위
  });
  if (state.sort === 'dist' && state.me) rows.sort((a, b) => a.d - b.d);
  else rows.sort((a, b) => a[f] - b[f] || (a.d ?? 0) - (b.d ?? 0));
  return rows;
}

function renderOil() {
  const f = state.fuel, rows = visibleOil();
  $('#count').textContent = `${FUEL_LABEL[f]} 파는 가맹 주유소 ${rows.length}곳`;

  layer.clearLayers();
  const far = map.getZoom() < 14;
  for (const s of rows) {
    const isSel = state.sel === s.id;
    const cls = ['pin', s.cheap ? 'cheap' : '', s.best ? 'best' : '', isSel ? 'sel' : ''].join(' ');
    const html = far && !s.cheap && !isSel ? '<span class="dot"></span>' : `<span class="${cls}">${won(s[f])}</span>`;
    L.marker([s.lat, s.lng], {
      icon: L.divIcon({ className: '', html, iconSize: null }),
      zIndexOffset: isSel ? 3000 : s.best ? 2000 : s.cheap ? 1000 : 0,
      title: shortName(s.name),
    }).addTo(layer).on('click', () => select(s.id, true));
  }

  const list = $('#list');
  if (!rows.length) { list.innerHTML = '<li class="empty">표시할 주유소가 없어요</li>'; return; }
  list.innerHTML = rows.map((s, i) => {
    const badge = s.best ? '<span class="badge">최저가</span>' : s.cheap ? '<span class="badge">TOP3</span>' : '';
    return `<li class="item ${s.cheap ? 'top3' : ''} ${s.best ? 'best' : ''} ${state.sel === s.id ? 'sel' : ''}" data-id="${s.id}">
      <span class="rank">${state.sort === 'price' || !state.me ? s.priceRank : i + 1}</span>
      <span class="name">${badge}${esc(shortName(s.name))}</span>
      <span class="price">${won(s[f])}<small>원</small></span>
      <span class="meta">${distText(s.d)}${esc(s.brand || '')} · ${esc(shortAddr(s.addr))}</span>
      <div class="actions">
        ${navButtons()}
        <span class="meta wrap">📍 ${esc(fullAddr(s))}</span>
        ${s.merchant && sameName(s.merchant, s.name) ? '' : `<span class="meta wrap">천안사랑카드 가맹 등록명: ${esc(s.merchant)}</span>`}
      </div>
    </li>`;
  }).join('');
}

// ───────── 착한가격업소 ─────────
function visibleGood() {
  const rows = state.shops
    .filter((s) => state.cat === '전체' || s.group === state.cat)
    .map((s) => ({ ...s, d: state.me && s.lat ? distKm(state.me, s) : null }));
  if (state.sort === 'dist' && state.me) rows.sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9));
  else rows.sort((a, b) => a.min - b.min || a.name.localeCompare(b.name, 'ko'));
  return rows;
}

function renderGood() {
  const rows = visibleGood();
  $('#count').textContent = `${state.cat === '전체' ? '착한가격업소' : state.cat} ${rows.length}곳`;

  layer.clearLayers();
  const far = map.getZoom() < 14;
  for (const s of rows) {
    if (!s.lat) continue;
    const isSel = state.sel === s.id;
    const html = far && !isSel ? '<span class="gdot"></span>' : `<span class="emo ${isSel ? 'sel' : ''}">${CAT_ICON[s.group]}</span>`;
    L.marker([s.lat, s.lng], {
      icon: L.divIcon({ className: '', html, iconSize: null }),
      zIndexOffset: isSel ? 3000 : 0,
      title: s.name,
    }).addTo(layer).on('click', () => select(s.id, true));
  }

  const list = $('#list');
  if (!rows.length) { list.innerHTML = '<li class="empty">표시할 업소가 없어요</li>'; return; }
  list.innerHTML = rows.map((s) => {
    const isSel = state.sel === s.id;
    const menus = (isSel ? s.menus : s.menus.slice(0, 2))
      .map(([m, p]) => `${esc(m)} <b>${p ? won(p) + '원' : '-'}</b>`).join(' · ');
    return `<li class="item shop ${isSel ? 'sel' : ''}" data-id="${s.id}">
      <span class="rank emo-rank">${CAT_ICON[s.group]}</span>
      <span class="name">${esc(s.name)}</span>
      <span class="price">${isFinite(s.min) ? won(s.min) + '<small>원~</small>' : ''}</span>
      <span class="meta">${distText(s.d)}${esc(s.cat)} · ${esc(shortAddr(s.addr))}</span>
      <span class="menus">${menus}${!isSel && s.menus.length > 2 ? ` <span class="more">외 ${s.menus.length - 2}개</span>` : ''}</span>
      <div class="actions">
        <a class="review" href="https://m.search.naver.com/search.naver?query=${encodeURIComponent('천안 ' + s.name)}" target="_blank" rel="noopener">⭐ 네이버 리뷰 보기</a>
        ${navButtons()}
        <span class="meta wrap">📍 ${esc(fullAddr(s))}${s.lat ? '' : ' (지도 위치 없음)'}</span>
      </div>
    </li>`;
  }).join('');
}

function buildCats() {
  const count = {};
  for (const s of state.shops) count[s.group] = (count[s.group] || 0) + 1;
  const cats = ['전체', ...Object.keys(count).sort((a, b) => count[b] - count[a])];
  $('#catNav').innerHTML = cats.map((c) =>
    `<button data-cat="${esc(c)}" class="${c === state.cat ? 'on' : ''}">${c === '전체' ? '전체' : CAT_ICON[c] + ' ' + esc(c)} <small>${c === '전체' ? state.shops.length : count[c]}</small></button>`).join('');
}

// ───────── 공통: 선택·길안내 ─────────
const current = () => (state.mode === 'oil' ? state.stations : state.shops);
function select(id, fromMap) {
  state.sel = state.sel === id && !fromMap ? null : id;
  render();
  const s = current().find((x) => x.id === id);
  if (state.sel && s && s.lat) map.panTo([s.lat, s.lng]);
  const el = document.querySelector(`.item[data-id="${id}"]`);
  if (el && fromMap) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function navButtons() {
  return `<a class="go" href="#" data-nav="kakao">카카오맵 길안내</a>
        <a class="go" href="#" data-nav="naver">네이버지도 길안내</a>
        <a href="#" data-nav="tmap">티맵</a>
        <a href="#" data-nav="copy">주소 복사</a>`;
}
function openApp(appUrl, webUrl) {
  // 앱이 있으면 앱으로, 1.5초 안에 화면이 그대로면(앱 없음) 웹으로
  let left = false;
  const onHide = () => { left = true; };
  document.addEventListener('visibilitychange', onHide, { once: true });
  window.location.href = appUrl;
  setTimeout(() => {
    document.removeEventListener('visibilitychange', onHide);
    if (!left && !document.hidden) {
      if (webUrl) window.location.href = webUrl;
      else alert('앱이 설치되어 있지 않은 것 같아요.');
    }
  }, 1500);
}
function navigate(kind, s) {
  const app = encodeURIComponent(location.hostname || 'cheonsa');
  if (kind === 'copy') {
    const text = fullAddr(s);
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject())
      .then(() => alert('주소를 복사했어요\n' + text))
      .catch(() => prompt('주소를 복사해 주세요', text));
    return;
  }
  if (state.mode === 'oil') {
    // 주유소: 오피넷의 정확한 좌표로 바로 길안내
    const name = encodeURIComponent(shortName(s.name));
    const { lat, lng } = s;
    if (kind === 'kakao') openApp(`kakaomap://route?ep=${lat},${lng}&by=CAR`, `https://map.kakao.com/link/to/${name},${lat},${lng}`);
    else if (kind === 'naver') openApp(`nmap://route/car?dlat=${lat}&dlng=${lng}&dname=${name}&appname=${app}`, `https://map.naver.com/p/search/${encodeURIComponent(fullAddr(s))}`);
    else if (kind === 'tmap') openApp(`tmap://route?goalname=${name}&goalx=${lng}&goaly=${lat}`, null);
  } else {
    // 착한가격업소: 좌표가 추정값이라 도로명 주소로 검색해 정확한 건물을 찾게 함
    const q = encodeURIComponent(s.nav_addr || fullAddr(s));
    if (kind === 'kakao') openApp(`kakaomap://search?q=${q}`, `https://map.kakao.com/link/search/${q}`);
    else if (kind === 'naver') openApp(`nmap://search?query=${q}&appname=${app}`, `https://map.naver.com/p/search/${q}`);
    else if (kind === 'tmap') openApp(`tmap://search?name=${q}`, null);
  }
}

$('#list').addEventListener('click', (e) => {
  const nav = e.target.closest('[data-nav]');
  if (nav) {
    e.preventDefault();
    const s = current().find((x) => x.id === nav.closest('.item').dataset.id);
    if (s) navigate(nav.dataset.nav, s);
    return;
  }
  if (e.target.closest('a')) return;
  const li = e.target.closest('.item');
  if (li) select(li.dataset.id, false);
});

// ───────── 탭·필터·정렬 ─────────
function setMode(mode) {
  state.mode = mode; state.sel = null; store.set('mode', mode);
  document.querySelectorAll('.mode button').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.mode === mode)));
  $('#fuelNav').hidden = mode !== 'oil';
  $('#catNav').hidden = mode !== 'good';
  $('#noteOil').hidden = mode !== 'oil';
  $('#noteGood').hidden = mode !== 'good';
  render();
}
document.querySelectorAll('.mode button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

document.querySelectorAll('.fuel button').forEach((b) => b.addEventListener('click', () => {
  state.fuel = b.dataset.fuel; store.set('fuel', state.fuel); state.sel = null;
  document.querySelectorAll('.fuel button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  render();
}));

$('#catNav').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]');
  if (!b) return;
  state.cat = b.dataset.cat; state.sel = null;
  document.querySelectorAll('#catNav button').forEach((x) => x.classList.toggle('on', x === b));
  render();
});

function setSort(v) {
  state.sort = v;
  document.querySelectorAll('.sort button').forEach((x) => x.classList.toggle('on', x.dataset.sort === v));
  render();
}
document.querySelectorAll('.sort button').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.sort === 'dist' && !state.me) { locate(true); return; }
  setSort(b.dataset.sort);
}));

function locate(thenSortByDist) {
  if (!navigator.geolocation) { alert('이 브라우저는 위치 기능을 지원하지 않아요.'); return; }
  $('#locate').textContent = '찾는 중…';
  navigator.geolocation.getCurrentPosition((p) => {
    state.me = { lat: p.coords.latitude, lng: p.coords.longitude };
    if (meMarker) meMarker.remove();
    meMarker = L.marker([state.me.lat, state.me.lng], { icon: L.divIcon({ className: '', html: '<div class="me"></div>', iconSize: [16, 16] }), zIndexOffset: 3000 }).addTo(map);
    map.setView([state.me.lat, state.me.lng], 14);
    $('#locate').textContent = '◎ 내 위치';
    if (thenSortByDist) setSort('dist'); else render();
  }, () => {
    $('#locate').textContent = '◎ 내 위치';
    alert('위치를 가져오지 못했어요. 위치 권한을 확인해 주세요.');
  }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
}
$('#locate').addEventListener('click', () => locate(false));

(async function init() {
  const saved = store.get('fuel');
  if (saved && FUEL_LABEL[saved]) {
    state.fuel = saved;
    document.querySelectorAll('.fuel button').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.fuel === saved)));
  }
  try {
    const [st, gp] = await Promise.all([
      fetch('stations.json', { cache: 'no-cache' }).then((r) => r.json()),
      fetch('goodprice.json', { cache: 'no-cache' }).then((r) => r.json()).catch(() => null),
    ]);
    state.stations = st.stations;
    $('#updated').textContent = st.updated;
    if (gp) {
      state.shops = gp.shops.map((s) => ({ ...s, group: groupOf(s.cat), min: minPrice(s) }));
      $('#goodSource').textContent = gp.source;
      buildCats();
    }
  } catch {
    $('#list').innerHTML = '<li class="empty">데이터를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</li>';
    return;
  }
  setMode(store.get('mode') === 'good' ? 'good' : 'oil');
  if ('serviceWorker' in navigator) {
    // 새 버전이 배포되면 새 서비스워커가 자리를 잡는 순간 한 번 자동 새로고침
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloaded) { reloaded = true; location.reload(); }
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        reg.update();
        // 앱을 켜둔 채 다시 볼 때도 업데이트 확인
        document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update(); });
      })
      .catch(() => {});
  }
})();
