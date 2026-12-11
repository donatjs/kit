#### Peran dan profil publik (appAkses, profilPublik)

Opsional; tanpa `appAkses` dan `profilPublik` perilaku kit tidak berubah. Peran hanya berlaku bila `appInfo.login` bernilai `true`.
**Bukan keamanan:** data dan sesi ada di `localStorage`; siapa pun yang membuka konsol peramban bisa mengubah perannya.

```json
"appAkses": {"tb":"pengguna","email":"email","peran":"peran","bawaan":"mahasiswa",
  "aturan": {"admin":{"menu":"*"}, "dosen":{"menu":["beranda","m_modul-m_modul"]}, "mahasiswa":{"menu":["beranda","profil"],"baca":true}}},
"profilPublik": {"slug":"slug","status":"profil","terbuka":"Publik","tertutup":"Privat","bio":"bio","peserta":"peserta_id",
  "tampil":["nama","peran","bio"], "rincian":{"tb":"sertifikat","fk":"peserta_id","saring":{"status":"Terbit"},"kolom":["nomor","ujian_id","nilai","tgl"],"judul":"Sertifikat"}}
```

| Kunci | Arti |
| --- | --- |
| `appAkses.tb`, `email`, `peran` | tabel pengguna dan kolom email serta peran; peran akun = baris yang emailnya sama dengan email login |
| `appAkses.bawaan` | peran bila email login tidak ada di tabel; akun baru dari Daftar otomatis dibuat dengan peran ini dan profil `tertutup` |
| `aturan[peran].menu` | kunci menu (`url` di `menuData`) yang boleh dibuka; `"*"` = semua. Menu dan rute di luar daftar disembunyikan atau ditolak ("Akses ditolak") |
| `aturan[peran].baca` | `true` = tombol tambah, ubah, hapus, impor disembunyikan dan penulisan ditolak di `d.service.req` |
| `profilPublik.slug`, `status` | kolom slug dan kolom Publik/Privat di tabel pengguna; `terbuka` dan `tertutup` = nilai kolom status |
| `profilPublik.tampil` | kolom tabel pengguna yang ditampilkan di profil publik |
| `profilPublik.rincian` | tabel terkait (opsional): `fk` = kolom di tabel itu, `peserta` = kolom pengguna yang menyimpan id yang sama, `saring` = `{kolom: nilai}`, `kolom` = kolom tampil |

Rute profil publik: `?auth/publik/<slug>`; terbuka tanpa login. Profil berstatus tertutup menampilkan "Profil tidak dibagikan".
Pemilik mengatur slug, Publik/Privat, dan bio dari halaman Profil (kartu "Profil publik").
Tanpa backend, tautan publik hanya terbaca di peramban yang menyimpan datanya.

`appAkses.akunDemo` (opsional): `[{peran, email, nama, password}]`. Akun dibuat sekali saat halaman dimuat bila emailnya belum terdaftar, dan ditampilkan di halaman Masuk. Hanya untuk demo (kata sandi terbuka di config.js); hapus sebelum produksi.

`appAkses.aturan[peran].profil` (opsional): `{jabatan, unit, telepon, bio, kartu}` untuk halaman Profil. Teks boleh memuat `{kolom}` yang diisi dari baris pengguna lalu baris peserta tertaut (mis. `"Mahasiswa, NIM {nim}"`).
`kartu` = `[{judul, tb, fk?, saring?, kolom}]`: dengan `fk` hanya baris milik peserta akun, tanpa `fk` 5 baris terbaru. Tanpa `kartu`, Profil memakai kartu bawaan kit. Kartu Hak akses selalu mengikuti menu dan mode baca peran. Profil dan foto disimpan per akun.

#### Saringan baris per peran (`aturan[peran].milik`, `.baris`, `.lingkup`)

Menu hanya menyembunyikan halaman; `baris` membatasi **data** di dalam halaman. Contoh (OCW-PBO):

```json
"dosen": {"milik": "id", "baris": {"kursus": "dosen_id", "ujian": "kursus_id>dosen_id", "hasil": "ujian_id>kursus_id>dosen_id"}},
"mahasiswa": {"milik": "peserta_id", "baris": {"kursus": "pendaftaran.kursus_id>peserta_id", "hasil": "peserta_id", "soal": "-"}}
```

| Kunci | Arti |
| --- | --- |
| `milik` | kolom pada baris pengguna akun yang menjadi identitas peran (`id` = id pengguna; `peserta_id` = peserta tertaut) |
| `baris[tabel]` | jalur dipisah `>` dari baris tabel itu ke kolom yang harus sama dengan identitas. `kolom` = ikuti kunci asing ke induk; `tabel.kolom` = balik arah (baris tabel lain yang menunjuk baris ini); `-` = tidak ada baris; tabel tanpa jalur = semua baris |
| `lingkup` | teks tambahan di kartu Hak akses (halaman Profil) |

Berlaku di semua pembacaan lewat `ui.baris`/`ui.rec` (daftar, tab, laporan, dashboard, beranda, cetak, pilihan ref di form) dan di penulisan lewat `d.service.req`
(baris lama dan baris baru harus lolos; mis. dosen tidak bisa membuat ujian di kursus orang lain atau memindahkan kursus ke dosen lain). Rute detail ke id di luar lingkup kembali ke daftar.
Profil publik (`?auth/publik/<slug>`) tidak disaring. Tetap pembatas antarmuka, **bukan keamanan**.
