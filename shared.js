"use strict";
const BOOKING_KEY = "atlasplay_bookings_v1";
const CATALOG_KEY = "atlasplay_catalog_v1";
const defaults = [
  { id: "spiderman2", title: "Marvel's Spider-Man 2", genre: "Aksi", console: "PS5", img: "https://cdn.awsli.com.br/600x1000/2293/2293972/produto/401982071/398f3ee953734017b5480369662a9725-3q0yvg9kwh.png", rooms: ["vip-ps5"] },
  { id: "gtavi", title: "Grand Theft Auto VI", genre: "Aksi", console: "PS5", img: "assets/gtavi-cover.jpg", rooms: ["vip-ps5"] },
  { id: "gow", title: "God of War Ragnarök", genre: "Aksi", console: "PS5, PS4", img: "https://nsgames.org/wp-content/uploads/2024/11/God-of-War-Rangarok-PS5.jpg", rooms: ["vip-ps5", "vip-ps4"] },
  { id: "elden", title: "Elden Ring", genre: "Aksi", console: "PS5, PS4", img: "https://ploen.social/media_proxy/111629472737437455/original", rooms: ["vip-ps5", "vip-ps4"] },
  { id: "yotei", title: "Ghost of Yōtei", genre: "Aksi", console: "PS5", img: "https://storegamesuruguay.com/files/images/thumbs/productos_300x400_1737672379-ghost-of-ytei-ps5-pre-orden-0.webp", rooms: ["vip-ps5"] },
  { id: "fc26", title: "EA Sports FC 26", genre: "Olahraga", console: "PS5, PS4", img: "https://i.otto.de/i/otto/442342a0-1ad7-4d1b-9a6f-d50062a733cd?$responsive_ft2$", rooms: ["vip-ps5", "vip-ps4"] },
  { id: "fc25", title: "EA Sports FC 25", genre: "Olahraga", console: "PS5, PS4", img: "https://www.levelupstore.co.ke/wp-content/uploads/2024/09/FC-25-PS5.jpg", rooms: ["vip-ps5", "vip-ps4"] },
  { id: "tekken8", title: "Tekken 8", genre: "Fighting", console: "PS5", img: "https://images.igdb.com/igdb/image/upload/t_1080p/co7lbb.jpg", rooms: ["vip-ps5"] },
  { id: "gt7", title: "Gran Turismo 7", genre: "Balap", console: "PS5, PS4", img: "https://zozila.com/wp-content/uploads/2021/11/e9c1ae8a839f2dc2b21f0f977d69ee08-gt-7-ps5.jpg", rooms: ["vip-ps5", "vip-ps4"] },
  { id: "wukong", title: "Black Myth: Wukong", genre: "Aksi", console: "PS5", img: "https://d22fxaf9t8d39k.cloudfront.net/b675099f500e3684f4524c47fc7cef48a646f3edf416c85e24908c695cc6a18c911.png", rooms: ["vip-ps5"] },
  { id: "helldivers2", title: "Helldivers 2", genre: "Aksi", console: "PS5", img: "https://http2.mlstatic.com/D_Q_NP_2X_999501-MLU73958473565_012024-V-helldivers-2-ps5.webp", rooms: ["vip-ps5"] },
  { id: "astrobot", title: "Astro Bot", genre: "Platform", console: "PS5", img: "https://acdn-us.mitiendanube.com/stores/002/010/293/products/4-15880a812a9d858efd17406724982158-1024-1024.webp", rooms: ["vip-ps5"] },
];

function readCatalog() {
  const saved = JSON.parse(localStorage.getItem(CATALOG_KEY) || '{"added":[],"removed":[]}');
  return {...saved, active: [...saved.added, ...defaults].filter(game => !saved.removed.includes(game.id))};
}

function gameNames(booking) {
  return booking.gameTitles || booking.games.map(id => defaults.find(g => g.id === id)?.title || id);
}

function requestCancellation(b, by) {
  if (b.status !== "Terkonfirmasi" || b.cancelBy) return;
  if (b.dp && b.dpStatus === "Terverifikasi") b.cancelBy = by;
  else b.status = "Dibatalkan";
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
