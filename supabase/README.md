# Migrasi AtlasPlay ke Supabase

Branch ini menyiapkan database dan adaptor API untuk pengujian. Situs utama masih memakai simulasi lokal. Jangan gunakan data pelanggan asli selama uji coba.

## Proyek atlasplay

Proyek hapoqupmycbasmxhttke berada di Singapore. Ketiga migrasi di folder migrations sudah diterapkan. Jangan menjalankannya kembali di proyek yang sama. Untuk proyek kosong lain, terapkan file sesuai urutan waktu, lalu perbarui project.mjs. Hanya skema public yang perlu diekspos ke Data API. Biarkan atlas dan atlas_api privat.

1. Di Supabase Auth, nonaktifkan pendaftaran pengguna baru. Pelanggan tidak memerlukan akun.
2. Buat pengguna supervisor lewat Authentication > Users dan konfirmasi emailnya. Masukkan UUID akun pemilik sebagai pengganti placeholder di SQL Editor proyek.
3. Untuk admin, supervisor bisa memberi atau mencabut akses lewat panel menggunakan email akun Auth yang sudah dikonfirmasi.

```sql
insert into atlas.staff(id,role)
values ('GANTI_DENGAN_UUID_DARI_AUTH'::uuid,'supervisor');
```

Akun lama dan kata sandi demo tidak diimpor. Peran diambil dari atlas.staff. Penonaktifan lewat active=false menolak tindakan berikutnya. Sesi staf saat ini belum dipakai oleh halaman lama. Jangan pernah menaruh secret key atau service_role di kode browser, Git, atau chat.

## Uji sebelum mengalihkan situs

- Jalankan tests/roles.sql hanya pada database uji baru sesudah migrasi. Uji ini menggunakan transaksi dan rollback. Uji lokal memakai PostgreSQL 18 dengan tabel tiruan untuk auth.users, auth.uid(), storage.buckets dan storage.objects. Uji layanan terkelola tetap diperlukan.
- client.mjs menerima Supabase JS v2 yang dibuat dari Project URL dan publishable key. Uji login, pembatasan peran dan keluarnya sesi dengan dua akun berbeda. Gunakan alur undangan server untuk mengelola staf, tanpa mengirim kredensial istimewa ke browser.
- Data awal berasal dari repo, termasuk tujuh ruang, enam tarif paket VIP dan dua belas game. Katalog yang diubah di browser lokal dan data lama dari spreadsheet belum diimpor. Cocokkan reservasi aktif dan jam lintas tengah malam sebelum mengalihkan sumber jadwal.
- Gunakan atlas_schedule untuk jam terisi per tanggal operasional WIB. Jam 24 dan 25 masih milik hari pembukaan. Pemesanan mengunci satu baris per jam per ruangan dalam transaksi. Daftar publik tidak memuat data pelanggan.
- Fungsi reserve sudah dipasang dan menolak pesanan sampai dikonfigurasi. Di Edge Functions Secrets, isi ATLAS_ORIGIN dengan origin situs tanpa garis miring akhir dan ATLAS_TURNSTILE_SECRET dengan secret Turnstile. Isi challengeSiteKey di project.mjs dengan site key publik. Widget dimuat oleh app.js. Tetapkan ATLAS_RESERVATIONS_ENABLED menjadi true hanya untuk pengujian terkendali setelah jadwal diverifikasi. Jangan simpan secret di Git.
- Simpan token rahasia yang dikembalikan reserve pada bukti pelanggan. Gunakan token untuk cek atau batal, bukan nomor HP atau kode tampilan. Jangan menuliskan token pada log, URL atau laporan.
- Bukti JPG dan PNG maksimal 5 MB masuk bucket privat atlas-proofs. Uji akses dengan akun sah dan tanpa sesi. Siapkan aturan retensi dan pembersihan file unggahan yang tidak dirujuk.
- Branch migrasi memakai SDK Supabase JS dari assets/supabase.js. Versinya dikunci dalam package-lock.json. Untuk memperbaruinya, salin kembali dist/umd/supabase.js dan LICENSE dari paket sesudah npm ci. Jalankan situs melalui HTTP. Halaman memuat ulang data setiap 30 detik selama tab aktif.
- Sebelum rilis, uji pengelolaan akun, sinkronisasi dua perangkat, pembayaran, penolakan akses serta pemulihan saat jaringan putus. Siapkan backup dan verifikasi persyaratan hosting. Jangan mengaktifkan fallback tulis ke localStorage saat layanan gagal.

## Referensi

- [Kunci Supabase](https://supabase.com/docs/guides/api/api-keys)
- [Pengaturan Auth](https://supabase.com/docs/guides/auth/general-configuration)
- [Akses Storage](https://supabase.com/docs/guides/storage/security/access-control)
- [Validasi Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
