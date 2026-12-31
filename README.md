# AtlasPlay

Sistem reservasi ruang VIP **Atlas Happy Gaming, Yogyakarta**. Pelanggan memilih konsol dan jadwal tanpa membuat akun. Staf mengelola permintaan WhatsApp, sesi bermain, dan laporan dari dashboard terpisah.

[Website](https://atlasplay-one.vercel.app/) · [Jadwal](https://atlasplay-one.vercel.app/#live) · [Reservasi VIP](https://atlasplay-one.vercel.app/#reservasi) · [Login staf](https://atlasplay-one.vercel.app/login.html)

[![Beranda AtlasPlay dengan foto ruang VIP dan pilihan reservasi](docs/images/atlasplay.jpg)](https://atlasplay-one.vercel.app/)

## Akses pengguna

| Pengguna | Fitur |
| --- | --- |
| Pelanggan | Melihat tarif, jadwal dan katalog game, memilih ruang VIP, lalu mengirim permintaan lewat WhatsApp. |
| Admin | Meninjau permintaan, mengonfirmasi atau menolak pesanan, mencatat reservasi di lokasi, memeriksa DP, serta memulai dan menyelesaikan sesi. |
| Supervisor | Memantau pemakaian ruang, mengekspor laporan CSV, meninjau pembatalan, mengelola katalog game dan akses admin. |

## Jadwal ruang VIP

[Jadwal](https://atlasplay-one.vercel.app/#live) menggabungkan jam terisi dari Google Sheets dan pemesanan website. Sistem memeriksa tab aktif setiap tiga menit. Pilih tanggal untuk melihat ketersediaan tiap ruang dan waktu sinkronisasi. Jika tab belum tersedia, periksa jadwal dengan admin sebelum mengonfirmasi.

## Alur reservasi WhatsApp

1. Pelanggan memilih PS4, PS5, atau Nintendo Switch, ruang VIP, tanggal, jam mulai, dan durasi.
2. Saat pelanggan memilih **Lanjut ke WhatsApp**, Supabase mencatat permintaan dengan status **Menunggu konfirmasi**. WhatsApp terbuka dengan kode dan rincian pesanan.
3. Pelanggan menekan **Kirim**. Admin mencocokkan kode dan nomor pelanggan di chat dengan data di dashboard.
4. Admin mengonfirmasi atau menolak permintaan. Untuk Nintendo Switch, admin mengisi total sewa yang telah disepakati.
5. Pelanggan kembali ke tab AtlasPlay, membuka **Cek reservasiku**, memilih kode, lalu menekan **Cek Status**. Gunakan **Salin kunci** sebelum menutup tab agar status bisa diperiksa di perangkat lain. Kunci ini bersifat pribadi dan tidak dikirim ke WhatsApp.

Pelanggan dapat menarik permintaan yang masih menunggu. Jika jam mulai sudah lewat tanpa konfirmasi, permintaan tampil sebagai **Kedaluwarsa**. Reservasi yang sudah dikonfirmasi mengikuti aturan pembatalan tersendiri.

**Slot terkunci saat admin mengonfirmasi.** Jika dua pelanggan meminta ruang dan waktu yang sama, database hanya menerima satu konfirmasi. Semua jadwal menggunakan WIB.

## Menjalankan proyek

Gunakan Node.js 22 atau lebih baru dan npm. Website memakai HTML, CSS, dan modul JavaScript yang dapat dijalankan langsung tanpa kompilasi.

```sh
git clone https://github.com/ibra14-gif/atlasplay.git
cd atlasplay
npm ci
npm run dev
```

Buka [localhost di port 3000](http://127.0.0.1:3000/). Jalankan `npm test` di terminal kedua untuk memeriksa halaman, referensi file lokal, dan sintaks JavaScript.

> [!IMPORTANT]
> Konfigurasi bawaan terhubung ke Supabase produksi. Gunakan proyek uji terpisah untuk mencoba transaksi, membuat akun, atau mengubah data. Ikuti [panduan Supabase](supabase/README.md) untuk mengatur database, akun staf, dan origin lokal.

## Struktur proyek

```text
public/                  Website yang diterbitkan ke Vercel
├── index.html           Beranda dan reservasi
├── login.html           Login staf
├── admin.html           Operasional harian
├── supervisor.html      Laporan dan pengelolaan akses
├── spv.html             Pengalihan dari alamat supervisor lama
├── css/                 Gaya dasar, beranda, dan dashboard
├── js/                  Logika halaman dan modul bersama
│   └── supabase/        Klien API dan konfigurasi publik
├── assets/              Foto ruangan dan gambar game
├── fonts/               Barlow dan Barlow Condensed
└── vendor/              SDK browser beserta lisensinya
supabase/
├── functions/           Edge Functions untuk permintaan dan akun
├── migrations/          Skema, hak akses, dan fungsi PostgreSQL
└── tests/               Pengujian transaksi dan peran pengguna
scripts/                 Server lokal dan pengujian website
docs/images/             Pratinjau untuk dokumentasi
```

## Pemeliharaan

- **Tampilan dan reservasi** — [app.js](public/js/app.js) mengatur katalog, jadwal, formulir, dan pesan WhatsApp. [staff.js](public/js/staff.js) mengatur login dan dashboard staf.
- **Data** — [client.mjs](public/js/supabase/client.mjs) menghubungkan halaman ke Supabase Auth, PostgreSQL, Storage, dan Edge Functions. Pengaturan publik ada di [project.mjs](public/js/supabase/project.mjs).
- **Deployment** — [vercel.json](vercel.json) menetapkan `public/` sebagai direktori website. Perubahan di `main` memicu deployment Vercel. Migrasi database dan Edge Functions diterapkan secara terpisah di Supabase.
- **Lisensi pihak ketiga** — [Barlow](public/fonts/barlow-LICENSE.txt), [Barlow Condensed](public/fonts/barlow-condensed-LICENSE.txt), dan [Supabase JS](public/vendor/supabase/LICENSE.txt).
