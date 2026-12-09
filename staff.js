"use strict";
const SUPERVISOR_USER = "supervisor";
const SUPERVISOR_PASS = "atlas2026";
const ACC_KEY = "atlasplay-admin-accounts";
const LS_KEY = "atlasplay-bookings-v1";
function loadAccounts() {
  try { const raw = localStorage.getItem(ACC_KEY); if (raw) return JSON.parse(raw); } catch (e) {}
  const seed = [{ user: "admin", pass: "atlas2026" }];
  try { localStorage.setItem(ACC_KEY, JSON.stringify(seed)); } catch (e) {}
  return seed;
}
function saveAccounts(list) { try { localStorage.setItem(ACC_KEY, JSON.stringify(list)); } catch (e) {} }
function loadBookings() {
  try { return JSON.parse(localStorage.getItem(LS_KEY)) || []; } catch (e) { return []; }
}
function saveBookings(list) { localStorage.setItem(LS_KEY, JSON.stringify(list)); }
function role() { try { return sessionStorage.getItem("atlasplay-role"); } catch (e) { return null; } }
function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function fmtIDR(n) { return "Rp" + n.toLocaleString("id-ID"); }
function fmtHour(h) { return String(h % 24).padStart(2, "0") + ":00"; }
const ROOM_NAMES = { "vip-ps5": "VIP PS5", "vip-ps4": "VIP PS4", "reguler": "Reguler PS4" };

function doLogin() {
  const u = document.getElementById("loginUser").value.trim();
  const p = document.getElementById("loginPass").value;
  const hint = document.getElementById("loginHint");
  if (u === SUPERVISOR_USER && p === SUPERVISOR_PASS) {
    sessionStorage.setItem("atlasplay-role", "supervisor");
    location.href = "supervisor.html"; return;
  }
  if (loadAccounts().some(a => a.user === u && a.pass === p)) {
    sessionStorage.setItem("atlasplay-role", "admin");
    location.href = "admin.html"; return;
  }
  hint.textContent = "Username atau password salah.";
}
function logout() { sessionStorage.removeItem("atlasplay-role"); location.href = "login.html"; }

function renderBookings(box) {
  const list = loadBookings().slice().sort((a, b) => b.createdAt - a.createdAt);
  if (!list.length) { box.innerHTML = `<p class="empty-note">Belum ada reservasi masuk di browser ini.</p>`; return; }
  box.innerHTML = list.map(b => {
    const dpAmount = b.dp ? Math.round(b.total / 2 / 1000) * 1000 : 0;
    const d = new Date(b.date + "T00:00:00");
    return `<article class="admin-card">
      <div class="admin-card-head"><b>${esc(b.name)} <span class="code">${b.code}</span></b>
      <span class="status-pill status-${b.status}">${b.status}</span></div>
      <p>${ROOM_NAMES[b.roomId] || b.roomId}${b.vipRoom ? " · VIP " + b.vipRoom : ""} · ${d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · ${fmtHour(b.start)}–${fmtHour(b.start + b.duration)} (${b.duration} jam)</p>
      <p>No. HP ${esc(b.phone)} · ${esc(b.member)}</p>
      <p>Total ${fmtIDR(b.total)} · DP ${b.dp ? fmtIDR(dpAmount) : "tanpa DP"} · Status DP: <b>${b.dpStatus}</b>${b.dpFile ? " · Bukti: " + esc(b.dpFile) : ""}</p>
      <div class="admin-actions">
        ${b.dp && b.dpStatus === "Menunggu Verifikasi" ? `<button class="btn btn-gradient btn-sm" type="button" data-dp="Terverifikasi" data-code="${b.code}">Verifikasi DP</button>
        <button class="btn btn-danger btn-sm" type="button" data-dp="Ditolak" data-code="${b.code}">Tolak DP</button>` : ""}
        <label>Status reservasi <select data-status="${b.code}">
          ${["Terkonfirmasi", "Berlangsung", "Selesai", "Dibatalkan", "Dilepas"].map(x => `<option ${x === b.status ? "selected" : ""}>${x}</option>`).join("")}
        </select></label>
      </div></article>`;
  }).join("");
  box.querySelectorAll("[data-dp]").forEach(btn => btn.addEventListener("click", () => {
    const all = loadBookings(); const b = all.find(x => x.code === btn.dataset.code);
    if (b) { b.dpStatus = btn.dataset.dp; saveBookings(all); renderBookings(box); }
  }));
  box.querySelectorAll("[data-status]").forEach(sel => sel.addEventListener("change", () => {
    const all = loadBookings(); const b = all.find(x => x.code === sel.dataset.status);
    if (b) { b.status = sel.value; saveBookings(all); renderBookings(box); }
  }));
}

function renderAccounts(box) {
  const accounts = loadAccounts();
  box.innerHTML = `<div class="admin-card"><b>Kelola akun admin</b>
    ${accounts.map(a => `<p>${esc(a.user)} <button class="btn btn-danger btn-sm" type="button" data-del-acc="${esc(a.user)}">Hapus</button></p>`).join("") || "<p>Belum ada akun admin.</p>"}
    <div class="admin-actions">
      <input type="text" id="newAdminUser" placeholder="Username admin baru">
      <input type="text" id="newAdminPass" placeholder="Password">
      <button class="btn btn-gradient btn-sm" type="button" id="addAdminBtn">Buat akun admin</button>
    </div><p class="hint" id="accHint"></p></div>`;
  box.querySelectorAll("[data-del-acc]").forEach(btn => btn.addEventListener("click", () => {
    saveAccounts(loadAccounts().filter(a => a.user !== btn.dataset.delAcc)); renderAccounts(box);
  }));
  document.getElementById("addAdminBtn").addEventListener("click", () => {
    const u = document.getElementById("newAdminUser").value.trim();
    const p = document.getElementById("newAdminPass").value;
    const accounts = loadAccounts();
    if (!u || !p) { document.getElementById("accHint").textContent = "Username dan password wajib diisi."; return; }
    if (u === SUPERVISOR_USER || accounts.some(a => a.user === u)) { document.getElementById("accHint").textContent = "Username sudah dipakai."; return; }
    accounts.push({ user: u, pass: p }); saveAccounts(accounts); renderAccounts(box);
  });
}
