"use strict";
const $ = id => document.getElementById(id);
const page = document.body.dataset.page;
const supervisor = page === "supervisor";
const accountsKey = "atlasplay-admin-accounts";
const sessionKey = "atlasplay-staff-v2";
const demoPassword = "atlas2026";
const accounts = () => JSON.parse(localStorage.getItem(accountsKey) || "null") ?? [{ user:"admin", pass:demoPassword }];
const bookings = () => JSON.parse(localStorage.getItem(BOOKING_KEY) || "[]");
const money = n => "Rp" + n.toLocaleString("id-ID");
const hour = n => String(n % 24).padStart(2,"0") + ".00";
const day = key => new Date(key + "T12:00:00").toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric"});
const isExample = b => b.code.startsWith("CONTOH-");
const msg = (text, error=false) => {
  $("notice").textContent = text;
  $("notice").classList.toggle("error",error);
};
function guarded(fn) {
  return async event => {
    try { await fn(event); }
    catch (err) {
      console.error(err);
      msg("Data lokal tidak dapat diproses. Periksa izin dan kapasitas penyimpanan browser.",true);
    }
  };
}

async function verifier(password,salt) {
  const raw = new TextEncoder().encode(password);
  const key = await crypto.subtle.importKey("raw",raw,"PBKDF2",false,["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name:"PBKDF2",salt:new TextEncoder().encode(salt),iterations:600000,hash:"SHA-256"
  },key,256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

function login() {
  $("togglePassword").onclick = e => {
    const show = $("loginPass").type === "password";
    $("loginPass").type = show ? "text" : "password";
    e.target.textContent = show ? "Sembunyikan" : "Lihat";
    $("loginPass").focus();
  };
  $("loginForm").onsubmit = guarded(async e => {
    e.preventDefault();
    const user = $("loginUser").value.trim();
    const password = $("loginPass").value;
    const role = user === "supervisor" ? "supervisor" : "admin";
    const account = role === "supervisor" ? {pass:demoPassword} : accounts().find(a => a.user === user);
    msg("Memeriksa akun…");
    const ok = account && (account.salt ? await verifier(password,account.salt) === account.hash : account.pass === password);
    if (!ok) return msg("Nama pengguna atau kata sandi salah.",true);
    sessionStorage.setItem(sessionKey,JSON.stringify({user,role,id:account.id}));
    location.replace(role + ".html");
  });
}

function logout() {
  sessionStorage.removeItem(sessionKey);
  sessionStorage.removeItem("atlasplay-role");
  location.replace("login.html");
}
function allowed() {
  const session = JSON.parse(sessionStorage.getItem(sessionKey) || "null");
  if (!session || !(session.role === "supervisor" ? session.user === "supervisor" :
    session.role === "admin" && accounts().some(a => a.user === session.user && a.id === session.id))) {
    logout();
    return false;
  }
  if (page !== session.role) {
    location.replace(session.role + ".html");
    return false;
  }
  $("user").textContent = session.user;
  return true;
}
function update(key,value,text) {
  if (!allowed() || (!supervisor && key !== BOOKING_KEY)) return;
  localStorage.setItem(key,JSON.stringify(value));
  refresh();
  msg(text);
}
function line(left,right) {
  return `<div class="line"><div>${left}</div><div>${right}</div></div>`;
}
function empty(text) {
  return `<p class="blank">${text}</p>`;
}
function renderSettings() {
  $("accounts").innerHTML = accounts().map(a => line(esc(a.user),
    `<button class="remove" data-user="${esc(a.user)}">Hapus akun</button>`)).join("") || empty("Belum ada akun admin.");
  $("games").innerHTML = readCatalog().active.map(game => line(
    `<b>${esc(game.title)}</b><small>${esc(game.genre)} · ${esc(game.console)}</small>`,
    `<button class="remove" data-remove="${esc(game.id)}" aria-label="Hapus ${esc(game.title)}">Hapus</button>`
  )).join("") || empty("Katalog masih kosong. Tambahkan game pertama.");
}
function setupSettings() {
  $("add").onsubmit = guarded(async e => {
    e.preventDefault();
    const user = $("newUser").value.trim();
    if (!user || !$("newPass").value.trim()) return msg("Isi nama dan kata sandi.",true);
    const id = crypto.randomUUID();
    const hash = await verifier($("newPass").value,id);
    const list = accounts();
    if (user.toLowerCase() === "supervisor" || list.some(a => a.user.toLowerCase() === user.toLowerCase()))
      return msg("Nama pengguna sudah dipakai.",true);
    update(accountsKey,[...list,{user,id,salt:id,hash}],"Akun admin dibuat.");
    $("add").reset();
  });
  $("accounts").onclick = guarded(e => {
    const user = e.target.dataset.user;
    if (user && confirm("Hapus akses admin " + user + "?"))
      update(accountsKey,accounts().filter(a => a.user !== user),"Akun admin dihapus.");
  });
  $("addGame").onsubmit = guarded(e => {
    e.preventDefault();
    const title = $("title").value.trim().replace(/\s+/g," ");
    const catalog = readCatalog();
    if (!title || catalog.active.some(g => g.title.toLowerCase() === title.toLowerCase()))
      return msg("Isi judul baru yang belum ada di katalog.",true);
    const consoles = $("consoleChoice").value;
    const game = {
      id:crypto.randomUUID(),title,genre:$("genre").value,console:consoles,
      rooms:consoles.split(", ").map(c => "vip-" + c.toLowerCase()),img:$("cover").value.trim()
    };
    update(CATALOG_KEY,{added:[game,...catalog.added],removed:catalog.removed},title + " ditambahkan.");
    $("addGame").reset();
  });
  $("games").onclick = guarded(e => {
    const catalog = readCatalog();
    const game = catalog.active.find(g => g.id === e.target.dataset.remove);
    if (!game || !confirm("Hapus " + game.title + " dari katalog dan pilihan reservasi baru?")) return;
    const added = catalog.added.filter(g => g.id !== game.id);
    if (defaults.some(g => g.id === game.id)) catalog.removed.push(game.id);
    update(CATALOG_KEY,{added,removed:catalog.removed},game.title + " dihapus dari katalog.");
  });
  $("export").onclick = guarded(exportReport);
  $("period").onchange = guarded(refresh);
}

function range(list) {
  if (!supervisor || $("period").value === "all") return list;
  const today = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta"}).format(new Date());
  const first = new Date(today);
  first.setUTCDate(first.getUTCDate() - Number($("period").value) + 1);
  return list.filter(b => b.date >= first.toISOString().slice(0,10) && b.date <= today);
}
function sum(list,key) {
  return list.reduce((n,b) => n + Number(b[key] || 0),0);
}
function reportRows(list) {
  return Array.from({length:7},(_,i) => {
    const room = i + 7;
    const rows = list.filter(b => b.vipRoom === room && b.status === "Selesai");
    return ["VIP " + room,rows.length,sum(rows,"duration"),sum(rows,"total")];
  });
}
function exportReport() {
  if (!allowed() || !supervisor) return;
  const rows = reportRows(range(bookings().filter(b => !isExample(b))));
  const csv = ["Ruangan,Sesi selesai,Jam,Nilai sewa (Rp)",...rows.map(row => row.join(","))].join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  link.download = "atlas-vip-" + $("period").value + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href),1000);
}
function metrics(list) {
  const done = list.filter(b => b.status === "Selesai");
  const values = supervisor ? [
    ["Reservasi",list.length],["Sesi selesai",done.length],["Jam bermain",sum(done,"duration")],["Nilai sewa",money(sum(done,"total"))]
  ] : [
    ["Reservasi",list.length],["DP perlu dicek",list.filter(pending).length],
    ["Sedang main",list.filter(b => b.status === "Berlangsung").length],["Sesi selesai",done.length]
  ];
  $("metrics").innerHTML = values.map(([label,n]) => `<div>${label}<strong>${n}</strong></div>`).join("");
  if (!supervisor) return;
  const rows = reportRows(list);
  const peak = Math.max(1,...rows.map(r => r[2]));
  $("bars").innerHTML = rows.map(([room,,hours]) =>
    `<div><b>${room}</b><meter min="0" max="${peak}" value="${hours}" aria-label="${room}, ${hours} jam"></meter>${hours} jam</div>`
  ).join("");
}

function pending(b) {
  return b.dp && b.dpStatus === "Menunggu Verifikasi" && b.status === "Terkonfirmasi";
}
function room(b) {
  return (b.vipRoom ? "VIP " + b.vipRoom : "VIP") + (b.roomId === "vip-ps5" ? " · PS5" : " · PS4");
}
function row(b) {
  const tone = b.cancelBy || pending(b) ? "pending" : ["Dibatalkan","Dilepas"].includes(b.status)
    ? "cancelled" : b.status === "Selesai" ? "finished" : "";
  return `<button class="entry ${tone}" data-code="${esc(b.code)}">
    <span><b>${esc(b.name)}</b><small>${esc(b.code)}</small></span>
    <span>${esc(room(b))}<small>${day(b.date)} · ${hour(b.start)}–${hour(b.start+b.duration)}</small></span>
    <span>${b.total ? money(b.total) : "Contoh"}<small>${b.dp ? "DP · " + esc(b.dpStatus) : "Tanpa DP"}</small></span>
    <span class="state">${b.cancelBy ? "Menunggu persetujuan" : esc(b.status)}</span>
    <strong>Detail</strong>
  </button>`;
}
function renderList() {
  const q = $("query").value.trim().toLowerCase();
  const status = $("filter").value;
  const date = $("date").value;
  const list = range(bookings()).filter(b =>
    (!date || date === b.date) && (!status || (status === "Menunggu Verifikasi" ? pending(b) : status === b.status)) &&
    [b.code,b.name,b.phone].some(value => String(value).toLowerCase().includes(q))
  ).sort((a,b) => b.createdAt - a.createdAt);
  const actual = list.filter(b => !isExample(b));
  const examples = list.filter(isExample);
  $("bookings").innerHTML = (actual.map(row).join("") || empty("Belum ada reservasi yang cocok. Periksa filter atau buat reservasi di beranda.")) +
    (examples.length ? '<details><summary>Data contoh (' + examples.length + ')</summary>' + examples.map(row).join("") + '</details>' : "");
}
function actions(b) {
  if (b.cancelBy) return supervisor ? {approve:"Setujui pembatalan",deny:"Tolak pembatalan"} : {};
  if (supervisor) return {};
  if (b.status === "Berlangsung") return {finish:"Selesaikan sesi"};
  if (b.status !== "Terkonfirmasi") return {};
  const options = pending(b) ? {verify:"Verifikasi DP",reject:"Tolak DP"} :
    b.dpStatus === "Ditolak" ? {verify:"Verifikasi ulang DP"} : {start:"Mulai sesi"};
  if (b.dpStatus !== "Terverifikasi") options.release = "Lepas slot";
  options.cancel = b.dpStatus === "Terverifikasi" ? "Ajukan pembatalan" : "Batalkan reservasi";
  return options;
}
const dialog = document.querySelector("dialog");
let selected = null;
function details(b) {
  if (!b) return dialog.close();
  selected = b.code;
  const lines = [
    ["Pelanggan",b.name],["Nomor HP",b.phone || "Tidak ada"],["Keanggotaan",b.member],
    ["Ruangan",room(b)],["Tanggal",day(b.date)],["Jam",hour(b.start) + "–" + hour(b.start+b.duration)],
    ["Game",gameNames(b).join(", ") || "Belum dipilih"],["Status",b.status],
    ["Total",b.total ? money(b.total) : "Contoh"],
    ["DP",b.dp ? b.dpStatus : "Tanpa DP"]
  ];
  if (b.dp && b.total) lines.push(["Nominal DP",money(Math.round(b.total/2000)*1000)]);
  if (b.dpFile) lines.push(["Nama file",b.dpFile]);
  if (b.cancelBy) lines.push(["Pengajuan pembatalan",b.cancelBy]);
  if (b.lastAction) lines.push(["Terakhir",b.lastAction]);
  $("detailTitle").textContent = b.code;
  $("detail").innerHTML = lines.map(([k,v]) => line(k,esc(v))).join("") +
    (b.dp ? "<p>Simulasi DP hanya menyimpan nama file. Periksa pembayaran secara terpisah.</p>" : "") +
    '<div class="operations">' + Object.entries(actions(b)).map(([key,label],i) =>
      `<button class="btn ${i ? "btn-ghost" : "btn-gradient"}" data-action="${key}">${label}</button>`
    ).join("") + "</div>";
  if (!dialog.open) dialog.showModal();
}
function operate(e) {
  const key = e.target.dataset.action;
  if (!key || !allowed()) return;
  const all = bookings();
  const b = all.find(item => item.code === selected);
  const label = b && actions(b)[key];
  if (!label) return details(b);
  if (!confirm(label + " untuk " + b.code + "?")) return;
  switch (key) {
    case "verify": b.dpStatus = "Terverifikasi"; break;
    case "reject": b.dpStatus = "Ditolak"; break;
    case "start": b.status = "Berlangsung"; break;
    case "finish": b.status = "Selesai"; break;
    case "release": b.status = "Dilepas"; break;
    case "cancel": requestCancellation(b,$("user").textContent); break;
    case "approve": b.status = "Dibatalkan"; delete b.cancelBy; break;
    case "deny": delete b.cancelBy; break;
    default: return;
  }
  b.lastAction = label + " · " + $("user").textContent;
  dialog.close();
  update(BOOKING_KEY,all,b.code + " diperbarui.");
}
function refresh() {
  if (!allowed()) return;
  const list = bookings();
  metrics(range(list.filter(b => !isExample(b))));
  if (supervisor) {
    renderSettings();
    $("requests").innerHTML = list.filter(b => b.cancelBy).map(row).join("") || empty("Tidak ada pengajuan menunggu.");
  }
  renderList();
  if (dialog.open) details(list.find(b => b.code === selected));
  document.querySelector(".desk").hidden = false;
}
function init() {
  if (page === "login") return login();
  $("logout").onclick = logout;
  if (!allowed()) return;
  if (supervisor) setupSettings();
  for (const id of ["query","date","filter"]) $(id).oninput = guarded(renderList);
  $("reset").onclick = guarded(() => {
    for (const id of ["query","date","filter"]) $(id).value = "";
    if (supervisor) $("period").value = "all";
    refresh();
  });
  document.querySelector(".desk").onclick = guarded(e => {
    const button = e.target.closest("[data-code]");
    if (button && allowed()) details(bookings().find(b => b.code === button.dataset.code));
  });
  $("detail").onclick = guarded(operate);
  window.addEventListener("storage",guarded(refresh));
  window.addEventListener("pageshow",guarded(refresh));
  refresh();
}
guarded(init)();
