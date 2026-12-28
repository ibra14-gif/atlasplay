/* AtlasPlay, logika sisi customer
   Mengikuti SKPL AtlasPlay (FR-001 s.d. FR-015):
   - Ketersediaan VIP real-time + validasi jadwal (FR-004, FR-007)
   - Reservasi online 3 langkah + kode unik (FR-005, FR-009)
   - Pilihan game tervalidasi per ruangan (FR-003, FR-006)
   - DP via barcode + verifikasi admin (FR-011, FR-014)
   - Pembatalan maks. 60 mnt sebelum mulai (FR-010)
   - Pelepasan otomatis reservasi ber-DP 15 mnt setelah jam mulai (FR-012)
   Data tersimpan di localStorage (simulasi database untuk portofolio).
*/

"use strict";

/* ---------- Data master (dari SKPL Tabel 4.2.1.1 & pricelist IG Atlas) ---------- */
const ROOM_IMG = "assets/ruangan-vip-atlas.svg"; // foto ruangan asli Atlas Happy Gaming via Google Maps
const ROOMS = [
  {
    id: "vip-ps5", name: "VIP PS5", tag: "Paling diminati", img: ROOM_IMG,
    desc: "Ruangan khusus PS5 di VIP 7 dan VIP 13: game, Netflix, YouTube, Nintendo. Disarankan reservasi saat akhir pekan.",
    hourly: 21000, bundles: { 1: 21000, 2: 40000, 3: 60000 },
    facilities: ["PS5 + Smart TV 4K 43 inci", "Netflix & YouTube", "Nintendo", "Sofa, 2–4 orang", "AC private"],
    reservable: true, featured: true,
  },
  {
    id: "vip-ps4", name: "VIP PS4", tag: null, img: ROOM_IMG,
    desc: "Ruangan khusus PS4 di VIP 8, 9, 10, 11, dan 12: game, Netflix, YouTube, Nintendo. Cocok untuk main bareng 2–4 orang.",
    hourly: 16000, bundles: { 1: 16000, 2: 30000, 3: 45000 },
    facilities: ["PS4 + Smart TV 4K 43 inci", "Netflix & YouTube", "Nintendo", "Sofa, 2–4 orang", "AC private"],
    reservable: true, featured: false,
  },
  {
    id: "reguler", name: "Reguler PS4", tag: null, img: ROOM_IMG,
    desc: "Area bermain umum (PS4) tanpa ruangan khusus, satu area untuk sekitar 4–6 orang.",
    hourly: 11000, bundles: { 1: 11000, 2: 20000, 3: 30000 },
    facilities: ["PS4 area umum", "Netflix & YouTube", "4–6 orang per area", "Tanpa ruangan khusus", "Walk-in langsung"],
    reservable: false, featured: false,
  },
];

/* Daftar game PS5/PS4 dari riset internet (Des 2026):
   - Daftar game PS5 terlaris (Wikipedia) + daftar game PS5 terbaik 2026 (GamesRadar, GamesHarbour, IGDB).
   - Skor = Metacritic/IGDB (skala 100) bila tersedia; FC 25/FC 26 tanpa skor terverifikasi.
   - GTA VI rilis 19 Nov 2026 (33,7 jt kopi terjual); Ghost of Yōtei rilis 2 Okt 2025. */
const GAMES = [
  { id: "spiderman2", title: "Marvel's Spider-Man 2", genre: "Aksi", console: "PS5", score: 90, badge: "hot", img: "https://cdn.awsli.com.br/600x1000/2293/2293972/produto/401982071/398f3ee953734017b5480369662a9725-3q0yvg9kwh.png", rooms: ["vip-ps5"], desc: "Peter & Miles, aksi open-world New York." },
  { id: "gtavi", title: "Grand Theft Auto VI", genre: "Aksi", console: "PS5", score: 96, badge: "new", img: "https://raw.githubusercontent.com/ibra14-gif/atlasplay/main/assets/gtavi-cover.jpg", rooms: ["vip-ps5"], desc: "Game PS5 terlaris 2026, Leonida, Lucia & Jason." },
  { id: "gow", title: "God of War Ragnarök", genre: "Aksi", console: "PS5, PS4", score: 94, badge: null, img: "https://nsgames.org/wp-content/uploads/2024/11/God-of-War-Rangarok-PS5.jpg", rooms: ["vip-ps5", "vip-ps4"], desc: "Kratos & Atreus di dunia mitologi Nordik." },
  { id: "elden", title: "Elden Ring", genre: "Aksi", console: "PS5, PS4", score: 96, badge: "hot", img: "https://ploen.social/media_proxy/111629472737437455/original", rooms: ["vip-ps5", "vip-ps4"], desc: "Soulslike epik di Lands Between." },
  { id: "yotei", title: "Ghost of Yōtei", genre: "Aksi", console: "PS5", score: 88, badge: "new", img: "https://storegamesuruguay.com/files/images/thumbs/productos_300x400_1737672379-ghost-of-ytei-ps5-pre-orden-0.webp", rooms: ["vip-ps5"], desc: "Samurai Atsu memburu Yōtei Six di Ezo." },
  { id: "fc26", title: "EA Sports FC 26", genre: "Olahraga", console: "PS5, PS4", score: null, badge: "new", img: "https://i.otto.de/i/otto/442342a0-1ad7-4d1b-9a6f-d50062a733cd?$responsive_ft2$", rooms: ["vip-ps5", "vip-ps4"], desc: "Sepak bola terbaru, paling ramai dimainkan bareng." },
  { id: "fc25", title: "EA Sports FC 25", genre: "Olahraga", console: "PS5, PS4", score: null, badge: "popular", img: "https://www.levelupstore.co.ke/wp-content/uploads/2024/09/FC-25-PS5.jpg", rooms: ["vip-ps5", "vip-ps4"], desc: "Sepak bola, paling ramai dimainkan bareng." },
  { id: "tekken8", title: "Tekken 8", genre: "Fighting", console: "PS5", score: 89, badge: null, img: "https://images.igdb.com/igdb/image/upload/t_1080p/co7lbb.jpg", rooms: ["vip-ps5"], desc: "Fighting 1 lawan 1, turnamen kecil-kecilan." },
  { id: "gt7", title: "Gran Turismo 7", genre: "Balap", console: "PS5, PS4", score: 87, badge: null, img: "https://zozila.com/wp-content/uploads/2021/11/e9c1ae8a839f2dc2b21f0f977d69ee08-gt-7-ps5.jpg", rooms: ["vip-ps5", "vip-ps4"], desc: "Simulasi balap paling realistis di PlayStation." },
  { id: "wukong", title: "Black Myth: Wukong", genre: "Aksi", console: "PS5", score: 81, badge: null, img: "https://d22fxaf9t8d39k.cloudfront.net/b675099f500e3684f4524c47fc7cef48a646f3edf416c85e24908c695cc6a18c911.png", rooms: ["vip-ps5"], desc: "Action RPG mitologi Tiongkok, Sun Wukong." },
  { id: "helldivers2", title: "Helldivers 2", genre: "Aksi", console: "PS5", score: 82, badge: "popular", img: "https://http2.mlstatic.com/D_Q_NP_2X_999501-MLU73958473565_012024-V-helldivers-2-ps5.webp", rooms: ["vip-ps5"], desc: "Co-op tembak-tembakan melawan alien & robot." },
  { id: "astrobot", title: "Astro Bot", genre: "Platform", console: "PS5", score: 94, badge: "popular", img: "https://acdn-us.mitiendanube.com/stores/002/010/293/products/4-15880a812a9d858efd17406724982158-1024-1024.webp", rooms: ["vip-ps5"], desc: "Platformer GOTY, seru buat semua umur." },
];

/* Jam operasional mengikuti spreadsheet reservasi karyawan
   ("ATLAS- RESERVASI ONLINE"): setiap hari 09.00-02.00 (esok hari),
   17 slot per jam untuk VIP 7-13. */
function hoursFor(date) {
  return { open: 9, close: 26 };
}
function fmtHour(h) {
  const hh = ((h % 24) + 24) % 24;
  return String(hh).padStart(2, "0") + ":00";
}
function fmtIDR(n) { return "Rp" + n.toLocaleString("id-ID"); }
function dateKey(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function parseDateKey(k) {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function todayKey() { return dateKey(new Date()); }
function addDaysKey(k, n) {
  const d = parseDateKey(k); d.setDate(d.getDate() + n);
  return dateKey(d);
}

/* ---------- Penyimpanan (simulasi database) ---------- */
const LS_KEY = "atlasplay_bookings_v1";
const LS_SEED = "atlasplay_seeded_v1";

function loadBookings() {
  try { return JSON.parse(localStorage.getItem(LS_KEY) || "[]"); }
  catch { return []; }
}
function saveBookings(list) { localStorage.setItem(LS_KEY, JSON.stringify(list)); }

function seedBookings() {
  if (localStorage.getItem(LS_SEED)) return;
  const t = todayKey();
  const seed = [
    { code: "CONTOH-1", name: "Contoh", phone: "", member: "Member", roomId: "vip-ps5", date: addDaysKey(t, 1), start: 18, duration: 2, games: ["fc25"], dp: true, dpStatus: "Terverifikasi", status: "Terkonfirmasi", createdAt: Date.now() },
    { code: "CONTOH-2", name: "Contoh", phone: "", member: "Non-member", roomId: "vip-ps5", date: addDaysKey(t, 1), start: 20, duration: 2, games: ["spiderman2"], dp: false, dpStatus: "-", status: "Terkonfirmasi", createdAt: Date.now() },
    { code: "CONTOH-3", name: "Contoh", phone: "", member: "Member", roomId: "vip-ps4", date: addDaysKey(t, 2), start: 19, duration: 3, games: ["fc25", "tekken8"], dp: true, dpStatus: "Menunggu Verifikasi", status: "Terkonfirmasi", createdAt: Date.now() },
  ];
  saveBookings(seed);
  localStorage.setItem(LS_SEED, "1");
}

function overlaps(aStart, aDur, bStart, bDur) {
  return aStart < bStart + bDur && bStart < aStart + aDur;
}
function isSlotTaken(roomId, date, start, dur) {
  return loadBookings().some(b =>
    b.roomId === roomId && b.date === date && b.status === "Terkonfirmasi" &&
    overlaps(start, dur, b.start, b.duration));
}
function genCode() {
  return "AT-" + String(Math.floor(100000 + Math.random() * 900000));
}

/* ---------- State wizard ---------- */
const state = {
  roomId: "vip-ps5",
  vipRoom: 7,
  date: addDaysKey(todayKey(), 1),
  duration: 2,
  start: null,
  games: new Set(),
  dp: "ya",
  dpFileName: "",
};

/* ---------- Ketersediaan hari ini ---------- */
function freeSlotsToday(roomId) {
  const h = hoursFor(new Date());
  const now = new Date();
  let free = 0, total = 0;
  for (let s = h.open; s < h.close; s++) {
    if (s <= now.getHours()) continue;
    total++;
    if (!isSlotTaken(roomId, todayKey(), s, 1)) free++;
  }
  return { free, total };
}

/* ---------- Render: ruangan ---------- */
function renderRooms() {
  const grid = document.getElementById("roomGrid");
  grid.innerHTML = ROOMS.map(r => {
    // Angka ketersediaan hanya dari spreadsheet karyawan; tanpa data sheet
    // (tab belum dibuat / belum termuat) tidak ada klaim slot kosong.
    const av = r.reservable && liveSheet ? sheetFreeSlotsToday(r.id) : null;
    const availHtml = !r.reservable
      ? `<span class="avail-badge">Walk-in, selalu buka</span>`
      : av
        ? (av.free > 0
          ? `<span class="avail-badge"><span class="live-dot">●</span> Tersedia ${av.free} slot hari ini</span>`
          : `<span class="avail-badge full">Penuh hari ini</span>`)
        : `<span class="avail-badge">${liveSheetMissing() ? "Jadwal hari ini belum dibuka, cek ke admin" : "Memuat ketersediaan live"}</span>`;
    return `
    <article class="room-card ${r.featured ? "featured" : ""}">
      <div class="room-media">
        ${r.tag ? `<span class="room-tag">${r.tag}</span>` : ""}
        <img src="${r.img}" alt="Ruangan ${r.name} Atlas Happy Gaming" loading="lazy" referrerpolicy="no-referrer">
        ${availHtml}
      </div>
      <div class="room-body">
        <h3>${r.name}</h3>
        <p class="room-desc">${r.desc}</p>
        <div class="room-price"><strong>${fmtIDR(r.hourly)}</strong><span>/ jam</span></div>
        <div class="bundles">
          <span>1 jam<br><b>${fmtIDR(r.bundles[1])}</b></span>
          <span>2 jam<br><b>${fmtIDR(r.bundles[2])}</b></span>
          <span>3 jam<br><b>${fmtIDR(r.bundles[3])}</b></span>
        </div>
        <ul class="facilities">${r.facilities.map(f => `<li>${f}</li>`).join("")}</ul>
        ${r.reservable
          ? `<div class="room-foot"><span class="freq">Paling sering: 2 jam</span></div>
             <button class="btn btn-gradient" type="button" data-book-room="${r.id}">Reservasi ${r.name}</button>`
          : `<p class="room-note">Tanpa reservasi, datang langsung (walk-in) selama jam operasional.</p>`}
      </div>
    </article>`;
  }).join("");
  grid.querySelectorAll("[data-book-room]").forEach(btn =>
    btn.addEventListener("click", () => {
      state.roomId = btn.dataset.bookRoom;
      document.getElementById("selRoom").value = state.roomId;
      syncStep1();
      document.getElementById("reservasi").scrollIntoView({ behavior: "smooth" });
    }));
}

/* ---------- Render: game ---------- */
function renderGames(filterText = "", chip = "all") {
  const grid = document.getElementById("gameGrid");
  const q = filterText.trim().toLowerCase();
  const list = GAMES.filter(g => {
    const matchText = !q || g.title.toLowerCase().includes(q) || g.genre.toLowerCase().includes(q);
    const matchChip = chip === "all" ||
      (chip === "PS5" && g.console.includes("PS5")) ||
      (chip === "PS4" && g.console.includes("PS4")) ||
      g.genre === chip;
    return matchText && matchChip;
  });
  const badgeLabel = { hot: "HOT", new: "NEW", popular: "POPULAR" };
  grid.innerHTML = list.length ? list.map(g => `
    <button class="game-card" type="button" data-game="${g.id}">
      <span class="game-cover">
        ${g.badge ? `<span class="game-badge ${g.badge}">${badgeLabel[g.badge]}</span>` : ""}
        <img src="${g.img}" alt="Cover art ${g.title}" loading="lazy" referrerpolicy="no-referrer">
      </span>
      <span class="game-card-body">
        <h3>${g.title}</h3>
        <span class="game-meta"><span>${g.genre} , ${g.console}</span>${g.score ? `<span class="score">&#9733; ${g.score}</span>` : ""}</span>
        <span class="game-rooms">${g.rooms.map(rid => `<span class="${rid === "vip-ps5" ? "ps5" : ""}">${roomName(rid)}</span>`).join("")}</span>
      </span>
    </button>`).join("")
    : `<p class="game-empty">Tidak ada game yang cocok dengan pencarianmu.</p>`;
  grid.querySelectorAll("[data-game]").forEach(card =>
    card.addEventListener("click", () => {
      const g = GAMES.find(x => x.id === card.dataset.game);
      // Pilih game itu di langkah 2 lalu arahkan ke reservasi
      if (g.rooms.includes(state.roomId)) state.games.add(g.id);
      else { state.roomId = g.rooms[0]; state.games.add(g.id); }
      document.getElementById("selRoom").value = state.roomId;
      renderGamePick(); syncStep1();
      document.getElementById("reservasi").scrollIntoView({ behavior: "smooth" });
    }));
}
function roomName(id) {
  const r = ROOMS.find(x => x.id === id);
  return r ? r.name : id;
}

/* ---------- Langkah 1: jadwal ---------- */
function syncStep1() {
  const room = ROOMS.find(r => r.id === state.roomId);
  document.getElementById("roomHint").textContent =
    room.id === "vip-ps5" ? "PS5 hanya di VIP 7 dan VIP 13." : "PS4 di VIP 8, 9, 10, 11, dan 12.";
  const d = parseDateKey(state.date);
  const h = hoursFor(d);
  document.getElementById("dateHint").textContent =
    `Jam operasional hari itu: ${fmtHour(h.open)}–${fmtHour(h.close)}${h.close > 24 ? " (esok hari)" : ""}.`;
  document.getElementById("durHint").textContent =
    `Paket ${state.duration} jam: ${fmtIDR(room.bundles[state.duration])}.`;
  document.getElementById("slotInfo").textContent =
    `, ${d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })}`;
  renderSlots();
  updateEstimate();
  if (!(state.date in sheetCache)) {
    fetchSheetFor(parseDateKey(state.date)).then(() => renderSlots());
  }
}

function renderSlots() {
  const grid = document.getElementById("slotGrid");
  const h = hoursFor(parseDateKey(state.date));
  const now = new Date();
  const isToday = state.date === todayKey();
  let html = "";
  for (let s = h.open; s + state.duration <= h.close; s++) {
    const end = s + state.duration;
    const taken = isSlotTaken(state.roomId, state.date, s, state.duration) || sheetTaken(state.vipRoom, state.date, s, state.duration);
    const past = isToday && s <= now.getHours();
    const disabled = taken || past;
    const label = taken ? "Terpesan" : past ? "Lewat" : "Tersedia";
    html += `<button type="button" class="slot ${state.start === s ? "selected" : ""}" data-start="${s}" ${disabled ? "disabled" : ""}>${fmtHour(s)}<small>${label} , s.d. ${fmtHour(end)}</small></button>`;
  }
  grid.innerHTML = html || `<p class="hint">Tidak ada slot yang muat untuk durasi ini pada tanggal tersebut.</p>`;
  const sheetHint = document.getElementById("slotHint");
  if (sheetHint && sheetCache[state.date] === null) {
    sheetHint.textContent = "Jadwal resmi tanggal ini belum dibuka di spreadsheet karyawan; ketersediaan slot mengikuti konfirmasi admin.";
  } else if (sheetHint && sheetHint.textContent.startsWith("Jadwal resmi")) {
    sheetHint.textContent = "";
  }
  grid.querySelectorAll(".slot:not(:disabled)").forEach(btn =>
    btn.addEventListener("click", () => {
      state.start = Number(btn.dataset.start);
      document.getElementById("slotHint").textContent = "";
      renderSlots();
    }));
  if (state.start !== null) {
    const stillOk = !isSlotTaken(state.roomId, state.date, state.start, state.duration) && !sheetTaken(state.vipRoom, state.date, state.start, state.duration) &&
      state.start + state.duration <= h.close;
    if (!stillOk) state.start = null;
  }
}

function updateEstimate() {
  const room = ROOMS.find(r => r.id === state.roomId);
  document.getElementById("estPrice").textContent = fmtIDR(room.bundles[state.duration]);
  document.getElementById("estDetail").textContent = `${room.name}, VIP ${state.vipRoom}, ${state.duration} jam`;
}

/* ---------- Langkah 2: game & data ---------- */
function renderGamePick() {
  const box = document.getElementById("gamePick");
  const available = GAMES.filter(g => g.rooms.includes(state.roomId));
  // Hapus pilihan game yang tidak tersedia di ruangan ini
  [...state.games].forEach(id => {
    if (!available.some(g => g.id === id)) state.games.delete(id);
  });
  box.innerHTML = available.map(g => `
    <button type="button" class="pick ${state.games.has(g.id) ? "selected" : ""}" data-pick="${g.id}">
      <img src="${g.img}" alt="Cover ${g.title}" referrerpolicy="no-referrer">
      <span><b>${g.title}</b><small>${g.genre} , ${g.console}</small></span>
    </button>`).join("");
  document.getElementById("gamePickHint").textContent =
    `Game yang tersedia di ${roomName(state.roomId)}: ${available.length} judul.`;
  box.querySelectorAll("[data-pick]").forEach(btn =>
    btn.addEventListener("click", () => {
      const id = btn.dataset.pick;
      state.games.has(id) ? state.games.delete(id) : state.games.add(id);
      renderGamePick();
    }));
}

/* ---------- Langkah 3: ringkasan ---------- */
function renderSummary() {
  const room = ROOMS.find(r => r.id === state.roomId);
  const total = room.bundles[state.duration];
  const dpAmount = Math.round(total / 2 / 1000) * 1000;
  const games = [...state.games].map(id => GAMES.find(g => g.id === id).title);
  document.getElementById("summaryCard").innerHTML = `
    <h3>Ringkasan Reservasi</h3>
    <div class="summary-row"><span>Ruangan</span><b>${room.name}</b></div>
    <div class="summary-row"><span>Tanggal</span><b>${parseDateKey(state.date).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</b></div>
    <div class="summary-row"><span>Jam</span><b>${fmtHour(state.start)} – ${fmtHour(state.start + state.duration)} (${state.duration} jam)</b></div>
    <div class="summary-row"><span>Nama</span><b>${esc(document.getElementById("inpName").value.trim())}</b></div>
    <div class="summary-row"><span>No. HP</span><b>${esc(document.getElementById("inpPhone").value.trim())}</b></div>
    <div class="summary-row"><span>Game</span><b>${games.length ? games.map(esc).join(", ") : "-"}</b></div>
    <div class="summary-row"><span>DP (50%)</span><b>${state.dp === "ya" ? fmtIDR(dpAmount) : "Tanpa DP"}</b></div>
    <div class="summary-row"><span>Sisa bayar di tempat</span><b>${state.dp === "ya" ? fmtIDR(total - dpAmount) : fmtIDR(total)}</b></div>
    <div class="summary-row total"><span>Total biaya</span><b>${fmtIDR(total)}</b></div>`;
  document.getElementById("dpUploadBox").style.display = state.dp === "ya" ? "" : "none";
}
function esc(s) {
  return s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------- Navigasi wizard ---------- */
function goStep(n) {
  document.querySelectorAll("#steps li").forEach(li => {
    const s = Number(li.dataset.step);
    li.classList.toggle("active", s === n);
    li.classList.toggle("done", s < n);
  });
  document.querySelectorAll(".step-panel").forEach(p =>
    p.classList.toggle("active", Number(p.dataset.panel) === n));
  if (n === 2) renderGamePick();
  if (n === 3) renderSummary();
  document.getElementById("wizard").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function validStep1() {
  if (state.start === null) {
    document.getElementById("slotHint").textContent = "Pilih salah satu jam mulai yang tersedia.";
    document.getElementById("slotHint").classList.add("error");
    return false;
  }
  return true;
}
function validStep2() {
  let ok = true;
  const name = document.getElementById("inpName");
  const phone = document.getElementById("inpPhone");
  const digits = phone.value.replace(/\D/g, "");
  const phoneOk = /^(\+?62|0)?8\d{7,14}$/.test(phone.value.trim()) || (digits.length >= 8 && digits.length <= 15 && digits.startsWith("08"));
  name.classList.toggle("error", name.value.trim().length < 2);
  phone.classList.toggle("error", !phoneOk);
  if (name.value.trim().length < 2 || !phoneOk) ok = false;
  return ok;
}

/* ---------- Simpan reservasi ---------- */
function submitBooking() {
  if (state.dp === "ya" && !state.dpFileName) {
    alert("Unggah bukti pembayaran DP terlebih dahulu, atau pilih opsi Tanpa DP.");
    return;
  }
  if (!document.getElementById("agreeRules").checked) {
    alert("Centang persetujuan aturan reservasi terlebih dahulu.");
    return;
  }
  if (isSlotTaken(state.roomId, state.date, state.start, state.duration) || sheetTaken(state.vipRoom, state.date, state.start, state.duration)) {
    alert("Maaf, slot ini baru saja dipesan orang lain. Silakan pilih jam lain.");
    syncStep1(); goStep(1);
    return;
  }
  const room = ROOMS.find(r => r.id === state.roomId);
  const booking = {
    code: genCode(),
    name: document.getElementById("inpName").value.trim(),
    phone: document.getElementById("inpPhone").value.trim(),
    member: document.getElementById("selMember").value,
    roomId: state.roomId, vipRoom: state.vipRoom,
    date: state.date,
    start: state.start,
    duration: state.duration,
    games: [...state.games],
    dp: state.dp === "ya",
    dpStatus: state.dp === "ya" ? "Menunggu Verifikasi" : "-",
    dpFile: state.dpFileName,
    total: room.bundles[state.duration],
    status: "Terkonfirmasi",
    createdAt: Date.now(),
  };
  const list = loadBookings();
  list.push(booking);
  saveBookings(list);
  renderRooms();
  renderLive();
  renderHeroStats();
  document.getElementById("doneCode").textContent = booking.code;
  const dpAmount = booking.dp ? Math.round(booking.total / 2 / 1000) * 1000 : 0;
  document.getElementById("doneDetail").innerHTML = `
    <div class="summary-card receipt" style="text-align:left;max-width:520px;margin:0 auto">
      <div class="receipt-head"><b>ATLAS HAPPY GAMING</b><span>Bukti Reservasi VIP</span></div>
      <div class="summary-row"><span>Kode reservasi</span><b>${booking.code}</b></div>
      <div class="summary-row"><span>Nama</span><b>${esc(booking.name)}</b></div>
      <div class="summary-row"><span>No. HP</span><b>${esc(booking.phone)}</b></div>
      <div class="summary-row"><span>Status member</span><b>${esc(booking.member)}</b></div>
      <div class="summary-row"><span>Ruangan</span><b>${room.name}, VIP ${booking.vipRoom}</b></div>
      <div class="summary-row"><span>Tanggal</span><b>${parseDateKey(booking.date).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</b></div>
      <div class="summary-row"><span>Jam</span><b>${fmtHour(booking.start)} – ${fmtHour(booking.start + booking.duration)} (${booking.duration} jam)</b></div>
      <div class="summary-row"><span>Game</span><b>${booking.games.length ? booking.games.map(id => esc(GAMES.find(g => g.id === id)?.title || id)).join(", ") : "-"}</b></div>
      <div class="summary-row"><span>Total biaya</span><b>${fmtIDR(booking.total)}</b></div>
      <div class="summary-row"><span>DP (50%)</span><b>${booking.dp ? fmtIDR(dpAmount) : "Tanpa DP"}</b></div>
      <div class="summary-row"><span>Sisa bayar di tempat</span><b>${fmtIDR(booking.total - dpAmount)}</b></div>
      <div class="summary-row"><span>Status DP</span><b>${booking.dpStatus}</b></div>
      <div class="summary-row"><span>Status reservasi</span><b>${booking.status}</b></div>
      <p class="receipt-note">Tunjukkan kode ini ke kasir saat check-in. Pembatalan/perubahan maksimal 60 menit sebelum jam mulai. Reservasi ber-DP yang tidak hadir 15 menit setelah jam mulai dilepas otomatis.<br>WhatsApp Admin: 0818-0655-5888, Jl. Candi Gebang No. 8, Yogyakarta, Buka setiap hari 09.00–02.00</p>
    </div>`;
  document.querySelectorAll("#steps li").forEach(li => li.classList.add("done"));
  document.querySelectorAll(".step-panel").forEach(p => p.classList.remove("active"));
  document.querySelector('[data-panel="done"]').classList.add("active");
  document.getElementById("wizard").scrollIntoView({ behavior: "smooth" });
}

/* ---------- Cek status / batal ---------- */
function lookup() {
  const q = document.getElementById("lookupInput").value.trim();
  const box = document.getElementById("lookupResult");
  if (!q) { box.innerHTML = `<p class="empty-note">Masukkan kode reservasi atau nomor HP.</p>`; return; }
  const normPhone = q.replace(/\D/g, "");
  const found = loadBookings().filter(b =>
    b.code.toLowerCase() === q.toLowerCase() ||
    b.phone.replace(/\D/g, "").endsWith(normPhone.slice(-8)));
  if (!found.length) {
    box.innerHTML = `<p class="empty-note">Reservasi tidak ditemukan. Periksa kembali kode atau nomor HP-mu.</p>`;
    return;
  }
  box.innerHTML = found.map(b => {
    const room = ROOMS.find(r => r.id === b.roomId);
    const startDate = parseDateKey(b.date);
    startDate.setHours(b.start, 0, 0, 0);
    const canCancel = b.status === "Terkonfirmasi" && (startDate - Date.now()) > 60 * 60 * 1000;
    return `<article class="result-card" style="margin-bottom:14px">
      <h3>${esc(b.name)} <span class="code">${b.code}</span></h3>
      <span class="status-pill status-${b.status}">${b.status}</span>
      <div class="summary-row"><span>Ruangan</span><b>${room.name}</b></div>
      <div class="summary-row"><span>Tanggal</span><b>${parseDateKey(b.date).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</b></div>
      <div class="summary-row"><span>Jam</span><b>${fmtHour(b.start)} – ${fmtHour(b.start + b.duration)} (${b.duration} jam)</b></div>
      <div class="summary-row"><span>Game</span><b>${b.games.length ? b.games.map(id => esc(GAMES.find(g => g.id === id)?.title || id)).join(", ") : "-"}</b></div>
      <div class="summary-row"><span>Total biaya</span><b>${fmtIDR(b.total)}</b></div>
      <div class="summary-row"><span>Status DP</span><b>${b.dpStatus}</b></div>
      ${canCancel ? `<div class="result-actions"><button class="btn btn-danger btn-sm" type="button" data-cancel="${b.code}">Batalkan Reservasi</button></div>
      <p class="hint">Pembatalan hanya bisa dilakukan maksimal 60 menit sebelum jam mulai.</p>` : ""}
    </article>`;
  }).join("");
  box.querySelectorAll("[data-cancel]").forEach(btn =>
    btn.addEventListener("click", () => {
      if (!confirm("Batalkan reservasi " + btn.dataset.cancel + "?")) return;
      const list = loadBookings();
      const b = list.find(x => x.code === btn.dataset.cancel);
      if (b) { b.status = "Dibatalkan"; saveBookings(list); }
      renderRooms();
      renderLive();
      renderHeroStats();
      lookup();
    }));
}

/* ---------- Badge jam buka ---------- */
function updateHoursBadge() {
  const now = new Date();
  const h = hoursFor(now);
  const hour = now.getHours() + now.getMinutes() / 60;
  const open = h.close > 24 ? (hour >= h.open || hour < h.close - 24) : (hour >= h.open && hour < h.close);
  const badge = document.getElementById("hoursBadge");
  if (!badge) return;
  badge.textContent = open
    ? `Buka sekarang, s.d. ${fmtHour(h.close)}${h.close > 24 ? " (esok)" : ""}`
    : `Tutup, buka ${fmtHour(h.open)}`;
  badge.classList.toggle("closed", !open);
}


/* ---------- Data live spreadsheet reservasi Atlas ---------- */
const SHEET_ID = "160dVC-nxSzZU6m-SwUZdFSP8IguRb6QP76S5xN8zgbw";
let liveSheet = null; // {rooms:7, occupied:[{room,hour}], fetchedAt}
const sheetCache = {}; // dateKey -> occupied[] | null
const sheetState = {}; // dateKey -> "ok" | "missing" (tab belum dibuat) | "error"
let liveSheetDate = null; // tanggal yang sedang ditampilkan peta ketersediaan

function sheetNameFor(d) {
  const hari = ["MINGGU","SENIN","SELASA","RABU","KAMIS","JUMAT","SABTU"][d.getDay()];
  return hari + " " + d.getDate() + "/" + (d.getMonth() + 1);
}
function parseCSV(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i+1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
function sheetTitleFor(d) {
  const hari = ["MINGGU","SENIN","SELASA","RABU","KAMIS","JUMAT","SABTU"][d.getDay()];
  const bulan = ["JANUARI","FEBRUARI","MARET","APRIL","MEI","JUNI","JULI","AGUSTUS","SEPTEMBER","OKTOBER","NOVEMBER","DESEMBER"][d.getMonth()];
  return hari + ", " + d.getDate() + " " + bulan + " " + d.getFullYear();
}
async function fetchSheetFor(d) {
  const key = dateKey(d);
  if (key in sheetCache) return sheetCache[key];
  try {
    // Karyawan kadang menyalin tab hari sebelumnya untuk tanggal baru tetapi
    // belum mengganti nama tabnya (terjadi 23 Des 2026: tab "Salinan dari
    // SELASA 22/12" yang judul di dalamnya sudah "RABU, 23 DESEMBER 2026").
    // Tab salinan seperti itu ikut dicoba, tetapi hanya diterima bila judul
    // tanggal di dalamnya persis tanggal yang diminta, karena nama tabnya
    // sendiri tidak menunjukkan tanggal tujuan.
    const prev = new Date(d); prev.setDate(prev.getDate() - 1);
    const prev2 = new Date(d); prev2.setDate(prev2.getDate() - 2);
    const candidates = [
      { name: sheetNameFor(d), exactTitleOnly: false },
      { name: "Salinan dari " + sheetNameFor(prev), exactTitleOnly: true },
      { name: "Copy of " + sheetNameFor(prev), exactTitleOnly: true },
      { name: "Salinan dari Salinan dari " + sheetNameFor(prev2), exactTitleOnly: true },
    ];
    // Google mengembalikan sheet pertama bila tab tanggal yang diminta belum
    // dibuat karyawan. Validasi judul tanggal (mis. "RABU, 16 DESEMBER 2026",
    // di baris awal tab) agar data hari lain tidak pernah tampil sebagai
    // jadwal tanggal ini.
    const expectedTitle = sheetTitleFor(d);
    // Karyawan kadang menyalin tab hari sebelumnya dan lupa mengganti judul
    // tanggal di dalam tab (terjadi pada tab SABTU 19/12, judulnya masih
    // KAMIS 17/12). Untuk tab yang namanya sudah benar, judul basi beberapa
    // hari sebelumnya tetap diterima agar tab yang sebenarnya ada terbaca;
    // tab fallback gviz (tab pertama, judulnya jauh lebih lama) tetap
    // ditolak sebagai "missing".
    const bulanIdx = { JANUARI:0, FEBRUARI:1, MARET:2, APRIL:3, MEI:4, JUNI:5,
      JULI:6, AGUSTUS:7, SEPTEMBER:8, OKTOBER:9, NOVEMBER:10, DESEMBER:11 };
    let rows = null;
    let sawResponse = false;
    for (const cand of candidates) {
      const url = "https://docs.google.com/spreadsheets/d/" + SHEET_ID +
        "/gviz/tq?tqx=out:csv&sheet=" + encodeURIComponent(cand.name) + "&_=" + Date.now();
      const res = await fetch(url);
      if (!res.ok) continue;
      sawResponse = true;
      const candRows = parseCSV(await res.text());
      const titleFound = candRows.slice(0, 8).some(r =>
        r.some(c => {
          const t = (c || "").trim().toUpperCase();
          // Judul tidak selalu di awal sel: gviz menggabungkan baris atas tab
          // ke baris header CSV, mis. tab SELASA 29/12 terbaca
          // "SELASA SENIN, 28 DESEMBER 2026" (28 Des 2026), jadi tanggal
          // dicari di mana pun di dalam sel, bukan hanya di awal.
          if (t.includes(expectedTitle)) return true;
          if (cand.exactTitleOnly) return false;
          const m = t.match(/(?:MINGGU|SENIN|SELASA|RABU|KAMIS|JUMAT|SABTU), (\d{1,2}) ([A-Z]+) (\d{4})/);
          if (!m || !(m[2] in bulanIdx)) return false;
          const titleDate = new Date(Number(m[3]), bulanIdx[m[2]], Number(m[1]));
          const reqDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
          const diffDays = Math.round((reqDate - titleDate) / 86400000);
          return diffDays > 0 && diffDays <= 7;
        }));
      if (titleFound) { rows = candRows; break; }
    }
    if (!rows) {
      sheetCache[key] = null;
      sheetState[key] = sawResponse ? "missing" : "error";
      return null;
    }
    // Format tab karyawan (terverifikasi 16 Des 2026 pada tab SELASA 15/12):
    // judul tanggal di baris 5; blok pertama berheader "Jam Mulai" untuk
    // VIP 7, 8, 9; blok kedua untuk VIP 10, 11, 12, 13; 17 slot 09:00-01:00
    // di bawah tiap header. Posisi kolom Status/Nama dibaca dari headernya
    // sendiri (blok VIP 10 tidak punya kolom Status), jadi parser mengikuti
    // format sheet, bukan nomor baris/kolom tetap.
    const occupied = [];
    const headerRows = [];
    rows.forEach((r, ri) => {
      const cols = [];
      r.forEach((c, ci) => { if ((c || "").trim() === "Jam Mulai") cols.push(ci); });
      if (cols.length) headerRows.push({ ri, cols });
    });
    headerRows.slice(0, 2).forEach((header, block) => {
      const firstRoom = block === 0 ? 7 : 10;
      header.cols.forEach((col, bi) => {
        const room = firstRoom + bi;
        if (room > 13) return;
        // Kolom Status/Nama milik blok ini: cari di antara kolom Jam Mulai
        // ini dan kolom Jam Mulai berikutnya pada baris header yang sama.
        const nextCol = header.cols[bi + 1] ?? rows[header.ri].length;
        let statusCol = -1, nameCol = -1;
        for (let ci = col; ci < nextCol; ci++) {
          const h = (rows[header.ri][ci] || "").trim();
          if (h === "Status") statusCol = ci;
          if (h === "Nama") nameCol = ci;
        }
        for (let ri = header.ri + 1; ri < rows.length; ri++) {
          const r = rows[ri];
          const t = (r[col] || "").trim();
          const m = t.match(/^(\d{1,2}):00$/);
          if (!m) break; // slot habis, blok selesai
          const status = statusCol >= 0 ? (r[statusCol] || "").trim() : "";
          const name = nameCol >= 0 ? (r[nameCol] || "").trim() : "";
          // Terisi bila ada nama pelanggan atau status (Selesai/Bermain/dll),
          // kecuali pembatalan eksplisit. Nama/status tidak pernah ditampilkan.
          if (!name && !status) continue;
          if (/batal|cancel/i.test(status)) continue;
          let hour = Number(m[1]); if (hour < 9) hour += 24;
          if (!occupied.some(o => o.room === room && o.hour === hour))
            occupied.push({ room, hour });
        }
      });
    });
    sheetCache[key] = occupied;
    sheetState[key] = "ok";
    return occupied;
  } catch (e) { sheetCache[key] = null; sheetState[key] = "error"; return null; }
}
async function fetchLiveSheet() {
  const now = new Date();
  const d = new Date(now); if (now.getHours() < 2) d.setDate(d.getDate() - 1);
  liveSheetDate = d;
  delete sheetCache[dateKey(d)];
  const occupied = await fetchSheetFor(d);
  // Tab belum dibuat / gagal dibaca: peta dikosongkan dan pesan alasannya
  // ditampilkan, bukan angka ketersediaan dari data lokal.
  liveSheet = occupied ? { rooms: 7, occupied, fetchedAt: new Date() } : null;
  renderLive(); renderHeroStats(); renderRooms(); renderVipRooms(); renderSlots();
}
function liveSheetMissing() {
  return !liveSheet && liveSheetDate && sheetState[dateKey(liveSheetDate)] === "missing";
}
function sheetTaken(vipRoom, date, start, dur) {
  const occ = sheetCache[date];
  if (!occ) return false;
  return occ.some(o => o.room === vipRoom && o.hour >= start && o.hour < start + dur);
}

function renderVipRooms() {
  const grid = document.getElementById("vipRoomGrid");
  if (!grid) return;
  if (!liveSheet) {
    grid.innerHTML = liveSheetMissing()
      ? `<p class="empty-note">Jadwal hari ini (${sheetNameFor(liveSheetDate)}) belum dibuka di spreadsheet karyawan. Ketersediaan ruangan mengikuti konfirmasi admin.</p>`
      : `<p class="empty-note">Jadwal live belum termuat.</p>`;
    return;
  }
  const now = new Date(); let cur = now.getHours(); if (cur < 2) cur += 24;
  grid.innerHTML = [7,8,9,10,11,12,13].map(n => {
    const occ = new Set(liveSheet.occupied.filter(o => o.room === n).map(o => o.hour));
    const busyNow = occ.has(cur);
    const freeLeft = [...Array(26).keys()].filter(h => h > cur && h >= 9 && !occ.has(h)).length;
    const strip = [...Array(17).keys()].map(i => 9 + i).map(h =>
      `<span class="slot-cell ${occ.has(h) ? "taken" : "free"} ${h === cur ? "now" : ""}" title="${fmtHour(h)}–${fmtHour(h+1)} ${occ.has(h) ? "terisi" : "kosong"}"></span>`).join("");
    return `<article class="vip-room-card ${busyNow ? "busy" : "available"}">
      <div class="vip-room-head"><h4>VIP ${n} <small>${[7,13].includes(n) ? "PS5" : "PS4"}</small></h4>
      <span class="vip-status">${busyNow ? "Terisi sekarang" : "Kosong sekarang"}</span></div>
      <p>${freeLeft} slot kosong tersisa hari ini</p>
      <div class="slot-strip">${strip}</div>
      <div class="slot-scale"><span>09.00</span><span>02.00</span></div>
    </article>`;
  }).join("");
}

function sheetFreeSlotsToday(roomId) {
  const rooms = roomId === "vip-ps5" ? [7, 13] : [8, 9, 10, 11, 12];
  const now = new Date();
  let cur = now.getHours(); if (cur < 2) cur += 24;
  const occ = new Set(liveSheet.occupied.map(o => o.room + ":" + o.hour));
  let free = 0;
  rooms.forEach(room => {
    for (let h = Math.max(9, cur + 1); h < 26; h++) if (!occ.has(room + ":" + h)) free++;
  });
  return { free };
}

function liveSummary() {
  if (!liveSheet) return null;
  const now = new Date();
  let cur = now.getHours(); if (cur < 2) cur += 24;
  const occNow = liveSheet.occupied.filter(o => o.hour === cur).length;
  const freeRemaining = liveSheet.rooms * Math.max(0, 26 - Math.max(cur + 1, 9)) -
    liveSheet.occupied.filter(o => o.hour > cur).length;
  return { occNow, freeNow: liveSheet.rooms - occNow, freeRemaining };
}

/* ---------- Render: ketersediaan slot publik + ticker ----------
   Publik hanya melihat status kosong atau terisi per ruangan dan jam.
   Kode reservasi, game, dan nama pemesan tidak ditampilkan di beranda;
   tabel rinci ada di halaman admin. */
function renderLive() {
  renderVipRooms();
  const note = document.getElementById("liveNote");
  const track = document.getElementById("tickerTrack");
  if (liveSheet) {
    const sum = liveSummary();
    if (note) note.textContent = "Data langsung dari jadwal spreadsheet karyawan Atlas, diperbarui berkala. Detail pemesan hanya dapat diakses admin.";
    const items = [
      `<span><span class="live-dot">●</span> <b>${sum.freeNow} dari 7 ruangan VIP</b> tersedia sekarang</span>`,
      `<span>Sisa <b>${sum.freeRemaining} slot</b> VIP hari ini</span>`,
      `<span>Data langsung dari jadwal reservasi Atlas</span>`,
      `<span><b>GTA VI</b>, game paling banyak dipilih minggu ini</span>`,
    ];
    if (track) track.innerHTML = (items.join("") + items.join(""));
    return;
  }
  if (note) note.textContent = liveSheetMissing()
    ? `Tab jadwal ${sheetNameFor(liveSheetDate)} belum dibuat karyawan, jadi peta ketersediaan hari ini belum bisa ditampilkan. Hubungi WhatsApp Admin untuk memastikan slot kosong.`
    : "Jadwal live belum termuat. Ketersediaan slot mengikuti konfirmasi admin, hubungi WhatsApp Admin untuk memastikan.";
  const items = [
    `<span>${liveSheetMissing() ? "Jadwal hari ini belum dibuka, cek slot kosong ke admin" : "Jadwal live belum termuat, cek slot kosong ke admin"}</span>`,
    `<span><b>GTA VI</b>, game paling banyak dipilih minggu ini</span>`,
    `<span>DP 50%, kode reservasi langsung terbit setelah disimpan</span>`,
  ];
  if (track) track.innerHTML = (items.join("") + items.join(""));
}

function renderHeroStats() {
  const sum = liveSummary();
  if (sum) {
    const stat = document.getElementById("statFree");
    const live = document.getElementById("heroLiveCount");
    if (stat) stat.textContent = sum.freeRemaining;
    if (live) live.textContent = sum.freeNow > 0
      ? `${sum.freeNow} dari 7 ruangan VIP tersedia sekarang`
      : "Semua ruangan VIP terisi sekarang";
    return;
  }
  // Tanpa data sheet tidak ada angka slot yang bisa diklaim.
  const stat = document.getElementById("statFree");
  const live = document.getElementById("heroLiveCount");
  if (stat) stat.textContent = "–";
  if (live) live.textContent = liveSheetMissing()
    ? "jadwal hari ini belum dibuka, cek ke admin"
    : "memuat jadwal live dari spreadsheet karyawan";
}

/* Hero: artwork membesar mengikuti scroll (efek scroll-expansion, 21st.dev) */
function initHeroScroll() {
  const bg = document.getElementById("heroBg");
  if (!bg) return;
  const onScroll = () => {
    const y = Math.min(window.scrollY, 600);
    bg.style.transform = `scale(${1.12 + y * 0.00018})`;
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}

/* ---------- FAB menu: satu tombol bulat, menu bulat turun ke bawah ---------- */
function initFabMenu() {
  const menu = document.getElementById("fabMenu");
  const btn = document.getElementById("fabBtn");
  if (!menu || !btn) return;
  const setOpen = (open) => {
    menu.classList.toggle("open", open);
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    btn.setAttribute("aria-label", open ? "Tutup menu navigasi" : "Buka menu navigasi");
  };
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    setOpen(!menu.classList.contains("open"));
  });
  menu.querySelectorAll(".fab-nav a").forEach(a => a.addEventListener("click", () => {
    menu.querySelectorAll(".fab-nav a").forEach(x => x.classList.remove("active"));
    a.classList.add("active");
    setOpen(false);
  }));
  document.addEventListener("click", (e) => {
    if (!menu.contains(e.target)) setOpen(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setOpen(false);
  });
}


/* ---------- Init ---------- */
document.addEventListener("DOMContentLoaded", () => {
  seedBookings();
  renderRooms();
  renderGames();
  renderGamePick();
  renderLive();
  renderHeroStats();
  initHeroScroll();
  initFabMenu();
  updateHoursBadge();
  setInterval(updateHoursBadge, 60000);
  fetchLiveSheet();
  setInterval(fetchLiveSheet, 5 * 60 * 1000);

  // Select ruangan
  const selRoom = document.getElementById("selRoom");
  selRoom.innerHTML = ROOMS.filter(r => r.reservable)
    .map(r => `<option value="${r.id}">${r.name}, ${fmtIDR(r.hourly)}/jam</option>`).join("");
  selRoom.value = state.roomId;
  selRoom.addEventListener("change", () => { state.roomId = selRoom.value; state.start = null; syncVipOptions(); syncStep1(); renderGamePick(); });
  const selVipRoom = document.getElementById("selVipRoom");
  const syncVipOptions = () => {
    const nums = state.roomId === "vip-ps5" ? [7, 13] : [8, 9, 10, 11, 12];
    if (!nums.includes(state.vipRoom)) state.vipRoom = nums[0];
    selVipRoom.innerHTML = nums.map(n => `<option value="${n}">VIP ${n}</option>`).join("");
    selVipRoom.value = state.vipRoom;
  };
  syncVipOptions();
  selVipRoom.addEventListener("change", () => { state.vipRoom = Number(selVipRoom.value); state.start = null; syncStep1(); });

  // Tanggal
  const inpDate = document.getElementById("inpDate");
  inpDate.min = todayKey();
  inpDate.value = state.date;
  inpDate.addEventListener("change", () => {
    if (!inpDate.value || inpDate.value < todayKey()) { inpDate.value = state.date; return; }
    state.date = inpDate.value; state.start = null; syncStep1();
  });

  // Durasi
  document.getElementById("durSeg").querySelectorAll("button").forEach(btn =>
    btn.addEventListener("click", () => {
      document.getElementById("durSeg").querySelectorAll("button").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.duration = Number(btn.dataset.dur);
      state.start = null; syncStep1();
    }));

  // DP
  document.getElementById("dpSeg").querySelectorAll("button").forEach(btn =>
    btn.addEventListener("click", () => {
      document.getElementById("dpSeg").querySelectorAll("button").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.dp = btn.dataset.dp;
      document.getElementById("dpUploadBox").style.display = state.dp === "ya" ? "" : "none";
    }));
  document.getElementById("dpFile").addEventListener("change", e => {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { alert("Ukuran file maksimal 5 MB."); e.target.value = ""; return; }
    state.dpFileName = f.name;
    document.getElementById("dpFileLabel").textContent = "Bukti terunggah: " + f.name;
  });

  // Navigasi wizard
  document.getElementById("toStep2").addEventListener("click", () => { if (validStep1()) goStep(2); });
  document.getElementById("backStep1").addEventListener("click", () => goStep(1));
  document.getElementById("toStep3").addEventListener("click", () => { if (validStep2()) goStep(3); });
  document.getElementById("backStep2").addEventListener("click", () => goStep(2));
  document.getElementById("submitBooking").addEventListener("click", submitBooking);
  document.getElementById("printBtn").addEventListener("click", () => {
    const receipt = document.querySelector("#doneDetail .receipt");
    if (!receipt) { window.print(); return; }
    const w = window.open("", "_blank");
    if (!w) { window.print(); return; }
    w.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">
<title>Bukti Reservasi ${document.getElementById("doneCode").textContent}</title>
<style>
@page{margin:14mm}body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:0}
.receipt{max-width:520px;margin:0 auto;border:1px solid #000;border-radius:8px;padding:22px 26px}
.receipt-head{display:flex;flex-direction:column;gap:2px;padding-bottom:12px;margin-bottom:8px;border-bottom:1px dashed #000}
.receipt-head b{font-size:18px;letter-spacing:.04em}.receipt-head span{color:#333;font-size:13px}
.summary-row{display:flex;justify-content:space-between;gap:24px;border-bottom:1px solid #ddd;padding:7px 0;font-size:14px}
.summary-row span{color:#333}.summary-row b{text-align:right}
.receipt-note{color:#333;font-size:13px;line-height:1.6;margin:14px 0 0}
</style></head><body>${receipt.outerHTML}
<script>window.onload=()=>window.print()<\/script></body></html>`);
    w.document.close();
  });
  document.getElementById("newBookingBtn").addEventListener("click", () => {
    state.start = null; state.games = new Set(); state.dpFileName = "";
    document.getElementById("dpFileLabel").textContent = "Unggah bukti pembayaran DP (JPG/PNG, maks 5 MB)";
    document.getElementById("agreeRules").checked = false;
    renderGamePick(); syncStep1(); goStep(1);
  });

  // Pencarian & filter
  document.getElementById("gameSearch").addEventListener("input", e =>
    renderGames(e.target.value, currentChip()));
  document.getElementById("heroSearchBtn").addEventListener("click", () => {
    const q = document.getElementById("heroSearch").value;
    document.getElementById("gameSearch").value = q;
    renderGames(q, currentChip());
    document.getElementById("game").scrollIntoView({ behavior: "smooth" });
  });
  document.getElementById("heroSearch").addEventListener("keydown", e => {
    if (e.key === "Enter") document.getElementById("heroSearchBtn").click();
  });
  document.getElementById("heroChips").querySelectorAll(".chip").forEach(chip =>
    chip.addEventListener("click", () => {
      document.getElementById("heroChips").querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      renderGames(document.getElementById("gameSearch").value, chip.dataset.filter);
      document.getElementById("game").scrollIntoView({ behavior: "smooth" });
    }));

  // Lookup
  document.getElementById("lookupBtn").addEventListener("click", lookup);
  document.getElementById("lookupInput").addEventListener("keydown", e => {
    if (e.key === "Enter") lookup();
  });

  initGlassSelects();
  syncStep1();
});

/* ---------- Dropdown kustom glass neon ----------
   Select asli tetap sumber nilai dan event change, jadi logika reservasi
   tidak berubah. Tombol pill kaca dan daftar panel kaca hanya tampilan. */
function initGlassSelects() {
  document.querySelectorAll(".field select").forEach(select => {
    if (select.dataset.glassSelect) return;
    select.dataset.glassSelect = "1";
    const wrap = document.createElement("div");
    wrap.className = "glass-select";
    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "glass-select-btn";
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");
    const labelText = document.querySelector(`label[for="${select.id}"]`);
    if (labelText) btn.setAttribute("aria-label", labelText.textContent.trim());
    btn.innerHTML = '<span class="glass-select-label"></span><span class="glass-select-chevron" aria-hidden="true"></span>';
    const list = document.createElement("ul");
    list.className = "glass-select-list";
    list.setAttribute("role", "listbox");
    list.hidden = true;
    wrap.append(btn, list);
    const label = btn.querySelector(".glass-select-label");
    let activeIndex = -1;

    const options = () => [...select.options];
    const sync = () => {
      const opts = options();
      const current = opts[select.selectedIndex] || opts[0];
      label.textContent = current ? current.textContent : "";
      [...list.children].forEach((li, i) => {
        const selected = i === select.selectedIndex;
        li.classList.toggle("selected", selected);
        li.setAttribute("aria-selected", selected ? "true" : "false");
        li.classList.toggle("active", i === activeIndex);
      });
    };
    const rebuild = () => {
      list.innerHTML = "";
      options().forEach((opt, i) => {
        const li = document.createElement("li");
        li.className = "glass-select-option";
        li.setAttribute("role", "option");
        li.id = `${select.id}-opt-${i}`;
        li.textContent = opt.textContent;
        li.addEventListener("mouseenter", () => { activeIndex = i; sync(); });
        li.addEventListener("click", () => choose(i));
        list.appendChild(li);
      });
      sync();
    };
    const setOpen = open => {
      list.hidden = !open;
      wrap.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) {
        document.querySelectorAll(".glass-select.open").forEach(other => {
          if (other !== wrap) other.querySelector(".glass-select-btn").click();
        });
        activeIndex = Math.max(0, select.selectedIndex);
        sync();
      } else {
        btn.removeAttribute("aria-activedescendant");
      }
    };
    const choose = i => {
      const opt = options()[i];
      if (!opt) return;
      const changed = select.value !== opt.value;
      select.value = opt.value;
      activeIndex = i;
      sync();
      setOpen(false);
      btn.focus();
      if (changed) select.dispatchEvent(new Event("change", { bubbles: true }));
    };
    btn.addEventListener("click", () => setOpen(list.hidden));
    btn.addEventListener("keydown", e => {
      const opts = options();
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (list.hidden) { setOpen(true); return; }
        activeIndex = e.key === "ArrowDown"
          ? Math.min(opts.length - 1, activeIndex + 1)
          : Math.max(0, activeIndex - 1);
        sync();
        btn.setAttribute("aria-activedescendant", `${select.id}-opt-${activeIndex}`);
        list.children[activeIndex]?.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Home" || e.key === "End") {
        if (list.hidden) return;
        e.preventDefault();
        activeIndex = e.key === "Home" ? 0 : opts.length - 1;
        sync();
        btn.setAttribute("aria-activedescendant", `${select.id}-opt-${activeIndex}`);
      } else if ((e.key === "Enter" || e.key === " ") && !list.hidden) {
        e.preventDefault();
        choose(activeIndex);
      } else if (e.key === "Escape" && !list.hidden) {
        e.preventDefault();
        setOpen(false);
      } else if (e.key === "Tab" && !list.hidden) {
        setOpen(false);
      }
    });
    document.addEventListener("click", e => {
      if (!wrap.contains(e.target) && !list.hidden) setOpen(false);
    });
    if (labelText) labelText.addEventListener("click", e => { e.preventDefault(); btn.focus(); setOpen(list.hidden); });
    select.addEventListener("change", sync);
    new MutationObserver(rebuild).observe(select, { childList: true });
    // Nilai yang diubah dari kode lain (kartu ruangan, kartu game) ikut tersinkron.
    const descriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
    Object.defineProperty(select, "value", {
      get() { return descriptor.get.call(this); },
      set(v) { descriptor.set.call(this, v); sync(); },
      configurable: true
    });
    rebuild();
  });
}

function currentChip() {
  const active = document.querySelector("#heroChips .chip.active");
  return active ? active.dataset.filter : "all";
}
