# Supabase untuk AtlasPlay

[Kembali ke dokumentasi utama](../README.md)

AtlasPlay menggunakan Auth untuk login staf, PostgreSQL untuk reservasi dan jadwal, serta Storage untuk bukti pembayaran. Pelanggan dapat mengirim permintaan tanpa akun.

## Menyiapkan proyek uji

1. Buat proyek Supabase terpisah. Jalankan [migrasi SQL](migrations/) sesuai urutan nama file pada database kosong. Untuk Data API, cukup ekspos skema `public`. Biarkan `atlas` dan `atlas_api` privat.
2. Nonaktifkan pendaftaran publik di Supabase Auth. Buat pengguna supervisor pertama melalui **Authentication → Users**, konfirmasi email, lalu gunakan UUID pengguna tersebut pada perintah berikut di SQL Editor.

   ```sql
   insert into atlas.staff(id, role)
   values ('GANTI_DENGAN_UUID_DARI_AUTH'::uuid, 'supervisor');
   ```

3. Di salinan lokal [project.mjs](../public/js/supabase/project.mjs), ganti `url` dan `publishableKey` dengan nilai proyek uji. Pertahankan `challengeSiteKey` kosong untuk alur WhatsApp. Jangan commit konfigurasi uji.
4. Atur `ATLAS_ORIGIN` pada proyek uji menjadi `http://127.0.0.1:3000` tanpa garis miring akhir. Pasang Edge Functions dengan pengaturan JWT sesuai [config.toml](config.toml). Gunakan origin website yang sesuai untuk setiap lingkungan.
5. Jalankan `npm run dev` dari direktori utama. Masuk sebagai supervisor dan buka **Akun admin** untuk membuat akun admin uji.

> [!WARNING]
> Hanya URL proyek dan kunci publik yang boleh dimuat di browser. Simpan secret key, kunci `service_role`, dan secret Turnstile di sisi server. Jangan masukkan kata sandi, token reservasi, atau data pelanggan ke Git.

## Edge Functions

| Fungsi | Penggunaan | Kontrol akses |
| --- | --- | --- |
| [wa-request](functions/wa-request/index.ts) | Membuat permintaan WhatsApp tanpa mengunci slot | Memeriksa origin, kunci publik dan format data. Database membatasi frekuensi per IP, per nomor dan total permintaan. |
| [create-admin](functions/create-admin/index.ts) | Membuat pengguna Auth dan menetapkan peran admin | Memerlukan JWT dan peran supervisor aktif. Trigger `atlas_create_admin` mencatat perubahan. |
| [reserve](functions/reserve/index.ts) | Reservasi langsung dengan opsi unggah bukti DP | Dinonaktifkan secara bawaan. Memerlukan verifikasi Turnstile dan aktivasi eksplisit di server. |

Untuk menguji jalur langsung di proyek uji, verifikasi jadwal terlebih dahulu. Isi `ATLAS_TURNSTILE_SECRET` dan `ATLAS_RESERVATIONS_ENABLED=true` di Edge Functions Secrets serta `challengeSiteKey` di konfigurasi browser. Pengaturan ini mengganti alur WhatsApp untuk tamu.

## Operasional

- **Akun staf** — Supervisor mengisi nama, email dan kata sandi minimal 12 karakter. Periksa alamat email karena akun baru langsung dikonfirmasi. Akun terkonfirmasi yang sudah ada dapat diberi akses kembali. Pencabutan akses menonaktifkan peran tanpa menghapus akun Auth.
- **Antrean WhatsApp** — Klik pelanggan membuat permintaan meski pesan belum dikirim. Admin perlu mencocokkan kode dan nomor dengan chat. Konfirmasi dan penguncian slot berlangsung dalam satu transaksi. Dashboard memperbarui daftar setiap 30 detik saat tab aktif dan dialog tertutup.
- **Jadwal** — `atlas_schedule` hanya menampilkan ruang dan jam yang terisi. Jam 24 dan 25 merujuk ke pukul 00.00 dan 01.00 pada hari berikutnya. Database menyimpan keduanya pada tanggal operasional saat tempat buka.
- **Bukti reservasi** — Untuk pemesanan yang menghasilkan kunci rahasia, gunakan kunci tersebut untuk cek status atau pembatalan. Kode yang tampil dalam chat hanya untuk pencocokan pesanan. Hindari menaruh kunci rahasia di log, URL, atau laporan.
- **Bukti DP** — Bucket privat `atlas-proofs` menerima JPG dan PNG maksimum 5 MB. Periksa akses staf, retensi, dan unggahan yang tidak lagi dirujuk.

## Pengujian

Jalankan berkas SQL pada database uji setelah seluruh migrasi selesai. Setiap skenario memakai transaksi yang dibatalkan setelah pengujian.

| Berkas | Cakupan |
| --- | --- |
| [roles.sql](tests/roles.sql) | Batas akses dan perubahan status reservasi |
| [counter.sql](tests/counter.sql) | Transaksi reservasi oleh staf |
| [provisioning.sql](tests/provisioning.sql) | Pembuatan akun, pencabutan, dan pemulihan akses |
| [whatsapp.sql](tests/whatsapp.sql) | Duplikasi, konfirmasi, penolakan, konflik jadwal, serta tarif Switch |
| [receipts.sql](tests/receipts.sql) | Kunci pelanggan, penarikan permintaan, dan perlindungan saat admin sudah mengonfirmasi |

Uji juga login dan logout dengan dua peran berbeda, sinkronisasi antarperangkat, dan pemulihan setelah koneksi terputus.

## Catatan migrasi dan SDK

Migrasi awal menyediakan tujuh ruang VIP, enam tarif paket, dan dua belas game. Proyek produksi di Singapore juga menerima 26 jam terisi dari spreadsheet 28–29 Desember 2026 tanpa data pelanggan atau nilai transaksi. Sinkronisasi berikutnya memakai [sheet-sync](functions/sheet-sync/index.ts) dan tabel privat `atlas.sheet_days`. Simulasi browser lama tidak diimpor.

### Jadwal dari Google Sheets

- Supabase Cron menjalankan `atlas.pull_sheet()` setiap tiga menit. Gunakan proyek dengan pg_cron dan pg_net. Di proyek baru, isi `atlas.sheet_config(workbook, endpoint)` dengan ID spreadsheet yang bisa dibaca oleh server dan URL fungsi sheet-sync. Kunci pemanggil dibuat oleh database. Untuk pindah file, ubah kolom `workbook` pada baris yang sama.
- Nama tab harus memuat tanggal seperti `KAMIS 31/12`. A1 berisi tanggal lengkap seperti `KAMIS, 31 DESEMBER 2026`. Pertahankan dua blok VIP 7–9 dan VIP 10–13 dengan 17 baris jam mulai 09.00 sampai 01.00. Kolom status atau nama yang terisi menandakan jam terpakai. Kosongkan keduanya atau tandai batal untuk melepas jam.
- Tab kemarin, hari ini dan mendatang diperiksa setiap siklus. Riwayat hingga 14 hari diperiksa ulang setiap jam. Hari yang formatnya gagal dibaca mempertahankan hasil terakhir. Hapus isi slot pada tab yang masih ada untuk membatalkan jadwal. Menghapus tab tidak menghapus hasil terakhir.
- Data bergerak satu arah. Server menyimpan tanggal, waktu sinkronisasi dan pasangan nomor ruang dengan jam. Perubahan spreadsheet tidak mengubah status transaksi atau laporan pendapatan. Jalankan [sheet.sql](tests/sheet.sql) di database uji untuk memeriksa benturan dan pembatalan.

Versi Supabase JS dikunci di [package-lock.json](../package-lock.json). Setelah memperbarui dependensi, salin `dist/umd/supabase.js` dan lisensi dari `node_modules/@supabase/supabase-js/` ke [public/vendor/supabase](../public/vendor/supabase/). Jalankan pengujian sebelum deployment.

## Referensi

[Kunci Supabase](https://supabase.com/docs/guides/api/api-keys) · [Pengaturan Auth](https://supabase.com/docs/guides/auth/general-configuration) · [Akses Storage](https://supabase.com/docs/guides/storage/security/access-control) · [Validasi Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
