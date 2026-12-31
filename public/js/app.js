import {api,client,esc,gameNames} from "./shared.js";
import {challengeSiteKey} from "./supabase/project.mjs";
import {playDate,pastStart} from "./schedule.mjs";
let staffMode = false;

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

const switchRequest = { id: "vip-switch", name: "Nintendo Switch" };
function selectedRoom() {
  return state.roomId === switchRequest.id ? switchRequest : ROOMS.find(r => r.id === state.roomId);
}
let GAMES = [];
function wibNow() {
  const value = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta",dateStyle:"short",timeStyle:"medium"}).format(new Date());
  return new Date(value.replace(" ","T"));
}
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
function todayKey() { return dateKey(wibNow()); }
function addDaysKey(k, n) {
  const d = parseDateKey(k); d.setDate(d.getDate() + n);
  return dateKey(d);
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

/* ---------- Render: ruangan ---------- */
function renderRooms() {
  const grid = document.getElementById("roomGrid");
  grid.innerHTML = ROOMS.map(r => {
    const av = r.reservable && liveSheet ? sheetFreeSlotsToday(r.id) : null;
    const status = !r.reservable ? "Datang langsung" : av
      ? (av.free ? `${av.free} slot tersisa hari ini` : "Slot hari ini habis")
      : "Cek jadwal dengan admin";
    return `
    <article class="room-card">
      <div class="room-media">
        <h3>${r.name}</h3>
        <p>${status}</p>
      </div>
      <div class="room-body">
        <p class="room-desc">${r.desc}</p>
        <div class="room-price"><strong>${fmtIDR(r.hourly)}</strong><span>/ jam</span></div>
        <div class="bundles">
          <span>1 jam<br><b>${fmtIDR(r.bundles[1])}</b></span>
          <span>2 jam<br><b>${fmtIDR(r.bundles[2])}</b></span>
          <span>3 jam<br><b>${fmtIDR(r.bundles[3])}</b></span>
        </div>
        <ul class="facilities">${r.facilities.map(f => `<li>${f}</li>`).join("")}</ul>
        ${r.reservable
          ? `<button class="btn btn-gradient" type="button" data-book-room="${r.id}">Reservasi ${r.name}</button>`
          : `<p class="room-note">Tanpa reservasi, datang langsung (walk-in) selama jam operasional.</p>`}
      </div>
    </article>`;
  }).join("");
  grid.querySelectorAll("[data-book-room]").forEach(btn =>
    btn.addEventListener("click", () => {
      selectRoom(btn.dataset.bookRoom);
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
  grid.innerHTML = list.length ? list.map(g => `
    <button class="game-card" type="button" data-game="${g.id}">
      <span class="game-cover ${g.img ? "" : "no-cover"}" data-title="${esc(g.title)}">
        ${g.img ? `<img src="${esc(g.img)}" width="300" height="400" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}
      </span>
      <span class="game-card-body">
        <h3>${esc(g.title)}</h3>
        <span class="game-meta">${esc(g.genre)} · ${esc(g.console)}</span>
        <span class="game-rooms">${g.rooms.map(rid => `<span class="${rid === "vip-ps5" ? "ps5" : ""}">${roomName(rid)}</span>`).join("")}</span>
      </span>
    </button>`).join("")
    : `<p class="game-empty">Tidak ada game yang cocok dengan pencarianmu.</p>`;
  grid.querySelectorAll("[data-game]").forEach(card =>
    card.addEventListener("click", () => {
      const g = GAMES.find(x => x.id === card.dataset.game);
      state.games.add(g.id);
      selectRoom(g.rooms.includes(state.roomId) ? state.roomId : g.rooms[0]);
    }));
}
function roomName(id) {
  const r = ROOMS.find(x => x.id === id);
  return r ? r.name : id;
}

/* ---------- Langkah 1: jadwal ---------- */
function syncStep1() {
  const room = selectedRoom();
  document.getElementById("roomHint").textContent =
    room === switchRequest ? "Admin akan mengonfirmasi ketersediaan Nintendo Switch di ruang pilihanmu." :
    room.id === "vip-ps5" ? "PS5 hanya di VIP 7 dan VIP 13." : "PS4 di VIP 8, 9, 10, 11, dan 12.";
  const d = parseDateKey(state.date);
  const h = hoursFor(d);
  document.getElementById("dateHint").textContent =
    `Jam operasional hari itu: ${fmtHour(h.open)}–${fmtHour(h.close)}${h.close > 24 ? " (esok hari)" : ""}.`;
  document.getElementById("durHint").textContent =
    room === switchRequest ? "Tanyakan tarif Nintendo Switch ke admin." :
    `Paket ${state.duration} jam: ${fmtIDR(room.bundles[state.duration])}.`;
  document.getElementById("slotInfo").textContent =
    `, ${d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })}`;
  renderSlots();
  updateEstimate();
  if (!sheetCache[state.date]) {
    fetchSheetFor(parseDateKey(state.date)).then(() => renderSlots());
  }
}

function renderSlots() {
  document.getElementById("sheetHint").textContent = sheetNote(state.date);
  const grid = document.getElementById("slotGrid");
  const h = hoursFor(parseDateKey(state.date));
  const now = wibNow();
  if (state.start !== null && (pastStart(state,now) || sheetTaken(state.vipRoom,state.date,state.start,state.duration) ||
      state.start + state.duration > h.close)) {
    state.start = null;
    if (document.querySelector('[data-panel="2"].active, [data-panel="3"].active')) goStep(1);
  }
  let html = "";
  for (let s = h.open; s + state.duration <= h.close; s++) {
    const end = s + state.duration;
    const taken = sheetTaken(state.vipRoom, state.date, s, state.duration);
    const past = pastStart({date:state.date,start:s},now);
    const disabled = taken || past || !sheetCache[state.date];
    const label = taken ? "Terpesan" : past ? "Lewat" : sheetCache[state.date] ? (s >= 24 ? "Esok hari" : sheetFresh(state.date) ? "Tersedia" : "Cek admin") : "Belum tersedia";
    html += `<button type="button" class="slot ${state.start === s ? "selected" : ""}" aria-pressed="${state.start === s}" data-start="${s}" ${disabled ? "disabled" : ""}>${fmtHour(s)}<small>${label}<br>sampai ${fmtHour(end)}</small></button>`;
  }
  grid.innerHTML = html || `<p class="hint">Tidak ada slot yang muat untuk durasi ini pada tanggal tersebut.</p>`;
  const sheetHint = document.getElementById("slotHint");
  if (sheetHint && sheetCache[state.date] === null) {
    sheetHint.textContent = "Jadwal resmi belum tersedia. Hubungi admin untuk memastikan jam kosong.";
  } else if (sheetHint && sheetHint.textContent.startsWith("Jadwal resmi")) {
    sheetHint.textContent = "";
  }
  grid.querySelectorAll(".slot:not(:disabled)").forEach(btn =>
    btn.addEventListener("click", () => {
      state.start = Number(btn.dataset.start);
      sheetHint.textContent = "";
      sheetHint.classList.remove("error");
      renderSlots();
      grid.querySelector(".selected")?.focus({preventScroll:true});
    }));
}

function updateEstimate() {
  const room = selectedRoom();
  document.getElementById("estPrice").textContent = room === switchRequest ? "Tanya admin" : fmtIDR(room.bundles[state.duration]);
  document.getElementById("estDetail").textContent = `${room.name}, VIP ${state.vipRoom}, ${state.duration} jam`;
}

/* ---------- Langkah 2: game & data ---------- */
function renderGamePick() {
  const box = document.getElementById("gamePick");
  box.closest(".field").hidden = selectedRoom() === switchRequest;
  const available = GAMES.filter(g => g.rooms.includes(state.roomId));
  // Hapus pilihan game yang tidak tersedia di ruangan ini
  [...state.games].forEach(id => {
    if (!available.some(g => g.id === id)) state.games.delete(id);
  });
  box.innerHTML = available.map(g => `
    <button type="button" aria-pressed="${state.games.has(g.id)}" class="pick ${state.games.has(g.id) ? "selected" : ""}" data-pick="${g.id}">
      ${g.img ? `<img src="${esc(g.img)}" width="36" height="48" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}
      <span><b>${esc(g.title)}</b><small>${esc(g.genre)} · ${esc(g.console)}</small></span>
    </button>`).join("");
  document.getElementById("gamePickHint").textContent =
    `Game yang tersedia di ${roomName(state.roomId)}: ${available.length} judul.`;
  box.querySelectorAll("[data-pick]").forEach(btn =>
    btn.addEventListener("click", () => {
      const id = btn.dataset.pick;
      state.games.has(id) ? state.games.delete(id) : state.games.add(id);
      btn.classList.toggle("selected", state.games.has(id));
      btn.setAttribute("aria-pressed", String(state.games.has(id)));
    }));
}

/* ---------- Langkah 3: ringkasan ---------- */
function prepareWhatsApp(room, games, date, time) {
  const value = id => document.getElementById(id).value.trim() || "-";
  const consoleName = room === switchRequest ? "NINTENDO SWITCH" : room.name.replace("VIP ", "");
  const message = [
    "FORMAT RESERVASI ATLAS HAPPY GAMING",
    "Nama : " + value("inpName"),
    "Member : " + value("inpMember"),
    "No. wa : " + value("inpPhone"),
    "Vip Room (req room) : VIP " + state.vipRoom,
    "(" + consoleName + ")",
    ...(games.length ? ["Game : " + games.join(", ")] : []),
    "Durasi / jam : " + state.duration + " jam, " + time,
    "Tanggal : " + date,
    "Kritik & saran : " + value("inpFeedback"),
    "", "",
    "Note:",
    "- Mohon datang sebelum waktu reservasi ya kak. Batas keep booking tanpa konfirmasi 10 menit , diatas 10 menit book auto cancel.",
    "- Datang terlambat harap konfirmasi ke admin batas waktu telat 20 menit , (khusus weekend/peak time, billing berjalan sesuai jadwal yang ditentukan.)",
    "- Pembayaran bisa dilakukan via QRIS / langsung bayar ditempat.",
    "- Untuk cancel book harap konfirmasi 1 jam sebelumnya dari jadwal yang ditentukan.",
    "- Jika book sudah lunas dan ada kendala/cancel bisa re-schedule untuk lain waktu. Proses refund hanya berlaku jika ada kesalahan teknis/human error dari pihak Atlas.",
    "",
    "Sampai ketemu di Atlas Happy Gaming🤗🚀"
  ].join("\n");
  document.getElementById("messagePreview").textContent = message;
  document.getElementById("orderNotice").replaceChildren();
  const field = id => document.getElementById(id).value.trim();
  const booking = {
    name:field("inpName"), phone:field("inpPhone").replace(/[()\s-]/g,""),
    memberDetail:field("inpMember"), feedback:field("inpFeedback"),
    roomId:room.id, vipRoom:state.vipRoom, date:state.date, start:state.start,
    duration:state.duration, games:[...state.games].sort()
  };
  const button = document.getElementById("guestOrder");
  button.onclick = () => sendRequest(button,booking,message);
}

async function sendRequest(button,booking,message) {
  if (button.disabled || staffMode) return;
  if (!validStep1()) return goStep(1);
  const notice = document.getElementById("orderNotice");
  const back = document.getElementById("backStep2");
  const chat = text => "https://wa.me/6281806555888?text=" + encodeURIComponent(text);
  button.disabled = back.disabled = true;
  notice.textContent = "Menyimpan permintaan…";
  try {
    const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(booking)));
    const key = "atlas-wa-" + new Uint8Array(digest).join("-");
    const requestId = sessionStorage.getItem(key) || crypto.randomUUID();
    sessionStorage.setItem(key,requestId);
    const result = await api.requestWhatsApp({...booking,requestId});
    if (result.token) rememberRequest(result,key);
    notice.textContent = result.code + " · " + result.status;
    if (["Dibatalkan","Ditolak","Dilepas"].includes(result.status)) {
      sessionStorage.removeItem(key);
      notice.append(". Klik lagi untuk membuat permintaan baru.");
    }
    if (result.status === "Menunggu konfirmasi") {
      const text = message.replace("\nNama :", "\nKode : " + result.code + "\nNama :");
      document.getElementById("messagePreview").textContent = text;
      location.assign(chat(text));
    }
  } catch (err) {
    const reason = await err.context?.json?.().catch(()=>null);
    notice.textContent = ({
      slot:"Jam ini sudah lewat, terisi, atau lebih dari setahun lagi. Pilih jadwal lain.",
      limit:"Terlalu banyak permintaan. Coba lagi dalam 10 menit.",
      form:"Periksa kembali data, pilihan game dan jadwal.",
      duplicate:"Permintaan untuk nomor dan jadwal ini sudah menunggu. Hubungi admin untuk perubahan."
    })[reason?.error] || "Penyimpanan belum bisa dipastikan. Coba lagi atau hubungi admin.";
    const link = document.createElement("a");
    link.href = chat(message);
    link.textContent = "Hubungi admin lewat WhatsApp tanpa menyimpan lagi";
    notice.append(document.createElement("br"),link);
  } finally {
    button.disabled = back.disabled = false;
  }
}

function renderSummary() {
  const room = selectedRoom();
  const total = room.bundles?.[state.duration];
  const dpAmount = Math.round((total || 0) / 2 / 1000) * 1000;
  const games = [...state.games].map(id => GAMES.find(g => g.id === id).title);
  const date = parseDateKey(playDate(state))
    .toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const end = state.start + state.duration;
  const time = fmtHour(state.start) + " – " + fmtHour(end) + " WIB" +
    (state.start < 24 && end >= 24 ? " (selesai esok hari)" : "");
  if (!staffMode && !challengeSiteKey) prepareWhatsApp(room, games, date, time);
  document.getElementById("summaryCard").innerHTML = `
    <h3>Ringkasan Reservasi</h3>
    <div class="summary-row"><span>Ruangan</span><b>${room.name} · VIP ${state.vipRoom}</b></div>
    <div class="summary-row"><span>Tanggal</span><b>${date}</b></div>
    <div class="summary-row"><span>Jam</span><b>${time} (${state.duration} jam)</b></div>
    <div class="summary-row"><span>Nama</span><b>${esc(document.getElementById("inpName").value.trim())}</b></div>
    <div class="summary-row"><span>No. HP</span><b>${esc(document.getElementById("inpPhone").value.trim())}</b></div>
    <div class="summary-row"><span>Game</span><b>${games.length ? games.map(esc).join(", ") : "-"}</b></div>
    ${staffMode || challengeSiteKey ? `<div class="summary-row"><span>DP (50%)</span><b>${state.dp === "ya" ? fmtIDR(dpAmount) : "Tanpa DP"}</b></div>
    <div class="summary-row"><span>Sisa bayar di tempat</span><b>${state.dp === "ya" ? fmtIDR(total - dpAmount) : fmtIDR(total)}</b></div>` : ""}
    <div class="summary-row total"><span>Total biaya</span><b>${total == null ? "Tanya admin" : fmtIDR(total)}</b></div>`;
  document.getElementById("dpUploadBox").style.display = state.dp === "ya" ? "" : "none";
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
  document.getElementById("wizard").scrollIntoView();
}

function validStep1() {
  if (state.start !== null && (pastStart(state,wibNow()) || !sheetCache[state.date] ||
      sheetTaken(state.vipRoom,state.date,state.start,state.duration))) {
    state.start = null;
    renderSlots();
  }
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
  const phoneOk = /^(0|\+?62)8\d{7,13}$/.test(phone.value.replace(/[()\s-]/g,""));
  name.classList.toggle("error", name.value.trim().length < 2);
  phone.classList.toggle("error", !phoneOk);
  ok = name.value.trim().length >= 2 && phoneOk;
  document.getElementById("contactError").textContent = ok ? "" :
    name.value.trim().length < 2 ? "Masukkan nama minimal dua karakter." : "Periksa nomor HP, misalnya 081234567890.";
  if (!ok) (name.value.trim().length < 2 ? name : phone).focus();
  return ok;
}

/* ---------- Simpan reservasi ---------- */
async function submitBooking() {
  if (!validStep1()) return goStep(1);
  if (state.dp === "ya" && !state.dpFileName) {
    alert("Unggah bukti pembayaran DP terlebih dahulu, atau pilih opsi Tanpa DP.");
    return;
  }
  if (!document.getElementById("agreeRules").checked) {
    alert("Centang persetujuan aturan reservasi terlebih dahulu.");
    return;
  }
  const room = ROOMS.find(r => r.id === state.roomId);
  const submit = document.getElementById("submitBooking");
  if (!room?.reservable || submit.disabled || (!staffMode && !challengeSiteKey)) return;
  const challenge = !staffMode && window.turnstile?.getResponse();
  if (!staffMode && !challenge) return alert("Selesaikan verifikasi.");
  let booking;
  submit.disabled = true;
  try {
    const save = staffMode ? api.counterReserve : api.reserve;
    booking = await save({
      name: document.getElementById("inpName").value.trim(),
      phone: document.getElementById("inpPhone").value.replace(/[()\s-]/g,""),
      member: document.getElementById("selMember").value,
      vipRoom:state.vipRoom, date:state.date, start:state.start,
      duration:state.duration, games:[...state.games], dp:state.dp === "ya"
    },document.getElementById("dpFile").files[0],challenge);
  } catch (e) {
    const status = e.code === "23505" ? 409 : e.context?.status;
    alert(status === 409 ? "Jam ini sudah diambil. Pilih jam lain." :
      status === 429 ? "Terlalu banyak percobaan. Tunggu 10 menit atau hubungi admin." :
      status === 400 ? "Periksa tanggal, pilihan game, dan bukti DP." :
      "Reservasi belum dapat dikonfirmasi. Periksa ke admin sebelum mencoba kembali.");
    await refreshData();
    return;
  } finally {
    submit.disabled = !staffMode;
    if (!staffMode) window.turnstile?.reset();
  }
  document.getElementById("lookupInput").value = booking.token;
  document.getElementById("doneCode").textContent = booking.code;
  const dpAmount = booking.dp ? Math.round(booking.total / 2 / 1000) * 1000 : 0;
  document.getElementById("doneDetail").innerHTML = `
    <div class="summary-card receipt" style="text-align:left;max-width:520px;margin:0 auto">
      <div class="receipt-head"><b>ATLAS HAPPY GAMING</b><span>Reservasi VIP</span></div>
      <div class="summary-row"><span>Kode reservasi</span><b>${booking.code}</b></div>
      <div class="summary-row"><span>Nama</span><b>${esc(booking.name)}</b></div>
      <div class="summary-row"><span>No. HP</span><b>${esc(booking.phone)}</b></div>
      <div class="summary-row"><span>Status member</span><b>${esc(booking.member)}</b></div>
      <div class="summary-row"><span>Ruangan</span><b>${room.name}, VIP ${booking.vipRoom}</b></div>
      <div class="summary-row"><span>Tanggal</span><b>${parseDateKey(playDate(booking)).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</b></div>
      <div class="summary-row"><span>Jam</span><b>${fmtHour(booking.start)} – ${fmtHour(booking.start + booking.duration)} (${booking.duration} jam)</b></div>
      <div class="summary-row"><span>Game</span><b>${gameNames(booking).map(esc).join(", ") || "-"}</b></div>
      <div class="summary-row"><span>Total biaya</span><b>${fmtIDR(booking.total)}</b></div>
      <div class="summary-row"><span>DP (50%)</span><b>${booking.dp ? fmtIDR(dpAmount) : "Tanpa DP"}</b></div>
      <div class="summary-row"><span>Sisa bayar di tempat</span><b>${fmtIDR(booking.total - dpAmount)}</b></div>
      <div class="summary-row"><span>Status DP</span><b>${booking.dpStatus}</b></div>
      <div class="summary-row"><span>Status reservasi</span><b>${booking.status}</b></div>
      <p class="receipt-note">Kunci rahasia untuk cek dan batal. Jangan bagikan kepada orang lain.<br><b>${esc(booking.token)}</b></p>
    </div>`;
  document.querySelectorAll("#steps li").forEach(li => li.classList.add("done"));
  document.querySelectorAll(".step-panel").forEach(p => p.classList.remove("active"));
  document.querySelector('[data-panel="done"]').classList.add("active");
  document.getElementById("wizard").scrollIntoView();
  refreshData();
}

/* ---------- Cek status / batal ---------- */
// Keep receipt keys in this tab only, separate from the text sent to WhatsApp.
const recent = JSON.parse(sessionStorage.getItem("atlas-receipts") || "[]");
let lookupVersion = 0;
let lastReceipt;
function rememberRequest({code,token},key) {
  const previous = recent.findIndex(r => r.code === code);
  if (previous >= 0) recent.splice(previous,1);
  recent.unshift({code,token,key,requestId:sessionStorage.getItem(key)});
  sessionStorage.setItem("atlas-receipts",JSON.stringify(recent));
  showReceipts();
}
function showReceipts() {
  if (staffMode || !recent.length) return;
  document.getElementById("recentOrders").hidden = false;
  const select = document.getElementById("recentCode");
  select.replaceChildren(...recent.map(r => new Option(r.code,r.code)));
  const input = document.getElementById("lookupInput");
  const help = document.getElementById("keyHelp");
  const choose = () => {
    lookupVersion++;
    input.value = recent[select.selectedIndex].token;
    document.getElementById("lookupResult").replaceChildren();
    help.textContent = "Simpan kunci sebelum menutup tab. Jangan bagikan kepada orang lain.";
  };
  choose();
  select.onchange = () => { choose(); lookup(); };
  document.getElementById("copyKey").onclick = async () => {
    const receipt = recent[select.selectedIndex];
    try {
      await navigator.clipboard.writeText(receipt.token);
      help.textContent = "Kunci " + receipt.code + " disalin. Simpan di tempat pribadi.";
    } catch {
      input.value = receipt.token;
      input.type = "text";
      input.select();
      input.onblur = () => { input.type = "password"; };
      help.textContent = "Salin kunci yang dipilih secara manual.";
    }
  };
}
async function lookup(background = false) {
  const version = ++lookupVersion;
  const q = document.getElementById("lookupInput").value.trim();
  const box = document.getElementById("lookupResult");
  if (!/^[0-9a-f-]{36}$/i.test(q)) { box.textContent = "Masukkan kunci rahasia dari bukti reservasi."; return; }
  if (!background) box.textContent = "Mencari reservasi…";
  let found;
  try { found = [await api.lookup(q)]; }
  catch {
    if (!background && version === lookupVersion) box.textContent = "Reservasi tidak ditemukan atau koneksi terputus.";
    return;
  }
  if (version !== lookupVersion || q !== document.getElementById("lookupInput").value.trim()) return;
  const snapshot = JSON.stringify([found[0],Math.floor(Date.now()/3600000)]);
  if (background && lastReceipt === snapshot) return;
  lastReceipt = snapshot;
  const saved = recent.find(r => r.token === q);
  if (saved && ["Dibatalkan","Ditolak","Dilepas"].includes(found[0].status) &&
      sessionStorage.getItem(saved.key) === saved.requestId) sessionStorage.removeItem(saved.key);
  box.innerHTML = found.map(b => {
    const room = b.roomId === switchRequest.id ? switchRequest : ROOMS.find(r => r.id === b.roomId);
    const startDate = parseDateKey(b.date);
    startDate.setHours(b.start, 0, 0, 0);
    const waiting = b.status === "Menunggu konfirmasi";
    const canCancel = waiting || (!b.cancelBy && b.status === "Terkonfirmasi" && (startDate - wibNow()) > 60 * 60 * 1000);
    return `<article class="result-card" style="margin-bottom:14px">
      <h3>${esc(b.name)} <span class="code">${esc(b.code)}</span></h3>
      <span class="status-pill status-${esc(b.status)}">${esc(b.status)}</span>
      <div class="summary-row"><span>Ruangan</span><b>${room.name}${b.vipRoom ? ", VIP " + esc(b.vipRoom) : ""}</b></div>
      <div class="summary-row"><span>Tanggal</span><b>${parseDateKey(playDate(b)).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</b></div>
      <div class="summary-row"><span>Jam</span><b>${fmtHour(b.start)} – ${fmtHour(b.start + b.duration)} (${b.duration} jam)</b></div>
      <div class="summary-row"><span>Game</span><b>${gameNames(b).map(esc).join(", ") || "-"}</b></div>
      <div class="summary-row"><span>Total biaya</span><b>${b.total ? fmtIDR(b.total) : "Belum ditentukan"}</b></div>
      <div class="summary-row"><span>Status DP</span><b>${esc(b.dpStatus)}</b></div>
      ${b.cancelBy ? "<p>Menunggu persetujuan pembatalan dari supervisor.</p>" : ""}
      ${canCancel ? `<div class="result-actions"><button class="btn btn-danger btn-sm" type="button" data-cancel="${esc(b.code)}">${waiting ? "Tarik permintaan" : b.dpStatus === "Terverifikasi" ? "Ajukan pembatalan" : "Batalkan reservasi"}</button></div>
      <p class="hint">${waiting ? "Permintaan ini belum mengunci slot." : "Batalkan saat waktu tersisa masih lebih dari 60 menit."}</p>` : ""}
    </article>`;
  }).join("");
  box.querySelectorAll("[data-cancel]").forEach(btn =>
    btn.addEventListener("click", async () => {
      if (!confirm(btn.textContent + " " + btn.dataset.cancel + "?")) return;
      lookupVersion++;
      const action = lookupVersion;
      btn.disabled = true;
      try {
        if (found[0].status === "Menunggu konfirmasi") await api.withdraw(q);
        else await api.cancel(q);
      } catch {
        if (action === lookupVersion) box.textContent = "Pembatalan gagal. Cek ulang status atau hubungi admin.";
        return;
      }
      refreshData();
      if (action === lookupVersion) lookup();
    }));
}

let liveSheet = null;
const sheetCache = {};
let dates = new Map();
function sheetFresh(day) {
  return dates.has(day) && Date.now()-Date.parse(dates.get(day)) <= 600000;
}
function sheetNote(day) {
  const stamp = dates.get(day);
  if (!stamp) return "Jadwal website saja. Konfirmasi ketersediaan dengan admin.";
  const synced = new Date(stamp);
  const time = synced.toLocaleString("id-ID",{timeZone:"Asia/Jakarta",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
  const stale = day >= dateKey(liveSheetDate || wibNow()) && !sheetFresh(day);
  return "Spreadsheet dan website · Sinkron " + time + " WIB." + (stale ? " Pembaruan terlambat. Cek dengan admin." : "");
}
async function selectDay() {
  const select = document.getElementById("scheduleDay");
  if (select.value) {
    document.getElementById("liveNote").textContent = "Memuat jadwal…";
    document.getElementById("vipRoomGrid").replaceChildren();
    await fetchSheetFor(parseDateKey(select.value));
  }
  renderLive();
}
let liveSheetDate = null;
const scheduleRequests = new Map();
function fetchSheetFor(d) {
  const key = dateKey(d);
  if (!scheduleRequests.has(key)) {
    scheduleRequests.set(key,loadSchedule(key).finally(() => scheduleRequests.delete(key)));
  }
  return scheduleRequests.get(key);
}
async function loadSchedule(key) {
  try {
    sheetCache[key] = await api.schedule(key);

  } catch {
    sheetCache[key] = null;

  }
  return sheetCache[key];
}
async function fetchLiveSheet() {
  const now = wibNow();
  const d = new Date(now); if (now.getHours() < 2) d.setDate(d.getDate() - 1);
  liveSheetDate = d;
  const select = document.getElementById("scheduleDay");
  const [occupied,days] = await Promise.all([fetchSheetFor(d),api.sheetDates().catch(()=>null)]);
  if (liveSheetDate !== d) return;
  if (days) dates = new Map(days.map(row=>[row.day,row.synced]));
  const activeDay = dateKey(d);
  const options = [...new Set([...dates.keys(),addDaysKey(activeDay,1)])].filter(day=>day!==activeDay).sort().reverse();
  const previous = select.value;
  const label = day => parseDateKey(day).toLocaleDateString("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
  const version = [activeDay,...options].join();
  if (select.dataset.version !== version) {
    select.replaceChildren(new Option("Hari ini · " + label(activeDay),""),
      ...options.map(day=>new Option(label(day),day)));
    if (options.includes(previous)) select.value = previous;
    select.dataset.version = version;
  }
  if (select.value) await fetchSheetFor(parseDateKey(select.value));
  if (liveSheetDate !== d) return;
  liveSheet = occupied ? { rooms: 7, occupied, fetchedAt: new Date() } : null;
  renderLive(); renderRooms(); renderSlots();
}
function sheetTaken(vipRoom, date, start, dur) {
  const occ = sheetCache[date];
  if (!occ) return false;
  return occ.some(o => o.room === vipRoom && o.hour >= start && o.hour < start + dur);
}

function renderVipRooms(occupied, current) {
  const grid = document.getElementById("vipRoomGrid");
  if (!grid) return;
  if (!occupied) {
    grid.innerHTML = '<a class="btn btn-ghost" href="https://wa.me/6281806555888">Cek jadwal via WhatsApp</a>';
    return;
  }
  const now = wibNow(); let cur = now.getHours(); if (cur < 2) cur += 24;
  if (!current) cur = -1;
  grid.innerHTML = [7,8,9,10,11,12,13].map(n => {
    const occ = new Set(occupied.filter(o => o.room === n).map(o => o.hour));
    const busyNow = occ.has(cur);
    const freeLeft = [...Array(26).keys()].filter(h => h > cur && h >= 9 && !occ.has(h)).length;
    const strip = Array.from({length:17}, (_, i) => {
      const h = i + 9;
      const label = fmtHour(h) + (occ.has(h) ? " terisi" : " kosong");
      return `<span role="img" aria-label="${label}" class="slot-cell ${occ.has(h) ? "taken" : "free"} ${h === cur ? "now" : ""}" title="${label}">${String(h % 24).padStart(2,"0")}</span>`;
    }).join("");
    return `<article class="vip-room-card ${busyNow ? "busy" : "available"}">
      <div class="vip-room-head"><h4>VIP ${n} <small>${[7,13].includes(n) ? "PS5" : "PS4"}</small></h4>
      <span class="vip-status">${!current ? occ.size + " jam terisi" : cur < 9 ? "Belum buka" : busyNow ? "Terisi" : "Kosong"}</span></div>
      <p>${freeLeft} ${current ? "slot tersisa" : "jam kosong"}</p>
      <div class="slot-strip">${strip}</div>
    </article>`;
  }).join("");
}

function sheetFreeSlotsToday(roomId) {
  const rooms = roomId === "vip-ps5" ? [7, 13] : [8, 9, 10, 11, 12];
  const now = wibNow();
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
  const now = wibNow();
  let cur = now.getHours(); if (cur < 2) cur += 24;
  const occNow = liveSheet.occupied.filter(o => o.hour === cur).length;
  const freeRemaining = liveSheet.rooms * Math.max(0, 26 - Math.max(cur + 1, 9)) -
    liveSheet.occupied.filter(o => o.hour > cur).length;
  return { occNow, freeNow: liveSheet.rooms - occNow, freeRemaining };
}

function renderLive() {
  const selected = document.getElementById("scheduleDay").value;
  const note = document.getElementById("liveNote");
  const day = selected || (liveSheetDate && dateKey(liveSheetDate));
  const occupied = selected ? sheetCache[selected] : liveSheet?.occupied;
  document.querySelector(".slot-legend").hidden = !occupied;
  document.querySelector(".legend-dot.now").parentElement.hidden = Boolean(selected);
  if (!day) return;
  if (occupied) {
    const count = selected ? occupied.length + " jam terisi" : liveSummary().freeRemaining + " slot tersisa";
    note.textContent = count + " · " + sheetNote(day) + " Jam 00–01 termasuk hari berikutnya.";
  } else {
    note.textContent = "Jadwal belum bisa dimuat. Tanyakan jam kosong ke admin.";
  }
  renderVipRooms(occupied,!selected);
}

async function updateStaffLink() {
  const {data:{session}} = await client.auth.getSession();
  const role = session && await api.role().catch(() => null);
  staffMode = ["supervisor","admin"].includes(role);
  const link = document.querySelector(".staff-link");
  link.href = staffMode ? role + ".html" : "login.html";
  link.textContent = staffMode ? (role === "admin" ? "Panel admin" : "Supervisor") : "Login";
  const direct = staffMode || Boolean(challengeSiteKey);
  document.getElementById("guestOrder").hidden = direct;
  document.getElementById("guestHelp").hidden = direct;
  document.getElementById("payment").hidden = !direct;
  const button = document.getElementById("submitBooking");
  button.hidden = !direct;
  if (!direct) {
    showReceipts();
    document.getElementById("selRoom").add(new Option(switchRequest.name, switchRequest.id));
    return;
  }
  document.getElementById("memberField").hidden = true;
  document.getElementById("feedbackField").hidden = true;
  document.getElementById("staffMember").hidden = false;
  document.getElementById("bookingNote").textContent = "Pilih ruang dan jam main dalam WIB. Simpan kunci setelah reservasi berhasil.";
  if (!staffMode) {
    button.disabled = true;
    document.getElementById("challenge").hidden = false;
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.onload = () => window.turnstile.render("#challenge",{
      sitekey:challengeSiteKey, size:"flexible",callback:()=>button.disabled=false,
      "expired-callback":()=>button.disabled=true
    });
    document.head.append(script);
  }
}

let dataVersion = 0;
async function refreshData() {
  const version = ++dataVersion;
  if (!staffMode && document.querySelector("#lookupResult .result-card") &&
      !document.querySelector("#lookupResult button:disabled")) lookup(true);
  await fetchLiveSheet();
  if (version !== dataVersion) return;
  if (state.date !== dateKey(liveSheetDate)) {
    await fetchSheetFor(parseDateKey(state.date));
    renderSlots();
  }
  let next;
  try { next = await api.catalog(); }
  catch {
    if (version === dataVersion) document.getElementById("gameGrid").textContent = "Katalog tidak dapat dimuat. Mencoba lagi dalam 30 detik.";
    return;
  }
  if (version !== dataVersion) return;
  if (JSON.stringify(next) === JSON.stringify(GAMES) && document.querySelector(".game-card")) return;
  GAMES = next;
  renderGames(document.getElementById("gameSearch").value,currentChip());
  const count = state.games.size;
  renderGamePick();
  if (count !== state.games.size && document.querySelector('[data-panel="3"].active')) goStep(2);
}
function selectRoom(id) {
  const select = document.getElementById("selRoom");
  select.value = id;
  select.dispatchEvent(new Event("change"));
  goStep(1);
  document.getElementById("reservasi").scrollIntoView();
}

function initGallery() {
  const pictures = document.querySelectorAll(".scene img");
  document.querySelectorAll(".slides button").forEach(button => {
    button.addEventListener("click", () => {
      pictures.forEach(img => img.hidden = !img.hidden);
      document.getElementById("sceneLabel").textContent = pictures[0].hidden
        ? "02 / 02   Grand Theft Auto VI" : "01 / 02   Ruang VIP";
    });
  });
  document.addEventListener("error", event => {
    const img = event.target;
    if (img.matches?.(".game-cover img, .pick img")) {
      img.hidden = true;
      img.parentElement.classList.add("no-cover");
    }
  }, true);
}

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
  const links = document.querySelectorAll(".fab-nav a, .tabbar a");
  const sections = document.querySelectorAll("#hero, main > section[id]");
  const updateNavigation = () => {
    let target = "#beranda";
    for (const section of sections) {
      if (section.getBoundingClientRect().top > 120) break;
      target = section.id === "hero" ? "#beranda" : "#" + section.id;
    }
    links.forEach(link => {
      const active = link.hash === target;
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  };
  updateNavigation();
  window.addEventListener("scroll", updateNavigation, {passive:true});
  links.forEach(link => link.addEventListener("click", () => setOpen(false)));
  document.addEventListener("click", (e) => {
    if (!menu.contains(e.target)) setOpen(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menu.classList.contains("open")) {
      setOpen(false);
      btn.focus();
    }
  });
}


/* ---------- Init ---------- */
document.addEventListener("DOMContentLoaded", () => {
  updateStaffLink();
  renderRooms();
  initGallery();
  document.getElementById("scheduleDay").onchange = selectDay;
  document.getElementById("gameGrid").textContent = "Memuat katalog…";
  renderGamePick();
  renderLive();
  initFabMenu();
  refreshData();
  setInterval(() => { if (!document.hidden) refreshData(); },30000);
  window.addEventListener("pageshow",e => { if (e.persisted) refreshData(); });
  document.addEventListener("visibilitychange",() => {
    if (!document.hidden) refreshData();
  });

  // Select ruangan
  const selRoom = document.getElementById("selRoom");
  selRoom.innerHTML = ROOMS.filter(r => r.reservable)
    .map(r => `<option value="${r.id}">${r.name}, ${fmtIDR(r.hourly)}/jam</option>`).join("");
  selRoom.value = state.roomId;
  selRoom.addEventListener("change", () => { state.roomId = selRoom.value; state.start = null; syncVipOptions(); syncStep1(); renderGamePick(); });
  const selVipRoom = document.getElementById("selVipRoom");
  const syncVipOptions = () => {
    const nums = state.roomId === switchRequest.id ? [7, 8, 9, 10, 11, 12, 13] :
      state.roomId === "vip-ps5" ? [7, 13] : [8, 9, 10, 11, 12];
    if (!nums.includes(state.vipRoom)) state.vipRoom = nums[0];
    selVipRoom.innerHTML = nums.map(n => `<option value="${n}">VIP ${n}</option>`).join("");
    selVipRoom.value = state.vipRoom;
  };
  syncVipOptions();
  selVipRoom.addEventListener("change", () => { state.vipRoom = Number(selVipRoom.value); state.start = null; syncStep1(); });

  // Tanggal
  const inpDate = document.getElementById("inpDate");
  const setDateBounds = () => {
    const now = wibNow();
    inpDate.min = addDaysKey(dateKey(now),now.getHours() === 0 ? -1 : 0);
    inpDate.max = addDaysKey(dateKey(now),365);
  };
  setDateBounds();
  inpDate.addEventListener("focus",setDateBounds);
  inpDate.value = state.date;
  inpDate.addEventListener("change", () => {
    if (!inpDate.value || inpDate.value < inpDate.min || inpDate.value > inpDate.max) { inpDate.value = state.date; return; }
    delete sheetCache[inpDate.value];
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
      renderSummary();
    }));
  document.getElementById("dpFile").addEventListener("change", e => {
    state.dpFileName = "";
    document.getElementById("dpFileLabel").textContent = "Pilih bukti DP (JPG/PNG, maks. 5 MB)";
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { alert("Ukuran file maksimal 5 MB."); e.target.value = ""; return; }
    state.dpFileName = f.name;
    document.getElementById("dpFileLabel").textContent = "File dipilih: " + f.name;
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
    document.getElementById("dpFile").value = "";
    document.getElementById("dpFileLabel").textContent = "Unggah bukti pembayaran DP (JPG/PNG, maks 5 MB)";
    document.getElementById("agreeRules").checked = false;
    for (const id of ["inpName","inpPhone","lookupInput"]) document.getElementById(id).value = "";
    document.getElementById("selMember").selectedIndex = 0;
    document.getElementById("doneDetail").replaceChildren();
    document.getElementById("lookupResult").replaceChildren();
    renderGamePick(); syncStep1(); goStep(1);
    refreshData();
  });

  // Pencarian & filter
  document.getElementById("gameSearch").addEventListener("input", e =>
    renderGames(e.target.value, currentChip()));
  document.getElementById("heroChips").querySelectorAll(".chip").forEach(chip =>
    chip.addEventListener("click", () => {
      document.getElementById("heroChips").querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      renderGames(document.getElementById("gameSearch").value, chip.dataset.filter);
      document.getElementById("game").scrollIntoView();
    }));

  // Lookup
  document.getElementById("lookupInput").addEventListener("input", () => {
    lookupVersion++;
    document.getElementById("lookupResult").replaceChildren();
  });
  document.getElementById("lookupBtn").addEventListener("click", () => lookup());
  document.getElementById("lookupInput").addEventListener("keydown", e => {
    if (e.key === "Enter") lookup();
  });

  syncStep1();
});

function currentChip() {
  const active = document.querySelector("#heroChips .chip.active");
  return active ? active.dataset.filter : "all";
}
