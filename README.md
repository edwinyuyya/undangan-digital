# Undangan Digital — prototipe

Platform undangan digital berbasis web untuk pernikahan, ulang tahun, dan acara lain. Satu aplikasi untuk:

- **Undangan personal** per tamu: `https://domain/i/<kode-acara>/<kode-tamu>` berisi nama tamu, jadwal, peta, RSVP, QR masuk, rekening, dan buku ucapan.
- **Dashboard** untuk admin (Anda, semua acara) dan klien (pemilik acara, hanya acaranya).
- **Scanner petugas** di HP penerima tamu: check-in, amplop, dan souvenir dengan satu QR.
- **Layar sambutan** di TV pintu masuk.

Tidak ada build step dan hanya 3 dependensi (`express`, `qrcode`, `jsqr`). Database SQLite satu file.

## Menjalankan

Butuh Node.js 22.5 atau lebih baru.

```bash
npm install
```

```bash
npm run seed
```

```bash
ADMIN_PASSWORD=ganti-password npm start
```

Buka http://localhost:3000/admin. Data contoh (`npm run seed`):

| | Pernikahan Raka & Sinta | Ulang tahun Kirana |
|---|---|---|
| Kode acara | `raka-sinta` | `ultah-kirana-5` |
| PIN petugas scanner | `111111` | `333333` |
| PIN klien | `222222` | `444444` |

Variabel lingkungan: `PORT` (3000), `ADMIN_PASSWORD` (default `admin123`, **wajib diganti**), `BASE_URL` (mis. `https://undangan.domainanda.com`, dipakai di link & QR), `DB_PATH`, `SECRET`.

> Kamera di scanner hanya jalan lewat **HTTPS** (atau localhost). Saat online, pasang di belakang HTTPS.

## Peran & akses

| Peran | Masuk dengan | Bisa apa |
|---|---|---|
| Admin (pemilik bisnis) | Password admin | Semua acara, buat/duplikat/hapus acara, ubah kode link & PIN klien |
| Klien (pemilik acara) | Kode acara + PIN klien | Kelola tamu, meja, konten, hadiah, ucapan acaranya sendiri |
| Petugas (penerima tamu, souvenir) | PIN petugas di halaman scanner | Hanya scan: check-in, amplop, souvenir, walk-in |
| Tamu | Link personal | Lihat undangan, RSVP, QR masuk, konfirmasi transfer, ucapan |

## Alur di hari H

1. **Sebelum acara**: impor tamu dari Excel (CSV), atur kategori (Reguler/VIP/VVIP/Keluarga), pihak (pria/wanita), kuota orang, sesi, dan meja. Kirim link lewat tombol **WA** di tab Tamu (pesan otomatis berisi nama & link). Cetak **stiker amplop** bernomor (tab Ringkasan → Cetak stiker amplop).
2. **Meja penerima tamu**: buka `/scan/<kode-acara>` di HP, masukkan PIN petugas, mode **Penerima Tamu**. Scan QR tamu → terlihat kategori, meja, kuota → atur jumlah orang → Check-in. Jika tamu membawa amplop, tempel stiker lalu scan stikernya: amplop otomatis tercatat atas nama tamu.
3. **Tim hitung amplop**: mode **Amplop** → scan stiker → ketik nominal → Simpan. Rekap per pihak langsung muncul di dashboard.
4. **Meja souvenir**: mode **Souvenir** → scan QR tamu. Sistem menolak bila tamu belum check-in atau souvenir sudah diambil (anti dobel). Badge VIP/VVIP muncul supaya souvenir khusus tidak tertukar.
5. **Tamu tanpa QR**: cari nama di kolom ketik, atau tombol **walk-in**.
6. **TV pintu masuk**: buka `/layar/<kode-acara>` → menampilkan nama tamu yang baru datang dan mejanya.

## Untuk klien baru ("role model")

Setiap pesanan = satu acara. Cara tercepat:

1. Buka acara contoh yang paling mirip → **Pengaturan → Duplikat sebagai acara baru**. Konten, tema, pengaturan, dan daftar meja ikut tersalin; tamu tidak.
2. Tab **Konten**: ganti nama, tanggal, lokasi, foto, rekening. Pilih tema.
3. Berikan kode acara + PIN klien ke klien supaya mereka mengisi tamu sendiri.

Desain baru = satu file CSS di `public/themes/<nama>.css` (lihat `elegan.css`, `botani.css`, `ceria.css`). Tema hanya mengubah warna, font, dan ornamen; struktur dan fiturnya sama. File tema otomatis muncul di pilihan tema dashboard. Untuk pratinjau tema apa pun pada undangan mana pun: tambahkan `?theme=<nama>` di URL.

## Struktur kode

```
server.js                 rute halaman & penanganan error
src/db.js                 skema SQLite (events, seat_tables, guests, gifts, wishes, activity)
src/services.js           logika bersama: statistik, kode tamu, parsing hasil scan
src/auth.js               login admin/klien/petugas, cookie bertanda tangan HMAC, pembatas percobaan
src/templates.js          isi awal per jenis acara
src/routes/admin.js       API dashboard (acara, tamu, impor/ekspor CSV, meja, hadiah, ucapan)
src/routes/public.js      halaman undangan, RSVP, ucapan, konfirmasi hadiah, QR, file kalender
src/routes/staff.js       API scanner & layar sambutan
public/invite/            halaman undangan (satu renderer untuk semua tema)
public/themes/            tema CSS
public/admin/             dashboard + halaman cetak
public/scan/              scanner petugas
public/layar/             layar sambutan
docs/RISET-FITUR.md       riset fitur dari Singapura, Malaysia, Korea, dll.
```

## Isi QR

- QR tamu berisi URL `https://domain/p/<kode>`. Dipindai kamera HP biasa → membuka kartu masuk tamu. Dipindai scanner petugas → langsung check-in/souvenir.
- Stiker amplop berisi teks `AMP-0001` dst.

## Sebelum dipakai untuk klien sungguhan

- Ganti `ADMIN_PASSWORD`, pasang HTTPS, set `BASE_URL`.
- Hosting: VPS kecil (1 GB RAM cukup) atau layanan Node seperti Railway/Render/Fly dengan **disk persisten** untuk file `data/undangan.db`. Netlify/Vercel tidak cocok untuk versi ini karena butuh server yang menyimpan file database. Jika ingin serverless, pindahkan `src/db.js` ke Postgres (mis. Supabase); semua query sudah terkumpul di `src/`.
- Backup `data/undangan.db` berkala (cukup salin file).
- Foto masih berupa URL. Unggah langsung dari dashboard ada di daftar pengembangan.
- Kebijakan privasi: data tamu (nama, nomor HP) adalah data pribadi; simpan seperlunya dan hapus setelah acara selesai sesuai kesepakatan dengan klien (UU PDP).

## Pengembangan berikutnya

Lihat `docs/RISET-FITUR.md`. Prioritas yang disarankan: unggah foto, QRIS dinamis lewat payment gateway, WhatsApp Business API untuk kirim massal & pengingat H-1, kiosk self check-in, wishlist kado.
