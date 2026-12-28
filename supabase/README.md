# Migrasi AtlasPlay ke Supabase

AtlasPlay memakai Supabase Auth, PostgreSQL, dan Storage. Staf yang sudah login dapat menyimpan pesanan dari beranda. Tamu membuat permintaan WhatsApp yang perlu dikonfirmasi oleh admin.

## Proyek atlasplay

Proyek hapoqupmycbasmxhttke berada di Singapore. Gunakan seluruh file migrations secara berurutan untuk proyek kosong. Hanya skema public yang perlu diekspos ke Data API. Biarkan atlas dan atlas_api privat.

1. Di Supabase Auth, nonaktifkan pendaftaran pengguna baru. Pelanggan tidak memerlukan akun.
2. Buat pengguna supervisor lewat Authentication > Users dan konfirmasi emailnya. Masukkan UUID akun pemilik sebagai pengganti placeholder di SQL Editor proyek.
3. Untuk karyawan baru, buka Supervisor > Akun admin. Isi nama, email dan kata sandi minimal 12 karakter. Periksa alamat sebelum menyimpan, karena akun langsung dikonfirmasi tanpa mengirim email. Untuk akun terkonfirmasi yang sudah ada, gunakan opsi pemberian akses tanpa membuat akun baru.

Fungsi create-admin memerlukan JWT pengguna yang valid dan peran supervisor aktif. Fungsi menggunakan Auth Admin API hanya di server. Trigger atlas_create_admin menangani penetapan peran admin serta pencatatan aktivitas saat akun Auth dibuat. Jalankan tests/provisioning.sql di database uji untuk memeriksa kegagalan transaksi, penetapan peran, pencabutan dan pemberian ulang akses. Jika domain berubah, sesuaikan ATLAS_ORIGIN di Supabase Edge Functions.

```sql
insert into atlas.staff(id,role)
values ('GANTI_DENGAN_UUID_DARI_AUTH'::uuid,'supervisor');
```

Kredensial demo tidak berlaku. Pencabutan akses menonaktifkan peran staf, tanpa menghapus akun Auth. Gunakan hanya publishable key di browser.

## Operasional dan pengujian

- Jalankan tests/roles.sql hanya pada database uji baru sesudah migrasi. Uji ini menggunakan transaksi dan rollback. Uji lokal memakai PostgreSQL 18 dengan tabel tiruan untuk auth.users, auth.uid(), storage.buckets dan storage.objects. Uji layanan terkelola tetap diperlukan.
- client.mjs menerima Supabase JS v2 yang dibuat dari Project URL dan publishable key. Uji login, pembatasan peran dan keluarnya sesi dengan dua akun berbeda. Gunakan alur undangan server untuk mengelola staf, tanpa mengirim kredensial istimewa ke browser.
- Data awal berisi tujuh ruang VIP, enam tarif paket dan dua belas game. Pada saat migrasi, tab 28 dan 29 Desember 2026 memuat 26 jam terisi. Slot tersebut tidak menyimpan nama, nomor HP atau nilai transaksi. Perubahan spreadsheet setelah migrasi tidak disalin. Simulasi browser lama tidak diimpor.
- Pasang Edge Function wa-request sesuai config.toml. Fungsi memeriksa origin, publishable key dan format data. Database membatasi permintaan per IP dan nomor, serta membatasi total permintaan. Akses ke atlas_wa_request hanya untuk service_role. Jalur ini tidak mengunci slot dan tidak menerima bukti pembayaran.
- Untuk pesanan WhatsApp, cocokkan kode dan nomor di chat dengan Detail pada filter Menunggu konfirmasi. Klik Konfirmasi reservasi atau Tolak permintaan. Hanya admin aktif dapat memutuskan. Untuk Nintendo Switch, isi total sewa yang disepakati. Jadwal terkunci saat konfirmasi berhasil. Membuka chat tidak membuktikan pesan terkirim.
- Gunakan tests/whatsapp.sql dan tests/counter.sql pada proyek uji untuk memeriksa izin dan transaksi.
- Pembatasan atlas_check_reserve disiapkan untuk server. Fungsi publik tetap terkunci oleh syarat aktivasi dan Turnstile. Jangan menonaktifkan pemeriksaan ini.
- Gunakan atlas_schedule untuk jam terisi per tanggal operasional WIB. Jam 24 dan 25 masih milik hari pembukaan. Pemesanan mengunci satu baris per jam per ruangan dalam transaksi. Daftar publik tidak memuat data pelanggan.
- Fungsi reserve sudah dipasang dan menolak pesanan sampai dikonfigurasi. Di Edge Functions Secrets, isi ATLAS_ORIGIN dengan origin situs tanpa garis miring akhir dan ATLAS_TURNSTILE_SECRET dengan secret Turnstile. Isi challengeSiteKey di project.mjs dengan site key publik. Widget dimuat oleh app.js. Tetapkan ATLAS_RESERVATIONS_ENABLED menjadi true hanya untuk pengujian terkendali setelah jadwal diverifikasi. Jangan simpan secret di Git.
- Simpan token rahasia yang dikembalikan reserve pada bukti pelanggan. Gunakan token untuk cek atau batal, bukan nomor HP atau kode tampilan. Jangan menuliskan token pada log, URL atau laporan.
- Bukti JPG dan PNG maksimal 5 MB masuk bucket privat atlas-proofs. Uji akses dengan akun sah dan tanpa sesi. Siapkan aturan retensi dan pembersihan file unggahan yang tidak dirujuk.
- Branch migrasi memakai SDK Supabase JS dari assets/supabase.js. Versinya dikunci dalam package-lock.json. Untuk memperbaruinya, salin kembali dist/umd/supabase.js dan LICENSE dari paket sesudah npm ci. Jalankan situs melalui HTTP. Halaman memuat ulang data setiap 30 detik selama tab aktif.
- Saat memelihara aplikasi, uji pengelolaan akun, sinkronisasi dua perangkat, pembayaran, penolakan akses serta pemulihan saat jaringan putus. Pastikan backup dan batas penggunaan hosting sesuai kebutuhan.

## Referensi

- [Kunci Supabase](https://supabase.com/docs/guides/api/api-keys)
- [Pengaturan Auth](https://supabase.com/docs/guides/auth/general-configuration)
- [Akses Storage](https://supabase.com/docs/guides/storage/security/access-control)
- [Validasi Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
