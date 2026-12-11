# Patch kit 2026-12-11b: peran, saringan baris, profil publik

Berkas berubah (unggah ke kit.donat.id, ganti seluruh berkas):
- `auth.js`: saringan baris per peran (`appAkses.aturan[peran].milik`, `.baris`, `.lingkup`), pembungkus `ui.baris`, penjaga tulis di `d.service.req`, profil publik tanpa saringan.
- `script.js`: penjaga rute `auth.izin` (patch 2026-12-11a yang belum terpasang) dan `kitVersi = '2026-12-11b'`.
- `menu.js`: menu disaring per peran dan disusun ulang tiap pindah halaman (patch 2026-12-11a yang belum terpasang).
- `style.css`: aturan `body.baca` di akhir berkas (patch 2026-12-11a yang belum terpasang).
- `donat/donat.js`: pilihan kolom ref di form memakai `ui.baris`, jadi ikut saringan peran.
- `README-akses.md`: bagian saringan baris (tambahkan ke README.md bagian config).

Tanpa `appAkses` perilaku kit tidak berubah (pembungkus hanya dipasang bila `appAkses` ada). Uji ulang `kasir/`, `perpustakaan/`, `landing/`.
