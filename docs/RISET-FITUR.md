# Riset fitur: apa yang ada di luar negeri dan belum umum di Indonesia

Catatan riset singkat (Desember 2026) untuk menentukan fitur pembeda. Sumber utamanya halaman vendor dan
artikel; perlakukan sebagai inspirasi, bukan fakta pasar yang sudah diverifikasi.

## Yang dilihat

| Negara | Contoh layanan / praktik | Fitur yang menarik |
|---|---|---|
| Singapura | thebigdays, Blissful Brides, SingaporeBrides | RSVP terhubung langsung ke **denah kursi**; tiap tamu dapat QR unik setelah RSVP; **self check-in** (tamu scan sendiri lalu langsung melihat nomor meja & kursi); pilihan menu & plus-one di form RSVP; **e-angbao via PayNow** |
| Malaysia | e-kad kahwin, wowsly | **Salam kaut** (amplop digital untuk tamu yang tidak bisa hadir), RSVP untuk majlis tertutup, transfer via **DuitNow QR**; tren baru: link **daftar kado/wishlist** di kad kahwin |
| Korea | 모바일 청첩장 (ChungDoi, dll.) | Rekening **dipisah per pihak** (pria / wanita / orang tua masing-masing) dengan tombol salin; QR rekening otomatis; host bisa memilih rekening pihak mana yang tampil; buku tamu dengan moderasi |
| AS / global | Zola, Joy, Paperless Post | Website acara lengkap (jadwal, hotel, FAQ), pilihan menu, plus-one, berbagi foto tamu via QR |

## Yang sudah dimasukkan ke prototipe ini

1. **Rekening per pihak** (Korea) — tiap rekening ditandai milik pihak pria/wanita/bersama. Tamu dari pihak pria melihat rekening pihak pria lebih dulu. Rekap hadiah di dashboard juga dipisah per pihak, karena di banyak keluarga Indonesia amplop memang dihitung per keluarga.
2. **Konfirmasi transfer oleh tamu** — tamu mengisi "sudah kirim Rp…"; masuk sebagai *klaim* dan admin memverifikasi dengan mutasi rekening. Rekap transfer jadi rapi tanpa perlu screenshot di WhatsApp.
3. **Stiker amplop bernomor ber-QR** — stiker AMP-0001 dst. dicetak sebelum acara. Saat tamu check-in, petugas menempel stiker di amplop lalu memindainya, sehingga amplop otomatis tertaut ke nama tamu. Tim hitung tinggal scan stiker dan mengetik nominal. Tidak perlu printer di lokasi.
4. **Layar sambutan** (praktik hotel/venue di SG) — TV di pintu masuk menampilkan "Selamat datang, Bpk. X — silakan menuju Meja VIP 2" sesaat setelah check-in.
5. **Meja & kapasitas terhubung ke RSVP** (SG) — kursi yang dibutuhkan dihitung dari RSVP, peringatan bila meja kelebihan.
6. **Catatan makanan/alergi** di form RSVP (SG/AS).
7. **Simpan ke kalender** (Google Calendar & file .ics) dan tombol peta.
8. **Live streaming link** untuk tamu yang tidak bisa hadir (populer sejak pandemi di SG/MY).
9. **Link umum dengan daftar mandiri** — untuk acara terbuka; tamu mengisi nama dan mendapat QR sendiri.
10. **Login klien** — pemilik acara bisa mengelola daftar tamu sendiri, jadi pekerjaan admin berkurang.

## Kandidat fitur berikutnya (belum dibuat)

- **QRIS dinamis per nominal** lewat payment gateway (Midtrans/Xendit) supaya transfer tercatat otomatis tanpa verifikasi manual. Perlu badan usaha & biaya MDR.
- **Self check-in kiosk**: tablet di pintu masuk, tamu scan sendiri, layar menampilkan meja. Kodenya hampir sama dengan scanner sekarang.
- **Kirim WhatsApp massal** lewat WhatsApp Business API (resmi, berbayar per percakapan) — sekarang masih tombol wa.me per tamu.
- **Pengingat H-1** otomatis via WhatsApp untuk tamu yang RSVP hadir.
- **Wishlist kado** (Malaysia/AS): daftar barang dan tamu menandai "saya belikan" agar tidak dobel.
- **Galeri foto tamu**: QR di meja → tamu unggah foto ke album acara.
- **Multi-bahasa** (Indonesia/Inggris/Mandarin) untuk keluarga peranakan atau tamu luar negeri.
- **Unggah foto langsung** dari dashboard (sekarang masih URL).

## Sumber

- [thebigdays Wedding Planning (App Store)](https://apps.apple.com/app/id1565639963)
- [Blissful Brides — 4 Useful E-invitation Functions](https://www.blissfulbrides.sg/articles/4-useful-e-invitation-functions-that-didn-t-occur-to-you)
- [Blissful Brides — User Guide to Online Wedding Invitations](https://www.blissfulbrides.sg/articles/a-user-guide-to-blissful-brides-online-wedding-invitations)
- [SingaporeBrides — Wedding website: what to include](https://singaporebrides.com/articles/2024/08/wedding-website-what-to-include/)
- [Contoh undangan premium SG (PayNow QR + RSVP WhatsApp)](https://kt-huex.github.io/wedding-invite-samples/Premium/)
- [Medium — Digital Wedding Invitation Must Have Features for Host (salam kaut)](https://medium.com/@arifhakimi/aesthetic-digital-wedding-invitation-tuan-majlis-0fdcdc7c8805)
- [ecentral.my — Kad kahwin digital](https://ecentral.my/kad-kahwin-digital/)
- [UKM — laporan teknis platform jemputan perkahwinan web](https://ftsm.ukm.my/v6/public/assets/file/technicalreport/A205388_TReport.pdf)
- [SAYS — Kad kahwin dengan link cadangan hadiah](https://says.com/my/seismik/kad-kahwin-dah-moden-pengantin-siap-letak-link-cadangkan-untuk-beli-hadiah-advance)
- [Paydibs — eDuit Raya & DuitNow QR](https://paydibs.com/e-duit-raya/)
- [ChungDoi — Wedding gift QR code](https://chungdoi.com/en/features/wedding-gift-qr-code)
- [ChungDoi — Create wedding invitation](https://chungdoi.com/en/create-wedding-invitation)
- [Asiae — Undangan yang hanya berisi nomor rekening](https://www.asiae.co.kr/en/article/2024040409581459660)
- [Joy — Wedding invitations](https://withjoy.com/wedding-invitations/?l=en-SG)
