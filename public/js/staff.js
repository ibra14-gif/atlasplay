import {api,client,esc,gameNames} from "./shared.js";
import {playDate} from "./schedule.mjs";
const $ = id => document.getElementById(id);
const page = document.body.dataset.page;
const supervisor = page === "supervisor";
let rows = [], games = [], admins = [];
const bookings = () => rows;
let authorized = false;
const allowed = () => authorized;
const money = n => "Rp" + n.toLocaleString("id-ID");
const hour = n => String(n % 24).padStart(2,"0") + ".00";
const day = key => new Date(key + "T12:00:00").toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric"});
const isExample = b => b.code.startsWith("CONTOH-");
const waiting = b => b.status === "Menunggu konfirmasi";
const priceLabel = b => b.total ? money(b.total) : b.whatsapp ? "Belum ditentukan" : "Contoh";
const msg = (text, error=false) => {
  $("notice").textContent = text;
  $("notice").classList.toggle("error",error);
};
function guarded(fn) {
  return async event => {
    try { await fn(event); }
    catch (err) {
      if (dialog?.open) dialog.close();
      msg(page === "login" ? "Email, kata sandi, atau akses staf tidak valid." :
        err.code === "P0002" ? "Data tidak ditemukan. Pastikan akun sudah dikonfirmasi." :
        "Permintaan gagal. Periksa koneksi dan hak akses, lalu coba lagi.",true);
    }
  };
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
    msg("Memeriksa akun…");
    const role = await api.login(user,password);
    location.replace(role + ".html");
  });
}

async function logout() {
  await api.logout();
  location.replace("login.html");
}

async function changed(text) {
  await refresh();
  msg(text);
}
function line(left,right) {
  return `<div class="line"><div>${left}</div><div>${right}</div></div>`;
}
function empty(text) {
  return `<p class="blank">${text}</p>`;
}
function renderSettings() {
  $("accounts").innerHTML = admins.map(a => line(a.full_name ? `<b>${esc(a.full_name)}</b><small>${esc(a.email)}</small>` : esc(a.email),
    `<button class="remove" data-user="${esc(a.email)}">Cabut akses</button>`)).join("") || empty("Belum ada akun admin.");
  $("games").innerHTML = games.map(game => line(
    `<b>${esc(game.title)}</b><small>${esc(game.genre)} · ${esc(game.console)}</small>`,
    `<button class="remove" data-remove="${esc(game.id)}" aria-label="Hapus ${esc(game.title)}">Hapus</button>`
  )).join("") || empty("Katalog masih kosong. Tambahkan game pertama.");
}
function accountNotice(text,error=false) {
  $("accountNotice").textContent = text;
  $("accountNotice").classList.toggle("error",error);
}
async function createAdmin(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button");
  if (button.disabled || !authorized || !supervisor) return;
  const name = $("employeeName").value.trim();
  const email = $("employeeEmail").value.trim().toLowerCase();
  const password = $("employeePassword").value;
  if (!name) return accountNotice("Masukkan nama karyawan.",true);
  if (password !== $("employeeConfirm").value) {
    $("employeeConfirm").focus();
    return accountNotice("Konfirmasi kata sandi belum cocok.",true);
  }
  if (password.trim().length < 12 || new TextEncoder().encode(password).length > 72)
    return accountNotice("Gunakan minimal 12 karakter dan maksimal 72 byte.",true);
  if (admins.some(a=>a.email.toLowerCase() === email))
    return accountNotice("Email ini sudah memiliki akses admin.",true);
  button.disabled = true;
  accountNotice("Membuat akun…");
  try {
    await api.createAdmin(name,email,password);
    form.reset();
    accountNotice("Akun " + email + " berhasil dibuat. Karyawan sudah bisa masuk.");
    try { await refresh(); }
    catch { accountNotice("Akun berhasil dibuat. Muat ulang halaman untuk melihat daftar terbaru."); }
  } catch (err) {
    const response = err.context;
    const code = response?.json ? (await response.json().catch(()=>null))?.code : null;
    if (response?.status === 409) {
      $("existing").open = true;
      $("newUser").value = email;
      accountNotice("Email sudah terdaftar. Gunakan opsi akun yang sudah ada di bawah.",true);
    } else if ([401,403].includes(response?.status)) {
      accountNotice("Sesi supervisor tidak aktif. Silakan masuk kembali.",true);
    } else if (code === "password") {
      accountNotice("Pilih kata sandi yang lebih kuat dan unik.",true);
    } else if (response?.status === 429) {
      accountNotice("Terlalu banyak percobaan. Tunggu sebentar sebelum mencoba lagi.",true);
    } else {
      accountNotice("Pembuatan akun belum terkonfirmasi. Periksa email dan daftar admin sebelum mencoba lagi.",true);
    }
  } finally {
    button.disabled = false;
    $("employeePassword").value = "";
    $("employeeConfirm").value = "";
  }
}
function setupSettings() {
  $("createAdmin").onsubmit = createAdmin;
  $("add").onsubmit = guarded(async e => {
    e.preventDefault();
    const user = $("newUser").value.trim();
    await api.access(user,true);
    await changed("Akses admin diberikan.");
    accountNotice("Akses admin diberikan kepada " + user + ".");
    $("add").reset();
  });
  $("accounts").onclick = guarded(async e => {
    const user = e.target.dataset.user;
    if (user && confirm("Cabut akses admin " + user + "?")) {
      await api.access(user,false);
      await changed("Akses admin dicabut.");
      accountNotice("Akses admin dicabut untuk " + user + ".");
    }
  });
  $("addGame").onsubmit = guarded(async e => {
    e.preventDefault();
    const title = $("title").value.trim().replace(/\s+/g," ");
    if (!title || games.some(g => g.title.toLowerCase() === title.toLowerCase()))
      return msg("Isi judul baru yang belum ada di katalog.",true);
    const consoles = $("consoleChoice").value;
    const game = {
      id:crypto.randomUUID(),title,genre:$("genre").value,console:consoles,
      rooms:consoles.split(", ").map(c => "vip-" + c.toLowerCase()),img:$("cover").value.trim()
    };
    await api.addGame(game);
    await changed(title + " ditambahkan.");
    $("addGame").reset();
  });
  $("games").onclick = guarded(async e => {
    const game = games.find(g => g.id === e.target.dataset.remove);
    if (!game || !confirm("Hapus " + game.title + " dari katalog dan pilihan reservasi baru?")) return;
    await api.removeGame(game.id);
    await changed(game.title + " dihapus dari katalog.");
  });
  $("export").onclick = guarded(exportReport);
  $("period").onchange = guarded(refresh);
}

function range(list) {
  if (!supervisor || $("period").value === "all") return list;
  const today = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta"}).format(new Date());
  const first = new Date(today);
  first.setUTCDate(first.getUTCDate() - Number($("period").value) + 1);
  const from = first.toISOString().slice(0,10);
  return list.filter(b => playDate(b) >= from && playDate(b) <= today);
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
    ["Menunggu konfirmasi",list.filter(waiting).length],["DP perlu dicek",list.filter(pending).length],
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
  if (b.roomId === "vip-switch") return "VIP " + b.vipRoom + " · Nintendo Switch";
  return (b.vipRoom ? "VIP " + b.vipRoom : "VIP") + (b.roomId === "vip-ps5" ? " · PS5" : " · PS4");
}
function row(b) {
  const tone = b.cancelBy || pending(b) || waiting(b) ? "pending" : ["Dibatalkan","Dilepas","Ditolak","Kedaluwarsa"].includes(b.status)
    ? "cancelled" : b.status === "Selesai" ? "finished" : "";
  return `<button class="entry ${tone}" data-code="${esc(b.code)}">
    <span><b>${esc(b.name)}</b><small>${esc(b.code)}</small></span>
    <span>${esc(room(b))}<small>${day(playDate(b))} · ${hour(b.start)}–${hour(b.start+b.duration)}</small></span>
    <span>${priceLabel(b)}<small>${b.whatsapp ? "WhatsApp" : b.dp ? "DP · " + esc(b.dpStatus) : "Tanpa DP"}</small></span>
    <span class="state">${b.cancelBy ? "Menunggu persetujuan" : esc(b.status)}</span>
    <strong>Detail</strong>
  </button>`;
}
function renderList() {
  const q = $("query").value.trim().toLowerCase();
  const phone = value => String(value).replace(/[()\s-]/g,"").replace(/^\+?628/,"08");
  const status = $("filter").value;
  const date = $("date").value;
  const list = bookings().filter(b =>
    (!date || date === playDate(b)) && (!status || (status === "Menunggu Verifikasi" ? pending(b) : status === b.status)) &&
    ([b.code,b.name,b.phone].some(value => String(value).toLowerCase().includes(q)) ||
      (phone(q) && phone(b.phone).includes(phone(q))))
  ).sort((a,b) => Number(waiting(b))-Number(waiting(a)) || b.createdAt - a.createdAt);
  const actual = list.filter(b => !isExample(b));
  const examples = list.filter(isExample);
  $("bookings").innerHTML = (actual.map(row).join("") || empty("Belum ada reservasi yang cocok. Periksa filter atau buat reservasi di beranda.")) +
    (examples.length ? '<details><summary>Data contoh (' + examples.length + ')</summary>' + examples.map(row).join("") + '</details>' : "");
}
function actions(b) {
  if (b.cancelBy) return supervisor ? {approve:"Setujui pembatalan",deny:"Tolak pembatalan"} : {};
  if (supervisor) return {};
  if (waiting(b)) return {accept:"Konfirmasi reservasi",decline:"Tolak permintaan"};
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
let openSnapshot;
function details(b) {
  if (!b) return dialog.close();
  openSnapshot = JSON.stringify(b);
  selected = b.code;
  const lines = [
    ["Pelanggan",b.name],["Nomor HP",b.phone || "Tidak ada"],["Keanggotaan",b.member],
    ["Ruangan",room(b)],["Tanggal",day(playDate(b))],["Jam",hour(b.start) + "–" + hour(b.start+b.duration) + " WIB"],
    ["Game",gameNames(b).join(", ") || "Belum dipilih"],["Status",b.status],
    ["Total",priceLabel(b)],
    ["DP",b.dp ? b.dpStatus : "Tanpa DP"]
  ];
  if (b.memberDetail) lines.push(["Data member",b.memberDetail]);
  if (b.feedback) lines.push(["Kritik & saran",b.feedback]);
  if (b.dp && b.total) lines.push(["Nominal DP",money(Math.round(b.total/2000)*1000)]);
  if (b.cancelBy) lines.push(["Pengajuan pembatalan",b.cancelBy]);
  if (b.lastAction) lines.push(["Terakhir",b.lastAction]);
  $("detailTitle").textContent = b.code;
  $("detail").innerHTML = lines.map(([k,v]) => line(k,esc(v))).join("") +
    (waiting(b) ? line("Jadwal spreadsheet",'<span id="sheetCheck">Memeriksa…</span>') : "") +
    (waiting(b) ? '<p>Cocokkan kode dan nomor pelanggan dengan chat WhatsApp. Slot masih terbuka sampai admin mengonfirmasi.</p>' : "") +
    (waiting(b) && !supervisor && b.roomId === "vip-switch" ?
      '<label class="field">Total sewa Nintendo Switch (Rp)<input id="switchTotal" type="number" min="1" max="10000000" required></label>' : "") +
    (b.dpFile ? '<button class="btn btn-ghost" data-proof="yes">Lihat bukti DP</button>' : "") +
    '<div class="operations">' + Object.entries(actions(b)).map(([key,label],i) =>
      `<button class="btn ${i ? "btn-ghost" : "btn-gradient"}" data-action="${key}">${label}</button>`
    ).join("") + "</div>";
  if (!dialog.open) dialog.showModal();
  if (waiting(b)) inspectSheet(b);
}
async function inspectSheet(b) {
  const target = $("sheetCheck");
  if (!target) return;
  try {
    const [dates,slots] = await Promise.all([api.sheetDates(),api.schedule(b.date)]);
    const sync = dates.find(d=>d.day===b.date);
    const conflict = slots.some(s=>s.room===b.vipRoom && s.hour>=b.start && s.hour<b.start+b.duration);
    target.textContent = conflict ? "Slot sudah terisi. Pilih jadwal lain bersama pelanggan." :
      !sync || Date.now()-Date.parse(sync.synced)>600000 ? "Cek spreadsheet secara manual sebelum konfirmasi." :
      "Tidak ada benturan saat sinkronisasi terakhir.";
  } catch {
    target.textContent = "Belum bisa diperiksa. Cek langsung dengan admin.";
  }
}
async function operate(e) {
  const b = rows.find(item => item.code === selected);
  if (!b || !allowed()) return;
  if (JSON.stringify(b) !== openSnapshot) return details(b);
  if (e.target.dataset.proof) {
    const blob = await api.proof(b.dpFile);
    if (!dialog.open || b.code !== selected) return;
    const img = new Image();
    img.alt = "Bukti pembayaran DP";
    img.style.width = "100%";
    img.onload = img.onerror = () => URL.revokeObjectURL(img.src);
    img.src = URL.createObjectURL(blob);
    e.target.replaceWith(img);
    return;
  }
  const key = e.target.dataset.action;
  if (!key || !Object.hasOwn(actions(b),key)) return;
  const price = $("switchTotal");
  if (key === "accept" && price && !price.reportValidity()) return;
  if (!confirm(actions(b)[key] + " untuk " + b.code + "?")) return;
  if (e.target.disabled) return;
  for (const btn of $("detail").querySelectorAll("[data-action]")) btn.disabled = true;
  if (waiting(b)) {
    try {
      await api.decide(b.code,key==="accept",price?.valueAsNumber || null);
    } catch (err) {
      dialog.close();
      await refresh();
      return msg(err.code === "23505" ? "Slot sudah terisi. Hubungi pelanggan untuk memilih jadwal lain." :
        err.message === "past_slot" ? "Jam mulai sudah lewat. Hubungi pelanggan untuk menjadwalkan ulang." :
        "Periksa kembali status permintaan dan koneksi sebelum mencoba lagi.",true);
    }
  } else await api.action(b.code,key);
  dialog.close();
  await changed(b.code + " diperbarui.");
}
let version = 0;
async function refresh() {
  const request = ++version;
  const {data:{session}} = await client.auth.getSession();
  const role = session && await api.role();
  if (request !== version) return;
  authorized = role === page;
  if (!authorized) {
    dialog.close();
    $("detail").replaceChildren();
    rows = [];
    document.querySelector(".desk").hidden = true;
    return location.replace((role || "login") + ".html");
  }
  $("user").textContent = session.user.email;
  const data = await Promise.all([api.bookings(),...(supervisor ? [api.catalog(),api.admins()] : [])]);
  if (request !== version) return;
  [rows,games = [],admins = []] = data;
  const list = rows;
  metrics(range(list.filter(b => !isExample(b))));
  if (supervisor) {
    renderSettings();
    $("requests").innerHTML = list.filter(b => b.cancelBy).map(row).join("") || empty("Tidak ada pengajuan menunggu.");
  }
  renderList();
  if (dialog.open) {
    const latest = list.find(b => b.code === selected);
    if (!latest || JSON.stringify(latest) !== openSnapshot) details(latest);
    else if (waiting(latest)) inspectSheet(latest);
  }
  document.querySelector(".desk").hidden = false;
}
function init() {
  if (page === "login") return login();
  $("logout").onclick = guarded(logout);
  msg("Memuat data…");
  if (supervisor) setupSettings();
  for (const id of ["query","date","filter"]) $(id).oninput = guarded(renderList);
  $("reset").onclick = guarded(() => {
    for (const id of ["query","date","filter"]) $(id).value = "";
    if (supervisor) $("period").value = "all";
    return refresh();
  });
  document.querySelector(".desk").onclick = guarded(e => {
    const button = e.target.closest("[data-code]");
    if (button && allowed()) details(bookings().find(b => b.code === button.dataset.code));
  });
  $("detail").onclick = guarded(operate);
  window.addEventListener("pageshow",guarded(e => e.persisted && refresh()));
  document.addEventListener("visibilitychange",guarded(() => !document.hidden && refresh()));
  setInterval(guarded(() => !document.hidden && refresh()),30000);
  return refresh().then(() => msg(""));
}
guarded(init)();
