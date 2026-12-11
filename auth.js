/* Login, register, lupa password + captcha hitung sederhana, peran (appAkses), dan profil publik (profilPublik).
   CATATAN: tanpa backend, akun disimpan di localStorage peramban (cocok untuk demo/prototipe).
   Untuk produksi, verifikasi akun, captcha, dan peran harus dilakukan di server.
   Peran (opsional, config.js appAkses): peran akun = kolom peran pada baris tabel pengguna yang emailnya sama dengan email login.
   Hanya pembatas antarmuka: menyaring menu (menu.js), menolak rute (script.js), dan menolak penulisan untuk peran baca. Bukan keamanan.
   Profil publik (opsional, config.js profilPublik): rute auth/publik/<slug>, terbuka tanpa login (modul auth selalu lolos penjaga login). */
var auth = {
    required: !!(window.appInfo && appInfo.login), // dari config.js (appInfo.login: true) = semua halaman selain auth hanya bisa dibuka setelah login
    MAX_TRY: 5,               // gagal login berturut-turut sebelum dikunci sementara
    LOCK_MS: 30000,
    RESET_MS: 10 * 60 * 1000, // masa berlaku kode reset
    cap: null,
    flash: '',
    _bebas: false,            // true sesaat = penulisan internal (pengguna) boleh walau peran baca
    _dalam: false,            // true sesaat = sedang menghitung saringan baris (ui.baris memberi data mentah, cegah rekursi)
    _semua: false,            // true sesaat = saringan baris dimatikan (profil publik)
    _cache: null,             // baris tersaring per tabel, berlaku satu putaran event loop
    rute: { beranda: 'beranda/beranda/1', setelah: 'beranda/dashboard/1' }, // rute kit: beranda dan dashboard

    /* ---------- penyimpanan ---------- */
    db: {
        kunci: function(k) { return ((window.appInfo && appInfo.prefix) ? appInfo.prefix + '.' : '') + k; },
        get: function(k, def) { try { var v = window.localStorage.getItem(auth.db.kunci(k)); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
        set: function(k, v) { try { window.localStorage.setItem(auth.db.kunci(k), JSON.stringify(v)); return true; } catch (e) { return false; } },
        del: function(k) { try { window.localStorage.removeItem(auth.db.kunci(k)); } catch (e) {} }
    },
    users: function() { return auth.db.get('auth_users', []); },
    session: function() { return auth.db.get('auth_session', null); },

    /* ---------- peran ---------- */
    // baris pengguna untuk akun yang sedang login (null bila tidak ada)
    akun: function() {
        var s = auth.session(), A = window.appAkses;
        if (!s || !A) { return null; }
        return ui.baris(A.tb).filter(function(r) { return String(r[A.email]).toLowerCase() === s.email; })[0] || null;
    },
    // pembatasan aktif hanya bila appAkses ada, login diwajibkan, dan ada sesi
    terbatas: function() { return !!(window.appAkses && auth.required && auth.session()); },
    peran: function() {
        if (!auth.terbatas()) { return ''; }
        var r = auth.akun(); return (r && r[appAkses.peran]) || appAkses.bawaan;
    },
    label: function(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); },
    aturan: function() { return (window.appAkses && appAkses.aturan[auth.peran()]) || { menu: [] }; },
    baca: function() { return auth.terbatas() && !!auth.aturan().baca; },
    // kunci menu (url di menuData) boleh dibuka peran sekarang
    izinMenu: function(url) { var m = auth.aturan().menu; return m === '*' || m.indexOf(url) >= 0; },
    // saring daftar menu (menuData.nav): item bergrup tampil bila ada anak yang boleh; dipanggil menu.nav
    menu: function(nav) {
        if (!auth.terbatas()) { return nav; }
        var ok = nav.filter(function(n) { return n.url && auth.izinMenu(n.url); });
        return nav.filter(function(n) { return ok.indexOf(n) >= 0 || (!n.url && nav.some(function(k) { return k.parent_id == n.id && ok.indexOf(k) >= 0; })); });
    },
    // rute app/func boleh dibuka? rute yang tidak terikat menu (auth, cetak, katalog) selalu lolos; dipanggil script.js url()
    izin: function(app, func) {
        if (!auth.terbatas() || auth.aturan().menu === '*') { return true; }
        var R = menuData.rute, kunci = Object.keys(R).filter(function(k) { var r = R[k].split('/'); return r[0] === app && (r[1] === func || func === 'detail'); });
        return !kunci.length || kunci.some(function(k) { return auth.izinMenu(k); });
    },
    ditolak: function() {
        return ui.panel(ui.head('Akses ditolak', 'Peran ' + ui.esc(auth.label(auth.peran()))),
            '<p>Peran Anda tidak memiliki akses ke halaman ini.</p><div class="aksi-bar">' + ui.btn('Ke Beranda', 'house', "navigate('" + auth.rute.beranda + "')", true, 'Info') + '</div>');
    },
    // kelas body "baca": CSS (style.css) menyembunyikan tombol tambah, ubah, hapus, dan impor
    terapkan: function() { document.body.classList.toggle('baca', auth.baca()); },
    // bahan profil halaman Profil (beranda.model.profil): nama, email, peran dari baris pengguna; jabatan, unit, telepon, bio dari appAkses.aturan[peran].profil
    // ({kolom} di teks diisi dari baris pengguna, lalu baris peserta yang tertaut lewat profilPublik.peserta, mis. "Mahasiswa, NIM {nim}"); bio pengguna menimpa bio peran
    profilSaya: function() {
        var r = auth.akun(); if (!r) { return {}; }
        var A = appAkses, P = window.profilPublik || {}, pr = auth.aturan().profil || {}, kb = P.bio || 'bio';
        var arr = P.peserta ? ui.tipe(A.tb, P.peserta).arr : '', taut = arr && r[P.peserta] !== '' ? ui.rec(arr, r[P.peserta]) : null;
        var src = Object.assign({}, taut || {}, r);
        var isi = function(t) { return String(t).replace(/\{(\w+)\}/g, function(m, k) { return src[k] != null ? src[k] : ''; }); };
        var o = { nama: r.nama, email: r[A.email], peran: auth.label(r[A.peran]) };
        ['jabatan', 'unit', 'telepon', 'bio'].forEach(function(k) { if (pr[k] !== undefined) { o[k] = isi(pr[k]); } });
        if (r[kb]) { o.bio = r[kb]; }
        return o;
    },
    // halaman Profil khusus peran: { kartu: html kartu data (aturan[peran].profil.kartu), akses: html kartu Hak akses }; null bila peran tidak aktif
    // kartu = [{judul, tb, fk?, saring?, kolom}]: dengan fk hanya baris milik peserta akun (fk = kolom di tb), tanpa fk = 5 baris terbaru
    profilKhusus: function() {
        if (!auth.terbatas()) { return null; }
        var a = auth.aturan(), pr = a.profil || {}, e = ui.esc, r = auth.akun(), P = window.profilPublik || {};
        var tautan = r && P.peserta && r[P.peserta] !== '' ? r[P.peserta] : '';
        var kartu = (pr.kartu || []).map(function(k) {
            var rows = ui.baris(k.tb).filter(function(x) {
                if (k.fk && (tautan === '' || x[k.fk] != tautan)) { return false; }
                return Object.keys(k.saring || {}).every(function(f) { return x[f] == k.saring[f]; });
            });
            if (!k.fk) { rows = rows.slice().reverse().slice(0, 5); }
            return '<div class="shadow"><h3>' + e(k.judul) + ' (' + rows.length + ')</h3><div class="gTable">' + ui.table(ui.kolom(k.tb, k.kolom, hitung.kol), rows) + '</div></div>';
        }).join('');
        var grup = menu.anak(0).filter(function(n) { return menu.anak(n.id).length; });
        var akses = '<div class="shadow"><h3>Hak akses</h3><p style="margin-bottom:8px">Peran <b>' + e(auth.label(auth.peran())) + '</b> ' +
            (a.baca ? 'dapat membuka dan membaca halaman berikut; data tidak dapat diubah.' : 'dapat membuka dan mengubah halaman berikut.') + (a.lingkup ? ' ' + e(a.lingkup) : '') + '</p><ul class="legend">' +
            grup.map(function(n) {
                var k = menu.anak(n.id);
                return '<li onclick="navigate(\'' + e(menu.path(k[0])) + '\')" style="cursor:pointer"><i style="background:' + ui.warna('Aktif') + '"></i><span>' + e(n.nama) + ' <small>(' + e(k.map(function(x) { return x.nama; }).join(', ')) + ')</small></span></li>';
            }).join('') + '</ul></div>';
        return { kartu: kartu, akses: akses };
    },
    // kunci localStorage per akun (profil dan foto tidak tercampur antar pengguna di satu peramban)
    kunciAkun: function(nama) {
        var s = auth.session();
        return ((window.appInfo && appInfo.prefix) ? appInfo.prefix + '.' : '') + nama + (s && window.appAkses ? '.' + s.email : '');
    },
    // jalankan fn dengan penulisan diizinkan (untuk tabel pengguna saat peran baca)
    tulis: function(fn) { auth._bebas = true; try { fn(); } finally { auth._bebas = false; } },

    /* ---------- saringan baris per peran (appAkses.aturan[peran].milik dan .baris) ----------
       milik = kolom pada baris pengguna akun yang menjadi identitas peran (mis. "id" untuk dosen, "peserta_id" untuk mahasiswa).
       baris = {tabel: jalur}; jalur = segmen dipisah ">" dari baris tabel itu sampai kolom yang dibandingkan dengan identitas:
         "kolom"        ikuti kunci asing (ref) ke baris induk
         "tabel.kolom"  balik arah: baris tabel lain yang kolomnya menunjuk baris ini (mis. pendaftaran.kursus_id)
         segmen terakhir = kolom yang harus sama dengan identitas; "-" = tidak ada baris; tabel tanpa jalur = semua baris.
       Contoh: modul untuk dosen "bagian_id>kursus_id>dosen_id"; kursus untuk mahasiswa "pendaftaran.kursus_id>peserta_id".
       Berlaku untuk semua pembacaan lewat ui.baris/ui.rec (daftar, tab, laporan, dashboard, cetak, pilihan form) dan penulisan lewat d.service.req.
       Tetap pembatas antarmuka, BUKAN keamanan. */
    mentah: function(tb) { return dataset[tb] ? ui.data(tb).data : []; },
    identitas: function() {
        var k = auth.aturan().milik, r = auth.akun();
        return k && r ? r[k] : '';
    },
    // apakah baris r (tabel tb) lolos jalur segs untuk identitas id
    jalur: function(tb, r, segs, id) {
        if (id === '' || id == null) { return false; }
        var cur = [{ tb: tb, r: r }];
        for (var i = 0; i < segs.length - 1; i++) {
            var s = segs[i], nx = [];
            cur.forEach(function(c) {
                if (s.indexOf('.') > 0) {
                    var p = s.split('.');
                    if (c.r.id === undefined || c.r.id === '') { return; }
                    auth.mentah(p[0]).forEach(function(x) { if (x[p[1]] == c.r.id) { nx.push({ tb: p[0], r: x }); } });
                } else {
                    var t = ui.tipe(c.tb, s), v = c.r[s];
                    if (!t.arr || v === '' || v == null) { return; }
                    var x = auth.mentah(t.arr).find(function(y) { return y.id == v; });
                    if (x) { nx.push({ tb: t.arr, r: x }); }
                }
            });
            cur = nx; if (!cur.length) { return false; }
        }
        var akhir = segs[segs.length - 1];
        return cur.some(function(c) { var v = c.r[akhir]; return v !== '' && v != null && v == id; });
    },
    // fungsi penyaring baris tabel tb untuk peran sekarang; null = semua baris
    saring: function(tb) {
        var lama = auth._dalam; auth._dalam = true;
        try {
            if (auth._semua || !auth.terbatas()) { return null; }
            var a = auth.aturan(), j = a.baris && a.baris[tb];
            if (j === undefined || j === null || j === '') { return null; }
            if (j === '-') { return function() { return false; }; }
            var segs = String(j).split('>').map(function(s) { return s.trim(); }), id = auth.identitas();
            return function(r) { return auth.jalur(tb, r, segs, id); };
        } finally { auth._dalam = lama; }
    },
    // baris tabel tb yang boleh dilihat peran sekarang (dipakai pembungkus ui.baris)
    barisPeran: function(tb, rows) {
        if (auth._dalam || auth._semua) { return rows; }
        var f = auth.saring(tb); if (!f) { return rows; }
        if (!auth._cache) { auth._cache = {}; setTimeout(function() { auth._cache = null; }, 0); }
        var c = auth._cache[tb];
        if (c && c.src === rows && c.n === rows.length) { return c.rows; }
        auth._dalam = true;
        try { var hasil = rows.filter(f); } finally { auth._dalam = false; }
        auth._cache[tb] = { src: rows, n: rows.length, rows: hasil };
        return hasil;
    },
    // jalankan fn tanpa saringan baris (profil publik menampilkan data apa adanya)
    semua: function(fn) { var lama = auth._semua; auth._semua = true; try { return fn(); } finally { auth._semua = lama; } },
    // penulisan param (d.service.req) boleh untuk peran sekarang? baris lama (update/delete) dan baris baru (create/update) harus lolos saringan
    bolehTulis: function(param) {
        if (!/^(create|update|delete)$/.test(param.mod)) { return true; }
        var f = auth.saring(param.t); if (!f) { return true; }
        var ok = true;
        auth._dalam = true;
        try {
            if (param.mod !== 'create') {
                String(param.id).split(',').forEach(function(id) {
                    var lama = auth.mentah(param.t).find(function(x) { return String(x.id) === String(id); });
                    if (lama && !f(lama)) { ok = false; }
                });
            }
            if (ok && param.mod !== 'delete' && param.data) { ok = f(Object.assign({}, param.data, param.mod === 'update' ? { id: param.id } : {})); }
        } finally { auth._dalam = false; }
        return ok;
    },

    /* ---------- profil publik ---------- */
    slugify: function(t) {
        return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    },
    // slug yang belum dipakai baris lain; bentrok diberi -2, -3, ...
    slugUnik: function(dasar, abaikan) {
        var P = profilPublik, ada = ui.baris(appAkses.tb), s = dasar || 'pengguna', c = s, n = 2;
        while (ada.some(function(r) { return String(r[P.slug]).toLowerCase() === c && r.id != abaikan; })) { c = s + '-' + n++; }
        return c;
    },
    tautan: function(slug) { return window.location.origin + window.location.pathname + '?auth/publik/' + slug; },
    // baris pengguna baru saat Daftar (peran bawaan, profil privat); dilewati bila emailnya sudah ada di tabel
    buatPengguna: function(nama, email, sesudah) {
        var A = window.appAkses, P = window.profilPublik || {};
        if (!A || ui.baris(A.tb).some(function(r) { return String(r[A.email]).toLowerCase() === email; })) { sesudah(); return; }
        var o = ui.kosong(A.tb);
        ui.data(A.tb).tipe.forEach(function(t) { if (t.nama === 'option') { o[t.id] = String(t.arr).split(',')[0]; } });
        delete o.id; o.nama = nama; o[A.email] = email; o[A.peran] = A.bawaan;
        if (P.slug) { o[P.slug] = auth.slugUnik(auth.slugify(nama)); }
        if (P.status) { o[P.status] = P.tertutup; }
        auth.tulis(function() { d.service.req({ t: A.tb, mod: 'create', data: o, id: 0 }, sesudah); });
    },
    // kartu "Profil publik" di halaman Profil (dipanggil beranda.view.profil); kosong bila fitur tidak dipakai
    kartuPublik: function() {
        var r = auth.akun(), P = window.profilPublik; if (!r || !P) { return ''; }
        var buka = r[P.status] === P.terbuka, e = ui.esc, u = auth.tautan(r[P.slug]);
        return '<div class="shadow"><h3>Profil publik</h3><p>Status: ' + ui.badge(r[P.status] || P.tertutup, ui.warna(buka ? 'Aktif' : 'Nonaktif')) + ' &nbsp; Peran: <b>' + e(auth.label(r[appAkses.peran])) + '</b></p>' +
            (buka ? '<p style="margin-top:8px;overflow-wrap:anywhere"><a href="' + e(u) + '">' + e(u) + '</a></p>' : '<p style="margin-top:8px">Profil ini privat. Hanya Anda yang dapat melihatnya.</p>') +
            '<div class="aksi-bar" style="margin-top:12px">' + ui.btn('Atur profil publik', 'pen', 'auth.atur()', true, 'Info') + ui.btn('Salin tautan', 'file', 'auth.salin()', buka, 'Info') + ui.btn('Keluar', 'prev', 'auth.logout()', true, 'Back') + '</div></div>';
    },
    salin: function() {
        var r = auth.akun(); if (!r) { return; }
        var u = auth.tautan(r[profilPublik.slug]);
        (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function() { d.info('Tautan disalin'); }, function() { d.info(u); });
    },
    atur: function() {
        var r = auth.akun(), P = window.profilPublik; if (!r || !P) { return; }
        var e = ui.esc, k = P.bio || 'bio';
        d.sidePanel('Atur profil publik', '<form onsubmit="return auth.simpanPublik(event)">' +
            '<div class="au-field"><label for="pb_slug">Slug (alamat profil)</label><input class="input" id="pb_slug" name="slug" type="text" value="' + e(r[P.slug]) + '" maxlength="40" required><small class="au-hint">Huruf kecil, angka, dan tanda hubung; 3 sampai 40 karakter.</small></div>' +
            '<div class="au-field"><label for="pb_status">Tampilan profil</label><select class="input" id="pb_status" name="status">' + [P.terbuka, P.tertutup].map(function(o) { return '<option' + (o === r[P.status] ? ' selected' : '') + '>' + e(o) + '</option>'; }).join('') + '</select></div>' +
            '<div class="au-field"><label for="pb_bio">Tentang</label><textarea class="input" id="pb_bio" name="bio" rows="4">' + e(r[k]) + '</textarea></div>' +
            '<div class="aksi-bar"><button type="submit" class="' + css.button + '" data-action="Update">Simpan</button>' + ui.btn('Batal', 'x', 'd.closePanel()', true, 'Cancel') + '</div></form>');
        ui.gambar();
    },
    simpanPublik: function(ev) {
        ev.preventDefault();
        var r = auth.akun(), P = profilPublik, f = {}, A = appAkses; if (!r) { return false; }
        new FormData(ev.target).forEach(function(v, k) { f[k] = String(v).trim(); });
        var slug = f.slug.toLowerCase();
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length < 3 || slug.length > 40) { d.info('Slug: 3-40 karakter, huruf kecil, angka, dan tanda hubung'); return false; }
        if (ui.baris(A.tb).some(function(x) { return x.id != r.id && String(x[P.slug]).toLowerCase() === slug; })) { d.info('Slug sudah dipakai pengguna lain'); return false; }
        if ([P.terbuka, P.tertutup].indexOf(f.status) < 0) { d.info('Tampilan profil tidak sah'); return false; }
        var u = {}; u[P.slug] = slug; u[P.status] = f.status; u[P.bio || 'bio'] = f.bio;
        auth.tulis(function() {
            ui.ubah(A.tb, r, u, function() {
                d.closePanel(); d.info('Profil publik tersimpan');
                if (window.beranda && beranda.view) { beranda.view.profil(); }
            });
        });
        return false;
    },

    /* ---------- akun demo (appAkses.akunDemo: [{email, nama, password}]) ----------
       Dibuat sekali saat halaman dimuat bila emailnya belum terdaftar; ditampilkan di halaman Masuk. HANYA untuk demo: kata sandi tertulis terbuka di config.js. Hapus akunDemo sebelum produksi. */
    seed: async function() {
        var A = window.appAkses; if (!A || !A.akunDemo) { return; }
        var users = auth.users(), ubah = false;
        for (var i = 0; i < A.akunDemo.length; i++) {
            var a = A.akunDemo[i], em = String(a.email).toLowerCase();
            if (users.some(function(x) { return x.email === em; })) { continue; }
            var salt = auth.rand(16);
            users.push({ name: a.nama, email: em, salt: salt, hash: await auth.hash(a.password, salt), at: Date.now() }); ubah = true;
        }
        if (ubah) { auth.db.set('auth_users', users); }
    },
    siap: null,

    /* ---------- kripto sederhana ---------- */
    rand: function(n) {
        var a = new Uint8Array(n);
        if (window.crypto && crypto.getRandomValues) { crypto.getRandomValues(a); } else { for (var i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256); }
        return Array.prototype.map.call(a, function(b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    },
    hash: async function(pw, salt) {
        var s = salt + ':' + pw;
        if (window.crypto && crypto.subtle) {
            var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
            return Array.prototype.map.call(new Uint8Array(buf), function(b) { return ('0' + b.toString(16)).slice(-2); }).join('');
        }
        var h = 5381; for (var i = 0; i < s.length; i++) { h = ((h << 5) + h) ^ s.charCodeAt(i); }
        return 'f' + (h >>> 0).toString(16);
    },

    /* ---------- captcha: soal hitung ---------- */
    newCap: function() {
        var r = function(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; };
        var op = ['+', '-', '×'][r(0, 2)], x = r(1, 9), y = r(1, 9);
        if (op === '-' && y > x) { var t = x; x = y; y = t; }
        auth.cap = { q: x + ' ' + op + ' ' + y + ' = ?', a: op === '+' ? x + y : op === '-' ? x - y : x * y };
        return auth.cap.q;
    },
    refreshCap: function() {
        var q = d.gebi('au-cap-q'), i = d.gebi('au-cap');
        if (q) q.textContent = auth.newCap();
        if (i) { i.value = ''; }
    },
    checkCap: function() {
        var v = (d.gebi('au-cap').value || '').trim();
        var ok = /^-?\d+$/.test(v) && auth.cap && Number(v) === auth.cap.a;
        if (!ok) { auth.refreshCap(); auth.msg('Jawaban verifikasi salah. Coba soal yang baru.'); d.gebi('au-cap').focus(); }
        return ok;
    },

    /* ---------- tampilan ---------- */
    msg: function(text, type) {
        var el = d.gebi('au-msg'); if (!el) return;
        el.className = 'au-msg' + (text ? ' show ' + (type || 'err') : '');
        el.textContent = text || '';
    },
    field: function(id, label, type, ac, extra) {
        return '<div class="au-field"><label for="' + id + '">' + label + '</label>' +
            '<input class="input" id="' + id + '" name="' + id + '" type="' + type + '" autocomplete="' + ac + '" ' + (extra || '') + ' required></div>';
    },
    capField: function() {
        return '<div class="au-field"><label for="au-cap">Verifikasi: berapa <b id="au-cap-q">' + auth.newCap() + '</b></label>' +
            '<div class="au-cap"><input class="input" id="au-cap" inputmode="numeric" autocomplete="off" placeholder="Jawaban" required>' +
            '<button type="button" class="au-refresh" aria-label="Ganti soal" title="Ganti soal" onclick="auth.refreshCap()">&#8635;</button></div></div>';
    },
    showPw: function() {
        return '<label class="au-check"><input type="checkbox" onchange="auth.togglePw(this.checked)"> Tampilkan password</label>';
    },
    togglePw: function(on) {
        document.querySelectorAll('.au-form input[data-pw]').forEach(function(i) { i.type = on ? 'text' : 'password'; });
    },
    // lebar (opsional) = max-width kartu, mis. '720px' untuk profil publik
    shell: function(title, sub, body, lebar) {
        d.gebi('content').innerHTML =
            '<div class="au-wrap"><div class="au-card"' + (lebar ? ' style="max-width:' + lebar + '"' : '') + '>' +
            '<a class="au-back" href="javascript:void(0)" onclick="navigate(\'' + auth.rute.beranda + '\')">&#8249; Beranda</a>' +
            '<div class="au-logo"><img data-src="?donat/48x48" width="48" height="48" alt=""></div>' +
            '<h1>' + title + '</h1><p class="au-sub">' + sub + '</p>' +
            '<div id="au-msg" class="au-msg" role="alert" aria-live="polite"></div>' + body + '</div></div>';
        ui.gambar();
        if (auth.flash) { auth.msg(auth.flash, 'ok'); auth.flash = ''; }
    },

    renderBox: function() {
        auth.terapkan();
        var box = d.gebi('auth-box'); if (!box) return;
        var s = auth.session(), p = auth.peran();
        box.innerHTML = s
            ? '<div class="au-user"><span class="au-ava">' + ui.esc((s.name || '?').charAt(0).toUpperCase()) + '</span><span class="au-name">' + ui.esc(s.name) + (p ? ' <small>(' + ui.esc(p) + ')</small>' : '') + '</span></div><button onclick="auth.logout()">Keluar</button>'
            : '<button onclick="navigate(\'auth/login/1\')">Masuk / Daftar</button>';
    },
    logout: function() {
        auth.db.del('auth_session');
        d.info('Anda sudah keluar');
        navigate(auth.rute.beranda);
    },

    /* ---------- aksi ---------- */
    // aturan password (daftar & reset); pesan ditampilkan bila tidak valid
    cekPw: function(pw, pw2) {
        if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) { auth.msg('Password minimal 8 karakter, berisi huruf dan angka.'); return false; }
        if (pw !== pw2) { auth.msg('Konfirmasi password tidak sama.'); return false; }
        return true;
    },
    lockLeft: function() {
        var f = auth.db.get('auth_fail', { n: 0, until: 0 });
        return Math.max(0, Math.ceil((f.until - Date.now()) / 1000));
    },
    login: async function(ev) {
        ev.preventDefault();
        await auth.siap;
        var left = auth.lockLeft();
        if (left > 0) { auth.msg('Terlalu banyak percobaan. Coba lagi dalam ' + left + ' detik.'); return false; }
        if (!auth.checkCap()) return false;
        var email = d.gebi('au-email').value.trim().toLowerCase(), pw = d.gebi('au-pw').value;
        var u = auth.users().filter(function(x) { return x.email === email; })[0];
        var ok = u && (await auth.hash(pw, u.salt)) === u.hash;
        if (!ok) {
            var f = auth.db.get('auth_fail', { n: 0, until: 0 });
            f.n++;
            if (f.n >= auth.MAX_TRY) { f = { n: 0, until: Date.now() + auth.LOCK_MS }; auth.msg('Terlalu banyak percobaan. Akun dikunci ' + (auth.LOCK_MS / 1000) + ' detik.'); }
            else { auth.msg('Email atau password salah. Sisa percobaan: ' + (auth.MAX_TRY - f.n) + '.'); }
            auth.db.set('auth_fail', f); auth.refreshCap();
            return false;
        }
        auth.db.del('auth_fail');
        auth.db.set('auth_session', { email: u.email, name: u.name, at: Date.now() });
        // peran tanpa akses dashboard diarahkan ke beranda
        navigate(auth.izin('beranda', 'dashboard') ? auth.rute.setelah : auth.rute.beranda);
        return false;
    },
    register: async function(ev) {
        ev.preventDefault();
        await auth.siap;
        var name = d.gebi('au-name').value.trim(), email = d.gebi('au-email').value.trim().toLowerCase();
        var pw = d.gebi('au-pw').value, pw2 = d.gebi('au-pw2').value;
        if (name.length < 2) { auth.msg('Nama minimal 2 karakter.'); return false; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { auth.msg('Format email tidak valid.'); return false; }
        if (!auth.cekPw(pw, pw2)) return false;
        if (!auth.checkCap()) return false;
        var users = auth.users();
        if (users.some(function(x) { return x.email === email; })) { auth.msg('Email sudah terdaftar. Silakan masuk.'); auth.refreshCap(); return false; }
        var salt = auth.rand(16);
        users.push({ name: name, email: email, salt: salt, hash: await auth.hash(pw, salt), at: Date.now() });
        if (!auth.db.set('auth_users', users)) { auth.msg('Penyimpanan penuh, akun gagal dibuat.'); return false; }
        auth.flash = 'Akun berhasil dibuat. Silakan masuk.';
        // dengan peran: buat baris pengguna (peran bawaan, profil privat) bila emailnya belum ada di tabel
        auth.buatPengguna(name, email, function() { navigate('auth/login/1'); });
        return false;
    },
    forgot: function(ev) {
        ev.preventDefault();
        if (!auth.checkCap()) return false;
        var email = d.gebi('au-email').value.trim().toLowerCase();
        var u = auth.users().filter(function(x) { return x.email === email; })[0];
        if (u) {
            var code = String(100000 + (parseInt(auth.rand(4), 16) % 900000));
            auth.db.set('auth_reset', { email: email, code: code, exp: Date.now() + auth.RESET_MS });
            auth.controller.reset(email, code);
        } else {
            auth.msg('Jika email terdaftar, kode reset akan dikirim.', 'ok');
            auth.refreshCap();
        }
        return false;
    },
    doReset: async function(ev) {
        ev.preventDefault();
        var r = auth.db.get('auth_reset', null);
        var code = d.gebi('au-code').value.trim(), pw = d.gebi('au-pw').value, pw2 = d.gebi('au-pw2').value;
        if (!r || Date.now() > r.exp) { auth.msg('Kode reset kedaluwarsa. Minta kode baru.'); return false; }
        if (!auth.cekPw(pw, pw2)) return false;
        if (!auth.checkCap()) return false;
        if (code !== r.code) { auth.msg('Kode reset salah.'); auth.refreshCap(); return false; }
        var users = auth.users();
        var u = users.filter(function(x) { return x.email === r.email; })[0];
        if (u) { u.salt = auth.rand(16); u.hash = await auth.hash(pw, u.salt); }
        auth.db.set('auth_users', users); auth.db.del('auth_reset'); auth.db.del('auth_fail');
        auth.flash = 'Password berhasil diubah. Silakan masuk.';
        navigate('auth/login/1');
        return false;
    },

    controller: {
        logout: function() { auth.logout(); },
        // profil publik: ?auth/publik/<slug>; tanpa login. Hanya kolom profilPublik.tampil dan tabel rincian yang tampil, dan hanya bila status = terbuka
        publik: function(slug) { return auth.semua(function() { auth.controller._publik(slug); }); },
        _publik: function(slug) {
            var P = window.profilPublik, A = window.appAkses, e = ui.esc;
            slug = String(slug || '').toLowerCase();
            var r = P && A ? ui.baris(A.tb).filter(function(x) { return String(x[P.slug]).toLowerCase() === slug; })[0] : null;
            if (!r) { auth.shell('Profil tidak ditemukan', 'Tautan salah, atau profil belum ada di peramban ini.', '', '720px'); return; }
            if (r[P.status] !== P.terbuka) { auth.shell('Profil tidak dibagikan', 'Pemilik profil ini menjadikannya privat.', '', '720px'); return; }
            var pairs = (P.tampil || []).filter(function(k) { return r[k] !== '' && r[k] != null; }).map(function(k) { return [e(ui.judul(k)), ui.nilai(A.tb, k, r[k])]; });
            var Rc = P.rincian, rin = '';
            if (Rc && r[P.peserta] !== '' && r[P.peserta] != null) {
                var rows = ui.baris(Rc.tb).filter(function(x) {
                    return x[Rc.fk] == r[P.peserta] && Object.keys(Rc.saring || {}).every(function(k) { return x[k] == Rc.saring[k]; });
                });
                rin = '<h3 style="margin:18px 0 8px">' + e(Rc.judul || ui.judul(Rc.tb)) + '</h3><div class="gTable">' + ui.table(ui.kolom(Rc.tb, Rc.kolom, hitung.kol), rows) + '</div>';
            }
            auth.shell(e(r.nama), e(auth.label(r[A.peran])), ui.detail(pairs) + rin, '720px');
        },
        login: function() {
            var demo = window.appAkses && appAkses.akunDemo ? '<div class="au-demo"><b>Akun demo:</b><br>' + appAkses.akunDemo.map(function(x) {
                return ui.esc(x.peran) + ': ' + ui.esc(x.email) + ' / ' + ui.esc(x.password); }).join('<br>') + '</div>' : '';
            auth.shell('Masuk', 'Masuk untuk melanjutkan ke dashboard Anda.', demo +
                '<form class="au-form" novalidate onsubmit="return auth.login(event)">' +
                auth.field('au-email', 'Email', 'email', 'username') +
                auth.field('au-pw', 'Password', 'password', 'current-password', 'data-pw="1"') +
                auth.showPw() + auth.capField() +
                '<button class="au-btn" type="submit">Masuk</button></form>' +
                '<p class="au-links"><a href="javascript:void(0)" onclick="navigate(\'auth/forgot/1\')">Lupa password?</a>' +
                '<span>Belum punya akun? <a href="javascript:void(0)" onclick="navigate(\'auth/register/1\')">Daftar</a></span></p>');
        },
        register: function() {
            auth.shell('Buat akun', 'Daftar gratis, hanya butuh satu menit.',
                '<form class="au-form" novalidate onsubmit="return auth.register(event)">' +
                auth.field('au-name', 'Nama lengkap', 'text', 'name') +
                auth.field('au-email', 'Email', 'email', 'username') +
                auth.field('au-pw', 'Password', 'password', 'new-password', 'data-pw="1" minlength="8"') +
                '<small class="au-hint">Minimal 8 karakter, berisi huruf dan angka.</small>' +
                auth.field('au-pw2', 'Ulangi password', 'password', 'new-password', 'data-pw="1"') +
                auth.showPw() + auth.capField() +
                '<button class="au-btn" type="submit">Daftar</button></form>' +
                '<p class="au-links"><span>Sudah punya akun? <a href="javascript:void(0)" onclick="navigate(\'auth/login/1\')">Masuk</a></span></p>');
        },
        forgot: function() {
            auth.shell('Lupa password', 'Masukkan email akun Anda untuk mendapatkan kode reset.',
                '<form class="au-form" novalidate onsubmit="return auth.forgot(event)">' +
                auth.field('au-email', 'Email', 'email', 'username') + auth.capField() +
                '<button class="au-btn" type="submit">Kirim kode reset</button></form>' +
                '<p class="au-links"><a href="javascript:void(0)" onclick="navigate(\'auth/login/1\')">Kembali ke halaman masuk</a></p>');
        },
        reset: function(email, code) {
            auth.shell('Atur password baru', 'Masukkan kode reset dan password baru Anda.',
                '<div class="au-demo"><b>Mode demo:</b> aplikasi ini belum terhubung ke email, jadi kode ditampilkan di sini: <strong>' + ui.esc(code) + '</strong>. Berlaku 10 menit.</div>' +
                '<form class="au-form" novalidate onsubmit="return auth.doReset(event)">' +
                auth.field('au-code', 'Kode reset (6 angka)', 'text', 'one-time-code', 'inputmode="numeric" maxlength="6"') +
                auth.field('au-pw', 'Password baru', 'password', 'new-password', 'data-pw="1" minlength="8"') +
                auth.field('au-pw2', 'Ulangi password baru', 'password', 'new-password', 'data-pw="1"') +
                auth.showPw() + auth.capField() +
                '<button class="au-btn" type="submit">Simpan password</button></form>' +
                '<p class="au-links"><a href="javascript:void(0)" onclick="navigate(\'auth/login/1\')">Batal</a></p>');
        }
    }
};

auth.siap = auth.seed().catch(function() {});

// peran baca: tolak create/update/delete lewat satu pintu data (d.service.req); pengecualian auth.tulis untuk tabel pengguna
if (window.appAkses && window.d && d.service && d.service.req) {
    (function() {
        var asli = d.service.req;
        d.service.req = function(param, callback) {
            if (auth.baca() && !auth._bebas && /^(create|update|delete)$/.test(param.mod)) { d.info('Peran ' + auth.peran() + ' hanya dapat membaca'); return; }
            if (!auth._bebas && !auth.bolehTulis(param)) { d.info('Data di luar hak akses peran ' + auth.peran()); return; }
            auth._cache = null;
            return asli.call(d.service, param, callback);
        };
    })();
}

// saringan baris per peran: semua pembacaan lewat ui.baris (dan ui.rec yang memakainya) hanya melihat baris milik peran
if (window.appAkses && window.ui && ui.baris) {
    (function() {
        var asli = ui.baris;
        ui.baris = function(tb) { return auth.barisPeran(tb, asli(tb)); };
    })();
}
