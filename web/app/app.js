/* Aplikasi pelanggan STS Surabaya: menu, akun, riwayat pembelian, request perbaikan, permintaan penawaran. */
(function () {
  'use strict';
  var B = window.STS;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var view = $('#view');
  var USER = null, READY = false, PROFIL = null, STAF;

  // ---------- util ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  function tgl(d) {
    if (!d) return '–';
    if (typeof d === 'string') { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d); if (!m) return esc(d); d = new Date(+m[1], +m[2] - 1, +m[3]); }
    return d.getDate() + ' ' + BLN[d.getMonth()] + ' ' + d.getFullYear();
  }
  function tglJam(d) { return d ? tgl(d) + ', ' + String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0') : '–'; }
  var rp = new Intl.NumberFormat('id-ID');
  function rupiah(n) { return 'Rp ' + rp.format(Math.round(n)); }
  function nomor(prefix) {
    var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '', d = new Date();
    for (var i = 0; i < 4; i++) s += a[Math.floor(Math.random() * a.length)];
    return prefix + '-' + String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + s;
  }
  var MAKS_RFQ = 10;
  var ALAMAT = 'Jl. Dukuh Kupang XX No. 52, Surabaya, Jawa Timur 60225';
  function ringkas(s) { return String(s || '').toLowerCase().replace(/[\s\-_.\/()]+/g, ''); }
  function ymd(v) {
    if (!v) return '';
    if (v instanceof Date) return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0');
    return String(v).slice(0, 10);
  }
  function aman(u) { return /^https?:\/\//i.test(String(u || '')) ? String(u) : ''; }
  function normId(s) { return String(s || '').toUpperCase().replace(/\s+/g, ''); }
  function toast(m) {
    var t = $('#toast'); t.textContent = m; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 3200);
  }
  function tanya(msg, ya) {
    return new Promise(function (res) {
      var d = $('#dlg'); $('#dmsg').textContent = msg; $('#dyes').textContent = ya || 'Ya'; d.hidden = false;
      function done(v) { d.hidden = true; $('#dyes').onclick = $('#dno').onclick = null; res(v); }
      $('#dyes').onclick = function () { done(true); }; $('#dno').onclick = function () { done(false); };
    });
  }
  function go(h) { location.hash = h; }
  function setTop(title, back) {
    $('#ttl').textContent = title || '';
    var b = $('#back'); b.hidden = !back; b.onclick = function () { if (history.length > 1) history.back(); else go(back); };
    $('#akun').hidden = !USER || location.hash === '#/akun';
  }
  function busy(form, on) { $$('button,input,select,textarea', form).forEach(function (el) { el.disabled = on; }); }
  function errBox(form, msg) { var e = $('.err', form); if (e) { e.textContent = msg || ''; e.hidden = !msg; } }
  var ST_CLS = {
    'Diajukan': 'c-info', 'Diproses': 'c-wait', 'Menunggu unit': 'c-wait', 'Diperbaiki': 'c-wait', 'Selesai': 'c-ok', 'Dibatalkan': 'c-mut',
    'Unit diterima': 'c-wait', 'Pemeriksaan': 'c-wait', 'Penawaran biaya': 'c-info', 'Penawaran disetujui': 'c-ok', 'Penawaran ditolak': 'c-no',
    'Dalam perbaikan': 'c-wait', 'Selesai diperbaiki': 'c-ok', 'Unit dikembalikan': 'c-mut', 'Diserahkan': 'c-ok',
    'Penawaran dikirim': 'c-ok', 'Diterima': 'c-ok', 'Ditolak': 'c-no', 'Kedaluwarsa': 'c-mut', 'menunggu': 'c-wait', 'disetujui': 'c-ok', 'ditolak': 'c-no',
  };
  function chip(s, label) { return '<span class="chip ' + (ST_CLS[s] || 'c-mut') + '">' + esc(label || s) + '</span>'; }
  function stokLbl(it) {
    if (it.stok === 'ready') return 'Ready stock' + (it.stokQty != null ? ' ' + it.stokQty + ' unit' : '');
    if (it.stok === 'jakarta') return 'Ready Jakarta';
    if (it.stok === 'indent') return 'Indent';
    return '';
  }
  function hitung(q) {
    var sub = 0;
    (q.items || []).forEach(function (it) { if (typeof it.harga === 'number') sub += it.harga * (Number(it.qty) || 0); });
    var pp = Number(q.ppnPersen) || 0, ppn = Math.round(sub * pp / 100);
    return { sub: sub, pp: pp, ppn: ppn, tot: sub + ppn };
  }
  function loading() { view.innerHTML = '<p class="mut">Memuat…</p>'; }
  function gagal(e) { view.innerHTML = '<div class="note warn">' + esc(e.message || e) + '</div><p style="margin-top:12px"><button class="btn sec" type="button" onclick="location.reload()">Muat ulang</button></p>'; }
  // peran staf STS ('pemilik' | 'sales' | 'repair') atau null untuk pelanggan; semua staf aksesnya sama
  async function staf() { if (STAF === undefined) STAF = USER ? await B.staf() : null; return STAF; }
  var MAKS_ITEM = 10;
  // info pembelian dari serial number: staf mencari di semua data, pelanggan di unit miliknya
  async function infoSerial(sn, units) {
    sn = normId(sn); if (!sn) return null;
    if (units) return units.filter(function (u) { return u.serial === sn; })[0] || null;
    var r = (await B.cariPenjualan(sn)).filter(function (p) { return (p.serials || []).map(normId).indexOf(sn) >= 0; });
    r.sort(function (a, b) { return String(b.tanggal).localeCompare(String(a.tanggal)); });
    var p = r[0];
    return p ? { cid: p.customerId, perusahaan: p.namaCustomer || p.customerId, tipe: p.tipe, invoice: p.invoice, tanggal: p.tanggal, serial: sn } : null;
  }
  // Saran ketik: muncul setelah 2 huruf. cari(teks) -> [{t, s, ...}], pilih(o) dipanggil saat saran diketuk.
  function cocokkan(list, teks, kunci, maks) {
    var k = ringkas(teks); maks = maks || 8; if (k.length < 2) return [];
    var awal = [], isi = [];
    for (var i = 0; i < list.length && awal.length < maks; i++) {
      var j = -1, ks = kunci(list[i]);
      for (var m = 0; m < ks.length; m++) { var x = ringkas(ks[m]).indexOf(k); if (x >= 0 && (j < 0 || x < j)) j = x; }
      if (j === 0) awal.push(list[i]); else if (j > 0 && isi.length < maks) isi.push(list[i]);
    }
    return awal.concat(isi).slice(0, maks);
  }
  function saran(inp, cari, pilih) {
    var box = document.createElement('div'); box.className = 'sug'; box.hidden = true; box.setAttribute('role', 'listbox');
    (inp.closest('.cariS') || inp.closest('label') || inp).insertAdjacentElement('afterend', box);
    var urut = 0;
    async function isi() {
      var no = ++urut, r = await cari(inp.value);
      if (no !== urut) return;
      box._r = r;
      box.innerHTML = r.map(function (o, i) { return '<button type="button" role="option" data-i="' + i + '"><b>' + esc(o.t) + '</b>' + (o.s ? '<span>' + esc(o.s) + '</span>' : '') + '</button>'; }).join('');
      box.hidden = !r.length || document.activeElement !== inp;
    }
    inp.addEventListener('input', isi);
    inp.addEventListener('focus', function () { if (inp.value.trim().length >= 2) isi(); });
    inp.addEventListener('blur', function () { setTimeout(function () { box.hidden = true; }, 150); });
    box.onpointerdown = function (e) { e.preventDefault(); };
    box.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; box.hidden = true; pilih(box._r[b.dataset.i]); };
    return box;
  }
  function kartuBeli(u) {
    return '<div class="note"><b>Unit ditemukan</b><dl class="kv"><dt>Perusahaan</dt><dd>' + esc(u.perusahaan || '–') + (u.cid ? ' <span class="mut">(' + esc(u.cid) + ')</span>' : '') + '</dd>' +
      '<dt>Tipe</dt><dd>' + esc(u.tipe || '–') + '</dd><dt>Tgl pembelian</dt><dd>' + tgl(u.tanggal) + '</dd><dt>No. invoice</dt><dd>' + esc(u.invoice || '–') + '</dd></dl></div>';
  }
  function kartuPelanggan(x) {
    return '<h2>Pelanggan</h2><div class="card"><dl class="kv"><dt>Nama</dt><dd>' + esc(x.nama || '–') + '</dd><dt>Perusahaan</dt><dd>' + esc(x.perusahaan || '–') + '</dd>' +
      '<dt>HP</dt><dd>' + esc(x.hp || '–') + '</dd><dt>Email</dt><dd>' + esc(x.email || '–') + '</dd><dt>ID Customer</dt><dd>' + esc(x.customerId || '–') + '</dd></dl></div>';
  }
  async function profil() { if (!PROFIL) PROFIL = await B.profil(); return PROFIL; }

  var IC = {
    sim: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="5" y="2.5" width="14" height="19" rx="2"/><rect x="8" y="5.5" width="8" height="5" rx="1"/><circle cx="12" cy="15.5" r="2.5"/></svg>',
    riw: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7M9 7h3"/></svg>',
    rep: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 6.5a4 4 0 0 0-5.3 5L4 16.7 7.3 20l5.2-5.2a4 4 0 0 0 5-5.3l-2.4 2.4-2.6-.6-.6-2.6z"/></svg>',
    kat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 4.5h6a2 2 0 0 1 2 2V20a1.5 1.5 0 0 0-1.5-1.5H4z"/><path d="M20 4.5h-6a2 2 0 0 0-2 2V20a1.5 1.5 0 0 1 1.5-1.5H20z"/></svg>',
    evt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8.5 14h3v3h-3z"/></svg>',
    set: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M17 8h4M19 6v4M16 14h5M16 18h5"/></svg>',
    cek: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3.5" width="16" height="17" rx="2"/><path d="M8 12l3 3 5-6"/></svg>',
    kjg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="7.5" r="3.5"/><path d="M5 20.5c.6-3.6 3.5-6 7-6s6.4 2.4 7 6"/><path d="M16.5 3.5l3 3"/></svg>',
    req: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
    pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg>',
  };

  // ---------- halaman ----------
  var R = {};

  R.home = async function () {
    setTop('', null);
    var st = USER && USER.emailVerified ? await staf().catch(function () {
      // peran staf belum terbaca (koneksi belum siap): tampilkan dulu, lalu muat ulang halaman utama sebentar lagi
      setTimeout(function () { if (!location.hash.replace(/^#\/?/, '')) route(); }, 4000);
      return null;
    }) : null;
    var p = USER ? await profil().catch(function () {
      // profil belum terbaca (koneksi belum siap): muat ulang halaman utama sebentar lagi
      setTimeout(function () { if (!location.hash.replace(/^#\/?/, '')) route(); }, 4000);
      return {};
    }) : {};
    var nama = (p.nama || (USER ? USER.email.split('@')[0] : '')).split(' ')[0];
    function menu(href, ic, warna, label, extra) {
      return '<a class="mi" href="' + href + '"' + (extra || '') + '><span class="mic ' + warna + '">' + IC[ic] + '</span><span class="mil">' + label + '</span></a>';
    }
    // menu dengan angka merah (badge), diisi setelah data dimuat
    function menuB(href, ic, warna, label, extra, bid) { return menu(href, ic, warna, label, extra).replace('</a>', '<em class="badge" id="' + bid + '" hidden></em></a>'); }
    function badge(bid, n) { var b = $('#' + bid); if (b) { b.textContent = n > 99 ? '99+' : n; b.hidden = !n; } }
    var hero;
    if (!USER) {
      hero = '<section class="hero"><p class="h-sub">Layanan pelanggan</p><h1>STS Surabaya</h1>' +
        '<p class="h-txt">Distributor resmi LS Electric Indonesia: inverter, PLC, AC servo, dan soft starter.</p>' +
        '<div class="h-act"><a class="hb" href="#/masuk">Masuk</a><a class="hb o" href="#/daftar">Daftar akun</a></div></section>';
    } else {
      hero = '<section class="hero"><p class="h-sub">' + (st ? 'Staf STS · ' + esc(st) : esc(p.perusahaan || USER.email)) + '</p><h1>Halo, ' + esc(nama) + '</h1>' +
        (USER.emailVerified ? '<div class="h-stat" id="hStat"></div>' : '<p class="h-txt">Verifikasi email Anda untuk membuka riwayat pembelian dan layanan lain.</p><div class="h-act"><a class="hb" href="#/riwayat">Verifikasi email</a></div>') + '</section>';
    }
    view.innerHTML = hero +
      '<h2 class="grp-t">Layanan</h2><nav class="mgrid">' +
      menu('#/riwayat', 'riw', 'w-blue', 'Riwayat pembelian') +
      menuB('#/perbaikan', 'rep', 'w-orange', 'Perbaikan unit', '', 'bSrv') +
      menu('#/kunjungan', 'kjg', 'w-teal', 'Kunjungan teknisi') +
      menuB('#/penawaran', 'pen', 'w-violet', 'Penawaran harga', '', 'bPen') +
      menuB('#/request-kunjungan', 'req', 'w-red', 'Minta kunjungan', ' id="tileReq"' + (USER ? ' hidden' : ''), 'bReq') +
      '</nav><h2 class="grp-t">Informasi</h2><nav class="mgrid">' +
      menu('simulasi.html', 'sim', 'w-navy', 'Simulasi keypad') +
      menu('#/katalog', 'kat', 'w-green', 'Katalog &amp; manual') +
      menu('#/event', 'evt', 'w-amber', 'Event &amp; promo') +
      menu('#/tentang', 'info', 'w-slate', 'Tentang STS') +
      '</nav>' +
      (st === 'pemilik' ? '<h2 class="grp-t">Kelola</h2><nav class="mgrid">' +
        menu('#/persetujuan', 'cek', 'w-red', 'Persetujuan ID', '') .replace('</a>', '<em class="badge" id="nAkses" hidden></em></a>') +
        menu('#/pengaturan', 'set', 'w-navy', 'Pengaturan staf') + '</nav>' : '') +
      '<p class="foot">Simulator dari STS Surabaya, bukan perangkat lunak resmi LS Electric.</p>';
    // Minta kunjungan: untuk akun yang belum punya ID Customer (dan staf untuk mengelola)
    if (USER) (async function () {
      var tampil = !!st, cs = [];
      if (!st) { try { cs = USER.emailVerified ? await B.customersSaya() : []; tampil = !cs.length; } catch (e) { tampil = false; } }
      var t = $('#tileReq'); if (t) t.hidden = !tampil;
      // ringkasan status di panel atas
      var box = $('#hStat'); if (!box) return;
      var pill = function (href, n, teks, warn) { return '<a class="pill' + (warn ? ' warn' : '') + '" href="' + href + '"><b>' + n + '</b> ' + teks + '</a>'; };
      try {
        var h = '';
        if (st) {
          if (st === 'pemilik') { var na = await B.jumlahAksesMenunggu(); if (na) h += pill('#/persetujuan', na, 'permintaan ID customer', true); }
          var sva = await B.semuaPerbaikan(), pqa = await B.semuaPenawaran(), rqa = await B.semuaRequestKunjungan().catch(function () { return []; });
          var nBaru = sva.filter(function (x) { return x.status === 'Diajukan'; }).length;
          var nJawab = sva.filter(function (x) { return x.status === 'Penawaran disetujui' || x.status === 'Penawaran ditolak'; }).length;
          var nPen = pqa.filter(function (x) { return x.status === 'Diajukan'; }).length;
          var nReq = rqa.filter(function (x) { return x.status === 'Diajukan'; }).length;
          if (nBaru) h += pill('#/perbaikan', nBaru, 'request perbaikan baru', true);
          if (nJawab) h += pill('#/perbaikan', nJawab, 'biaya perbaikan dijawab pelanggan', true);
          if (nPen) h += pill('#/penawaran', nPen, 'penawaran perlu diisi harga', true);
          if (nReq) h += pill('#/request-kunjungan', nReq, 'request kunjungan baru', true);
          if (!h) h = '<span class="h-ok">Tidak ada permintaan baru.</span>';
          badge('bSrv', nBaru + nJawab); badge('bPen', nPen); badge('bReq', nReq);
        } else {
          var sv = (await B.perbaikanSaya()).filter(function (x) { return !SRV_SELESAI[x.status] && x.status !== 'Penawaran ditolak'; });
          var pn = (await B.penawaranSaya()).filter(function (x) { return x.status === 'Penawaran dikirim'; });
          var bi = sv.filter(function (x) { return x.status === 'Penawaran biaya'; }).length;
          if (bi) h += pill('#/perbaikan', bi, 'biaya perbaikan perlu disetujui', true);
          if (pn.length) h += pill('#/penawaran', pn.length, 'penawaran harga perlu dijawab', true);
          if (sv.length) h += pill('#/perbaikan', sv.length, 'perbaikan berjalan');
          badge('bSrv', bi); badge('bPen', pn.length);
          if (!h) h = cs.length ? '<span class="h-ok">Tidak ada perbaikan atau penawaran yang menunggu.</span>' : '<a class="pill" href="#/riwayat">Hubungkan ID Customer</a>';
        }
        box.innerHTML = h;
      } catch (e) { box.innerHTML = ''; }
    })();
    if (st === 'pemilik') B.jumlahAksesMenunggu().then(function (n) { var b = $('#nAkses'); if (b && n) { b.textContent = n; b.hidden = false; } }).catch(function () {});
  };


  R.masuk = function (next) {
    setTop('Masuk', '#/');
    view.innerHTML = '<h1>Masuk</h1><form id="f" novalidate>' +
      '<label>Email<input name="email" type="email" autocomplete="email" inputmode="email" required></label>' +
      '<label>Password<input name="pass" type="password" autocomplete="current-password" required></label>' +
      '<p class="err" hidden></p><button class="btn wide" type="submit">Masuk</button></form>' +
      '<div class="links"><a href="#/daftar' + (next ? '?next=' + encodeURIComponent(next) : '') + '">Belum punya akun? Daftar</a><a href="#/lupa">Lupa password</a></div>';
    var f = $('#f');
    f.onsubmit = async function (e) {
      e.preventDefault(); errBox(f); busy(f, true);
      try { await B.masuk(f.email.value.trim(), f.pass.value); go(next || '#/'); }
      catch (er) { errBox(f, er.message); busy(f, false); }
    };
  };

  R.daftar = function (next) {
    setTop('Daftar', '#/');
    view.innerHTML = '<h1>Daftar akun</h1><form id="f" novalidate>' +
      '<label>Nama<input name="nama" autocomplete="name" required maxlength="100"></label>' +
      '<label>Perusahaan <small>(boleh dikosongkan)</small><input name="perusahaan" autocomplete="organization" maxlength="120"></label>' +
      '<label>No. HP / WhatsApp<input name="hp" type="tel" autocomplete="tel" inputmode="tel" maxlength="30"></label>' +
      '<label>Email<input name="email" type="email" autocomplete="email" inputmode="email" required></label>' +
      '<label>Password <small>minimal 6 karakter</small><input name="pass" type="password" autocomplete="new-password" required></label>' +
      '<label>Ulangi password<input name="pass2" type="password" autocomplete="new-password" required></label>' +
      '<label>ID Customer <small>isi ID Customer Anda (boleh dikosongkan bila belum punya)</small><input name="cid" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="40" placeholder="Contoh: T10111"></label>' +
      '<div class="note small">ID Customer digunakan untuk melihat riwayat pembelian, pengajuan perbaikan unit/masa garansi, dan progres perbaikan. ' +
      'Untuk mendapatkan ID Customer, silakan hubungi sales STS Surabaya.</div>' +
      '<p class="small mut">Data ini dipakai STS Surabaya untuk riwayat pembelian, perbaikan, dan penawaran Anda.</p>' +
      '<p class="err" hidden></p><button class="btn wide" type="submit">Daftar</button></form>' +
      '<div class="links"><a href="#/masuk">Sudah punya akun? Masuk</a></div>';
    var f = $('#f');
    f.onsubmit = async function (e) {
      e.preventDefault(); errBox(f);
      if (!f.nama.value.trim()) return errBox(f, 'Nama wajib diisi.');
      if (f.pass.value !== f.pass2.value) return errBox(f, 'Password dan ulangi password tidak sama.');
      var cid = normId(f.cid.value);
      if (cid && !/^[A-Z0-9._-]{3,40}$/.test(cid)) return errBox(f, 'ID Customer hanya berisi huruf dan angka.');
      busy(f, true);
      try {
        PROFIL = { nama: f.nama.value.trim(), perusahaan: f.perusahaan.value.trim(), hp: f.hp.value.trim(), idCustomer: cid };
        await B.daftar(f.email.value.trim(), f.pass.value, PROFIL);
        go(next || '#/');
      } catch (er) { errBox(f, er.message); busy(f, false); }
    };
  };

  R.lupa = function () {
    setTop('Lupa password', '#/masuk');
    view.innerHTML = '<h1>Lupa password</h1><p class="mut">Link untuk membuat password baru akan dikirim ke email Anda.</p><form id="f" novalidate>' +
      '<label>Email<input name="email" type="email" autocomplete="email" inputmode="email" required></label>' +
      '<p class="err" hidden></p><button class="btn wide" type="submit">Kirim link</button></form>';
    var f = $('#f');
    f.onsubmit = async function (e) {
      e.preventDefault(); errBox(f); busy(f, true);
      try { await B.lupa(f.email.value.trim()); view.innerHTML = '<h1>Cek email Anda</h1><p>Jika email terdaftar, link untuk membuat password baru sudah dikirim. Periksa juga folder spam.</p><p><a class="btn sec" href="#/masuk">Kembali ke Masuk</a></p>'; }
      catch (er) { errBox(f, er.message); busy(f, false); }
    };
  };

  R.verifikasi = function () {
    setTop('Verifikasi email', '#/');
    view.innerHTML = '<h1>Verifikasi email</h1><p>Link verifikasi sudah dikirim ke <b>' + esc(USER.email) + '</b>. Buka email tersebut dan tekan link-nya, lalu kembali ke sini.</p>' +
      '<p class="mut small">ID Customer yang diisi saat daftar akan terhubung otomatis setelah email terverifikasi.</p>' +
      '<p class="mut small">Tidak menemukan email? Periksa folder spam.</p>' +
      '<p class="err" id="ve" hidden></p><div class="row" style="flex-direction:column">' +
      '<button class="btn" id="cek" type="button">Saya sudah verifikasi</button>' +
      '<button class="btn sec" id="ulang" type="button">Kirim ulang link</button>' +
      '<button class="btn sec" id="out" type="button">Keluar</button></div>';
    var ve = $('#ve');
    $('#cek').onclick = async function () {
      ve.hidden = true;
      try { USER = await B.muatUlang(); if (USER.emailVerified) { toast('Email terverifikasi.'); await hubungkanIdAwal(true); route(); } else { ve.textContent = 'Email belum terverifikasi. Tekan link di email terlebih dahulu.'; ve.hidden = false; } }
      catch (er) { ve.textContent = er.message; ve.hidden = false; }
    };
    $('#ulang').onclick = async function () {
      try { await B.kirimVerifikasi(); toast('Link verifikasi dikirim ulang.'); } catch (er) { ve.textContent = er.message; ve.hidden = false; }
    };
    $('#out').onclick = function () { B.keluar(); go('#/'); };
  };

  // Hubungkan ID Customer yang diisi saat daftar (sekali, setelah email terverifikasi)
  var ID_AWAL_CEK = false, ID_AWAL_P = null;
  function hubungkanIdAwal(beriTahu) {
    if (!USER || !USER.emailVerified) return Promise.resolve();
    if (ID_AWAL_CEK && ID_AWAL_P) return ID_AWAL_P;
    ID_AWAL_CEK = true;
    ID_AWAL_P = hubungkanIdAwal_(beriTahu);
    return ID_AWAL_P;
  }
  async function hubungkanIdAwal_(beriTahu) {
    var kunci = 'sts-idawal-' + USER.uid;
    try {
      if (localStorage.getItem(kunci)) return;
      var p = await profil(), cid = normId(p.idCustomer);
      if (!cid) return;
      var cs = await B.customersSaya();
      if (!cs.some(function (c) { return c.id === cid; })) {
        var r = await B.klaimCustomer(cid, p);
        if (beriTahu !== false) toast(r === 'terhubung' ? 'ID Customer ' + cid + ' terhubung.' : 'ID Customer ' + cid + ' sudah dipakai akun lain. Permintaan akses dikirim ke STS Surabaya.');
      }
      localStorage.setItem(kunci, '1');
    } catch (e) {
      if (e && e.code === 'sts/id-tidak-ada') { try { localStorage.setItem(kunci, '1'); } catch (e2) {} toast('ID Customer dari pendaftaran tidak ditemukan. Periksa di menu Riwayat pembelian.'); }
      else ID_AWAL_CEK = false;
    }
  }

  // ----- Riwayat pembelian -----
  R.riwayat = async function () {
    setTop('Riwayat pembelian', '#/'); loading();
    try {
      await hubungkanIdAwal();
      if (await staf()) return await R.riwayatStaf();
      var cs = await B.customersSaya(), ak = await B.permintaanAkses();
      var pend = ak.filter(function (a) { return a.status !== 'disetujui'; });
      var h = '<h1>Riwayat pembelian</h1>';
      if (cs.length) h += '<label class="cari">Cari<input id="q" type="search" autocomplete="off" spellcheck="false" placeholder="Ketik serial number atau tipe unit"></label><p class="mut small" id="qn" hidden></p>';
      var daftarSaran = [], sudah = {};
      for (var i = 0; i < cs.length; i++) {
        var c = cs[i], ps = await B.penjualan(c.id), inv = {}, order = [];
        ps.forEach(function (p) {
          (p.serials || []).forEach(function (sn) { if (sn && !sudah['s' + sn]) { sudah['s' + sn] = 1; daftarSaran.push({ t: sn, s: p.tipe + (p.invoice ? ' · ' + p.invoice : '') }); } });
          if (p.tipe && !sudah['t' + p.tipe]) { sudah['t' + p.tipe] = 1; daftarSaran.push({ t: p.tipe, s: 'Tipe unit' }); }
          var k = p.invoice || p.label || p.id;
          if (!inv[k]) { inv[k] = { invoice: p.invoice, tanggal: p.tanggal, noPo: p.noPo, items: [] }; order.push(k); }
          inv[k].items.push(p);
        });
        order.sort(function (a, b) { return String(inv[b].tanggal).localeCompare(String(inv[a].tanggal)) || String(b).localeCompare(String(a)); });
        h += '<h2>' + esc(c.nama || c.id) + ' <span class="mut small">(' + esc(c.id) + ')</span></h2>';
        if (!order.length) h += '<p class="mut">Belum ada data pembelian.</p>';
        order.forEach(function (k) {
          var v = inv[k];
          h += '<div class="card inv" data-q="' + esc(((v.invoice || '') + ' ' + (v.noPo || '')).toLowerCase()) + '"><div class="hd"><h3>' + esc(v.invoice || '–') + '</h3><span class="mut small">' + tgl(v.tanggal) + '</span></div>' +
            (v.noPo ? '<p class="mut small" style="margin:0">No. PO ' + esc(v.noPo) + '</p>' : '') +
            v.items.map(function (p) {
              var sr = (p.serials || (p.serial ? [p.serial] : [])).filter(Boolean);
              return '<div class="li" data-q="' + esc([p.tipe, p.deskripsi, p.kodeBarang].concat(sr).join(' ').toLowerCase()) + '"><b>' + esc(p.tipe) + '</b>' + (p.deskripsi ? '<br><span class="mut small">' + esc(p.deskripsi) + '</span>' : '') +
                '<dl class="kv"><dt>Jumlah</dt><dd>' + esc(p.qty == null ? '–' : p.qty) + '</dd>' +
                (sr.length ? '<dt>Serial</dt><dd>' + sr.map(esc).join('<br>') + '</dd>' : '') + '</dl></div>';
            }).join('') + '</div>';
        });
      }
      if (pend.length) {
        h += '<h2>Permintaan akses</h2>';
        pend.forEach(function (a) {
          h += '<div class="card"><div class="hd"><h3>' + esc(a.customerId) + '</h3>' + chip(a.status, a.status === 'menunggu' ? 'Menunggu STS' : 'Ditolak') + '</div>' +
            '<p class="mut small" style="margin:4px 0 0">' + (a.status === 'menunggu' ? 'ID ini sudah terhubung ke akun lain atau belum terdaftar. STS Surabaya akan memeriksa permintaan Anda.' : 'Permintaan tidak disetujui. Hubungi STS Surabaya bila ada pertanyaan.') + '</p></div>';
        });
      }
      h += '<h2>' + (cs.length ? 'Tambah ID Customer lain' : 'Hubungkan ID Customer') + '</h2>' +
        (cs.length ? '' : '<p class="mut">Masukkan ID Customer yang diberikan STS Surabaya untuk menampilkan riwayat pembelian Anda. Belum punya ID Customer? Silakan hubungi sales STS Surabaya.</p>') +
        '<form id="f" novalidate><label>ID Customer<input name="cid" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="40" placeholder="Contoh: T10111"></label>' +
        '<p class="err" hidden></p><button class="btn" type="submit">Hubungkan</button></form>';
      view.innerHTML = h;
      var q = $('#q');
      if (q) saran(q, function (t) {
        return cocokkan(daftarSaran, t, function (o) { return [o.t]; });
      }, function (o) { q.value = o.t; q.oninput(); q.blur(); });
      if (q) q.oninput = function () {
        var t = q.value.trim().toLowerCase(), n = 0;
        $$('.card.inv').forEach(function (c) {
          var invHit = t && c.getAttribute('data-q').indexOf(t) >= 0, any = false;
          $$('.li', c).forEach(function (li) { var hit = !t || invHit || li.getAttribute('data-q').indexOf(t) >= 0; li.hidden = !hit; if (hit) { any = true; n++; } });
          c.hidden = !any;
        });
        var qn = $('#qn'); qn.hidden = !t; qn.textContent = n ? n + ' barang ditemukan.' : 'Tidak ada yang cocok dengan "' + q.value.trim() + '".';
      };
      var f = $('#f');
      f.onsubmit = async function (e) {
        e.preventDefault(); errBox(f);
        var cid = normId(f.cid.value);
        if (!/^[A-Z0-9._-]{3,40}$/.test(cid)) return errBox(f, 'ID Customer hanya berisi huruf dan angka.');
        if (cs.some(function (c) { return c.id === cid; })) return errBox(f, 'ID ini sudah terhubung ke akun Anda.');
        busy(f, true);
        try {
          var r = await B.klaimCustomer(cid, await profil());
          toast(r === 'terhubung' ? 'ID Customer terhubung.' : 'Permintaan akses dikirim ke STS Surabaya.');
          R.riwayat();
        } catch (er) { errBox(f, er.message); busy(f, false); }
      };
    } catch (e) { gagal(e); }
  };

  // ----- Riwayat pembelian: staf -----
  function htmlInvoice(rows) {
    var inv = {}, urut = [];
    rows.forEach(function (p) {
      var k = p.invoice || p.label;
      if (!inv[k]) { inv[k] = { invoice: p.invoice, tanggal: p.tanggal, noPo: p.noPo, items: [] }; urut.push(k); }
      inv[k].items.push(p);
    });
    urut.sort(function (a, b) { return String(inv[b].tanggal).localeCompare(String(inv[a].tanggal)) || String(b).localeCompare(String(a)); });
    return urut.map(function (k) {
      var v = inv[k], tot = 0;
      var isi = v.items.map(function (p) {
        var sr = (p.serials || []).filter(Boolean), hs = typeof p.hargaSatuan === 'number';
        if (hs) tot += p.hargaSatuan * (Number(p.qty) || 0);
        return '<div class="li"><b>' + esc(p.tipe) + '</b>' + (p.deskripsi ? '<br><span class="mut small">' + esc(p.deskripsi) + '</span>' : '') +
          '<dl class="kv"><dt>Jumlah</dt><dd>' + esc(p.qty == null ? '–' : p.qty) + '</dd>' +
          '<dt>Harga satuan</dt><dd>' + (hs ? rupiah(p.hargaSatuan) + ' <span class="mut small">(sebelum PPN)</span>' : '–') + '</dd>' +
          (sr.length ? '<dt>Serial</dt><dd>' + sr.map(esc).join('<br>') + '</dd>' : '') + '</dl></div>';
      }).join('');
      return '<div class="card inv"><div class="hd"><h3>' + esc(v.invoice || '–') + '</h3><span class="mut small">' + tgl(v.tanggal) + '</span></div>' +
        (v.noPo ? '<p class="mut small" style="margin:0">No. PO ' + esc(v.noPo) + '</p>' : '') + isi +
        (tot ? '<p class="small" style="margin:10px 0 0;text-align:right"><b>Total ' + rupiah(tot) + '</b> <span class="mut">(sebelum PPN)</span></p>' : '') + '</div>';
    }).join('');
  }

  // Semua customer tampil sebagai daftar yang bisa dibuka; isi dimuat saat dibuka (hemat kuota baca)
  R.riwayatStaf = async function () {
    if ((await staf()) === 'sales' && !(await B.kodeSaya()).length) {
      view.innerHTML = '<h1>Riwayat pembelian</h1><div class="note warn">Akun sales ini belum punya kode marketing. Minta pemilik mengatur kode di menu Pengaturan staf.</div>';
      return;
    }
    var daftar = await B.ringkasanCustomer();
    var h = '<h1>Riwayat pembelian</h1><p class="mut small">' + ((await staf()) === 'sales' ? 'Mode sales: customer dengan kode marketing ' + esc((await B.kodeSaya()).join(', ')) + ', termasuk harga.' : 'Mode staf: semua customer, termasuk harga.') + '</p>' +
      '<form id="f" class="cariS" novalidate><label>Cari<input name="q" type="search" autocomplete="off" spellcheck="false" placeholder="Nama customer, serial, tipe, invoice"></label>' +
      '<button class="btn sec" type="submit">Cari</button></form><div id="hasil"></div>';
    if (!daftar) h += '<div class="note warn">Daftar customer belum tersedia. Jalankan sinkronSekarang di Apps Script spreadsheet PENJUALAN.</div>';
    else {
      h += '<h2>Semua customer <span class="mut small">(' + daftar.length + ')</span></h2>' +
        '<p class="mut small" id="sn" hidden></p>' +
        '<div id="custs">' + daftar.map(function (c) {
          return '<details class="cust" data-id="' + esc(c.id) + '" data-q="' + esc((c.id + ' ' + (c.nama || '')).toLowerCase()) + '"><summary><span class="cn"><b>' + esc(c.nama || c.id) + '</b><span class="mut small">' + esc(c.id) + ' · ' + c.n + ' barang · terakhir ' + tgl(c.akhir) + '</span></span></summary><div class="cb"></div></details>';
        }).join('') + '</div>';
    }
    view.innerHTML = h;
    $$('details.cust').forEach(function (d) {
      d.addEventListener('toggle', async function () {
        if (!d.open || d.dataset.ok) return;
        var cb = $('.cb', d); cb.innerHTML = '<p class="mut small">Memuat…</p>';
        try { var rows = await B.penjualanCustomer(d.dataset.id); cb.innerHTML = rows.length ? htmlInvoice(rows) : '<p class="mut">Belum ada data.</p>'; d.dataset.ok = '1'; }
        catch (er) { cb.innerHTML = '<div class="note warn">' + esc(er.message) + '</div>'; }
      });
    });
    var f = $('#f'), box = $('#hasil'), nama = {}, tipeList = null;
    (daftar || []).forEach(function (c) { nama[c.id] = c.nama; });
    // daftar customer ikut tersaring saat mengetik
    function saring() {
      var t = f.q.value.trim().toLowerCase(), n = 0;
      $$('details.cust').forEach(function (d) { var hit = !t || d.dataset.q.indexOf(t) >= 0; d.hidden = !hit; if (hit) n++; });
      var sn = $('#sn'); if (sn) { sn.hidden = !t; sn.textContent = n + ' customer cocok.'; }
    }
    f.q.addEventListener('input', function () { saring(); if (!f.q.value.trim()) box.innerHTML = ''; });
    saran(f.q, async function (t) {
      var ix = []; try { ix = await B.indeksSerial(); } catch (e) {}
      if (!tipeList) { var tt = {}; tipeList = []; ix.forEach(function (r) { if (r.tipe && !tt[r.tipe]) { tt[r.tipe] = 1; tipeList.push(r.tipe); } }); }
      var c = cocokkan(daftar || [], t, function (o) { return [o.nama || '', o.id]; }, 4).map(function (o) { return { jenis: 'c', t: o.nama || o.id, s: 'Customer · ' + o.id + ' · ' + o.n + ' barang', v: o.id }; });
      var sr = cocokkan(ix, t, function (o) { return [o.sn]; }, 4).map(function (o) { return { jenis: 's', t: o.sn, s: o.tipe + ' · ' + (nama[o.cid] || o.cid), v: o.sn }; });
      var tp = cocokkan(tipeList, t, function (o) { return [o]; }, 3).map(function (o) { return { jenis: 't', t: o, s: 'Tipe unit', v: o }; });
      return c.concat(sr, tp).slice(0, 10);
    }, function (o) {
      if (o.jenis === 'c') {
        f.q.value = o.t; box.innerHTML = '';
        var d = $$('details.cust').filter(function (x) { return x.dataset.id === o.v; })[0];
        $$('details.cust').forEach(function (x) { x.hidden = x !== d; });
        var sn = $('#sn'); if (sn) sn.hidden = true;
        if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); }
      } else { f.q.value = o.v; f.onsubmit(new Event('submit')); }
    });
    f.onsubmit = async function (e) {
      e.preventDefault();
      var t = f.q.value.trim(); if (!t) { box.innerHTML = ''; return; }
      f.q.blur(); $$('details.cust').forEach(function (x) { x.hidden = true; }); var sn = $('#sn'); if (sn) sn.hidden = true;
      box.innerHTML = '<p class="mut">Mencari…</p>';
      try {
        var ps = await B.cariPenjualan(t), per = {}, urut = [];
        ps.forEach(function (p) { var c = p.customerId || '–'; if (!per[c]) { per[c] = []; urut.push(c); } per[c].push(p); });
        box.innerHTML = '<p class="mut small">' + (ps.length ? ps.length + ' barang ditemukan.' : 'Tidak ada yang cocok dengan "' + esc(t) + '".') + '</p>' +
          urut.map(function (c) { return '<h3 class="ch">' + esc(per[c][0].namaCustomer || c) + ' <span class="mut small">(' + esc(c) + ')</span></h3>' + htmlInvoice(per[c]); }).join('');
      } catch (er) { box.innerHTML = '<div class="note warn">' + esc(er.message) + '</div>'; }
    };
  };

  // ----- Request perbaikan -----
  var SRV = ['Diajukan', 'Unit diterima', 'Pemeriksaan', 'Penawaran biaya', 'Penawaran disetujui', 'Penawaran ditolak',
    'Dalam perbaikan', 'Selesai diperbaiki', 'Unit dikembalikan', 'Diserahkan', 'Dibatalkan'];
  var SRV_LBL = {
    'Diajukan': 'Menunggu unit dikirim', 'Unit diterima': 'Unit diterima', 'Pemeriksaan': 'Pemeriksaan',
    'Penawaran biaya': 'Menunggu persetujuan biaya', 'Penawaran disetujui': 'Biaya disetujui', 'Penawaran ditolak': 'Biaya ditolak',
    'Dalam perbaikan': 'Dalam perbaikan', 'Selesai diperbaiki': 'Siap diambil / dikirim', 'Unit dikembalikan': 'Unit dikembalikan',
    'Diserahkan': 'Selesai', 'Dibatalkan': 'Dibatalkan',
  };
  var SRV_SELESAI = { 'Diserahkan': 1, 'Dibatalkan': 1, 'Unit dikembalikan': 1, 'Selesai': 1 };
  function chipSrv(s) { return chip(s, SRV_LBL[s] || s); }
  function waktuR(r) { return r && r.toDate ? r.toDate() : (r ? new Date(r) : null); }

  // Tahapan progres perbaikan untuk pelanggan
  function stepper(x) {
    var s = x.status, tolak = s === 'Penawaran ditolak' || s === 'Unit dikembalikan';
    var steps = [
      ['Request diterima', 'Unit dikirim ke kantor STS Surabaya'],
      ['Unit diterima', 'Unit sudah sampai di STS Surabaya'],
      ['Pemeriksaan', 'Identifikasi kerusakan oleh teknisi'],
      ['Penawaran biaya', s === 'Penawaran biaya' ? 'Menunggu persetujuan Anda' : tolak ? 'Biaya perbaikan ditolak' : 'Persetujuan biaya perbaikan'],
    ].concat(tolak ? [['Unit dikembalikan', 'Unit dikembalikan tanpa perbaikan']] : [
      ['Dalam perbaikan', 'Perbaikan sedang dikerjakan teknisi'],
      ['Selesai diperbaiki', 'Pengujian selesai, unit siap diambil atau dikirim'],
      ['Selesai', 'Unit sudah diserahkan'],
    ]);
    var pos = { 'Diajukan': 0, 'Unit diterima': 1, 'Pemeriksaan': 2, 'Penawaran biaya': 3, 'Penawaran disetujui': 4, 'Penawaran ditolak': 4, 'Dalam perbaikan': 4, 'Selesai diperbaiki': 5, 'Diserahkan': 7, 'Unit dikembalikan': 5,
      'Diproses': 2, 'Menunggu unit': 0, 'Diperbaiki': 4, 'Selesai': 7 }[s];
    if (pos == null) pos = 0;
    var aktif = { 'Penawaran disetujui': 1, 'Penawaran ditolak': 1, 'Diajukan': 1, 'Unit diterima': 1, 'Pemeriksaan': 1, 'Penawaran biaya': 1, 'Dalam perbaikan': 1, 'Selesai diperbaiki': 1, 'Diproses': 1, 'Menunggu unit': 1, 'Diperbaiki': 1 }[s];
    return '<ol class="step">' + steps.map(function (st, i) {
      var c = i < pos || (i === pos && !aktif) ? 'done' : i === pos ? 'now' : '';
      return '<li class="' + c + '"><b>' + esc(st[0]) + '</b><span>' + esc(st[1]) + '</span></li>';
    }).join('') + '</ol>';
  }
  function petunjukKirim(x) {
    return '<div class="note"><b>Silakan kirim unit ke kantor STS Surabaya</b><br>' + esc(ALAMAT) +
      '<br><span class="small">Cantumkan nomor tiket <b>' + esc(x.no) + '</b> pada unit atau paket. Progres diperbarui setelah unit diterima.</span></div>';
  }

  R.perbaikan = async function () {
    setTop('Request perbaikan', '#/'); loading();
    try {
      var st = await staf(), xs = st ? await B.semuaPerbaikan() : await B.perbaikanSaya();
      var h = '<div class="hd"><h1>Request perbaikan</h1></div>';
      if (st) {
        h += '<p class="mut small">Mode staf: semua request dari semua customer.</p>' +
          '<label class="cari">Status<select id="fs"><option value="">Semua (' + xs.length + ')</option><option value="_aktif">Masih berjalan</option>' +
          SRV.map(function (s) { var n = xs.filter(function (x) { return x.status === s; }).length; return n ? '<option value="' + esc(s) + '">' + esc(SRV_LBL[s]) + ' (' + n + ')</option>' : ''; }).join('') + '</select></label>';
      } else h += '<p><a class="btn wide" href="#/perbaikan/baru">Buat request perbaikan</a></p>';
      if (!xs.length) h += '<p class="empty">Belum ada request perbaikan.</p>';
      xs.forEach(function (x) {
        h += '<a class="card srv" data-st="' + esc(x.status) + '" href="#/perbaikan/' + encodeURIComponent(x.no) + '"><div class="hd"><h3>' + esc(x.tipe) + '</h3>' + chipSrv(x.status) + '</div>' +
          '<dl class="kv"><dt>No. tiket</dt><dd>' + esc(x.no) + '</dd><dt>Serial</dt><dd>' + esc(x.serial) + '</dd>' +
          (st ? '<dt>Customer</dt><dd>' + esc(x.perusahaan || x.nama || x.email) + (x.customerId ? ' (' + esc(x.customerId) + ')' : '') + '</dd>' : '') +
          '<dt>Diajukan</dt><dd>' + tgl(x.dibuat) + '</dd></dl></a>';
      });
      view.innerHTML = h;
      var fs = $('#fs');
      if (fs) fs.onchange = function () {
        var v = fs.value;
        $$('.card.srv').forEach(function (c) { var s = c.dataset.st; c.hidden = v === '_aktif' ? !!SRV_SELESAI[s] : v ? s !== v : false; });
      };
    } catch (e) { gagal(e); }
  };

  async function unitSaya() {
    var units = [], cs = await B.customersSaya();
    for (var i = 0; i < cs.length; i++) (await B.penjualan(cs[i].id)).forEach(function (p) {
      (p.serials || (p.serial ? [p.serial] : [])).forEach(function (sn) { if (sn) units.push({ cid: cs[i].id, perusahaan: cs[i].nama || cs[i].id, tipe: p.tipe, serial: normId(sn), invoice: p.invoice, tanggal: p.tanggal }); });
    });
    return { cs: cs, units: units };
  }

  R.perbaikanBaru = async function () {
    setTop('Request perbaikan baru', '#/perbaikan'); loading();
    try {
      var st = await staf(), us = await unitSaya(), units = us.units, cs = us.cs;
      units.sort(function (a, b) { return a.tipe.localeCompare(b.tipe) || a.serial.localeCompare(b.serial); });
      var h = '<h1>Request perbaikan baru</h1>';
      if (!st && !units.length) {
        view.innerHTML = h + '<div class="note warn">Belum ada unit di riwayat pembelian akun ini. Hubungkan ID Customer di menu Riwayat pembelian, lalu kembali ke sini.</div>' +
          '<p style="margin-top:12px"><a class="btn sec" href="#/riwayat">Buka Riwayat pembelian</a></p>';
        return;
      }
      if (!st) {
        h += '<form id="f" novalidate><label>Serial number <small>ketik beberapa huruf, lalu pilih unit</small><input name="serial" maxlength="60" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="Serial number atau tipe unit"></label>' +
          '<div id="hit" hidden></div>';
      } else {
        h += '<form id="f" novalidate><label>Serial number <small>staf: cari dari semua data penjualan</small><input name="serial" maxlength="60" autocapitalize="characters" autocomplete="off" spellcheck="false"></label>' +
          '<div id="hit" hidden></div><label>Tipe unit<input name="tipe" maxlength="80" autocapitalize="characters" spellcheck="false"></label>';
      }
      h += '<label>Keluhan <small>gejala, kode trip/error di layar, kondisi saat terjadi</small><textarea name="keluhan" maxlength="2000"></textarea></label>' +
        '<p class="err" hidden></p><button class="btn wide" type="submit">Kirim request</button></form>';
      view.innerHTML = h;
      var f = $('#f'), pilih = null, hit = $('#hit');
      function tampil(u) { pilih = u; hit.innerHTML = u ? kartuBeli(u) : ''; hit.hidden = !u; if (u && st) f.tipe.value = u.tipe; }
      if (!st) {
        saran(f.serial, function (t) {
          return cocokkan(units, t, function (u) { return [u.serial, u.tipe]; }).map(function (u) { return { t: u.serial, s: u.tipe, u: u }; });
        }, function (o) { f.serial.value = o.u.serial; tampil(o.u); f.keluhan.focus(); });
        f.serial.addEventListener('input', function () {
          var sn = normId(f.serial.value);
          tampil(units.filter(function (u) { return u.serial === sn; })[0] || null);
        });
      } else {
        // staf: saran dari indeks serial semua customer
        var namaC = {};
        B.ringkasanCustomer().then(function (d) { (d || []).forEach(function (c) { namaC[c.id] = c.nama; }); }).catch(function () {});
        saran(f.serial, async function (t) {
          var ix = []; try { ix = await B.indeksSerial(); } catch (e) {}
          return cocokkan(ix, t, function (o) { return [o.sn, o.tipe]; }).map(function (o) { return { t: o.sn, s: o.tipe + ' · ' + (namaC[o.cid] || o.cid), o: o }; });
        }, async function (r) {
          f.serial.value = r.o.sn; f.tipe.value = r.o.tipe;
          var u = null; try { u = await infoSerial(r.o.sn); } catch (e) {}
          tampil(u || { cid: r.o.cid, perusahaan: namaC[r.o.cid] || r.o.cid, tipe: r.o.tipe, serial: r.o.sn });
        });
        var urutCek = 0;
        f.serial.oninput = function () {
          var sn = normId(f.serial.value), no = ++urutCek;
          clearTimeout(f.serial.t);
          if (sn.length < 5) { pilih = null; hit.hidden = true; return; }
          f.serial.t = setTimeout(async function () {
            var r = null; try { r = await infoSerial(sn); } catch (e) {}
            if (no !== urutCek) return;
            pilih = r; hit.innerHTML = r ? kartuBeli(r) : ''; hit.hidden = !r; if (r) f.tipe.value = r.tipe;
          }, 400);
        };
      }
      f.onsubmit = async function (e) {
        e.preventDefault(); errBox(f);
        var serial = st ? normId(f.serial.value) : (pilih && pilih.serial), tipe = st ? f.tipe.value.trim() : (pilih && pilih.tipe), kel = f.keluhan.value.trim();
        if (!serial || !tipe) return errBox(f, st ? 'Serial number dan tipe unit wajib diisi.' : 'Pilih serial number dari daftar unit Anda.');
        if (!kel) return errBox(f, 'Keluhan wajib diisi.');
        busy(f, true);
        try {
          var p = await profil(), no = nomor('SRV');
          await B.buatPerbaikan({ no: no, tipe: tipe, serial: serial, keluhan: kel, customerId: (pilih && pilih.cid) || (cs[0] && cs[0].id) || '',
            nama: p.nama || '', perusahaan: (st && pilih && pilih.perusahaan) || p.perusahaan || '', hp: p.hp || '', riwayat: [{ status: 'Diajukan', waktu: new Date() }] });
          toast('Request perbaikan terkirim.'); location.replace('#/perbaikan/' + encodeURIComponent(no));
        } catch (er) { errBox(f, er.message); busy(f, false); }
      };
    } catch (e) { gagal(e); }
  };

  // Kecilkan gambar (PNG/JPG) jadi JPEG agar muat di Firestore (< ~900 KB)
  function kecilkanGambar(file) {
    return new Promise(function (res, rej) {
      var rd = new FileReader();
      rd.onerror = function () { rej(new Error('Gambar tidak bisa dibaca.')); };
      rd.onload = function () {
        var im = new Image();
        im.onerror = function () { rej(new Error('File bukan gambar PNG/JPG.')); };
        im.onload = function () {
          var maks = 1600, sk = Math.min(1, maks / Math.max(im.width, im.height)), cv = document.createElement('canvas');
          cv.width = Math.round(im.width * sk); cv.height = Math.round(im.height * sk);
          var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
          var q = 0.85, out = cv.toDataURL('image/jpeg', q);
          while (out.length > 900000 && q > 0.4) { q -= 0.1; out = cv.toDataURL('image/jpeg', q); }
          if (out.length > 900000) return rej(new Error('Gambar terlalu besar.'));
          res(out);
        };
        im.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  }

  R.perbaikanDetail = async function (no) {
    setTop(no, '#/perbaikan'); loading();
    try {
      var st = await staf(), x = (st ? await B.semuaPerbaikan() : await B.perbaikanSaya()).filter(function (r) { return r.no === no; })[0];
      if (!x) { view.innerHTML = '<p class="empty">Data tidak ditemukan.</p>'; return; }
      var beli = null, gambar = null;
      try { beli = st ? await infoSerial(x.serial) : await infoSerial(x.serial, (await unitSaya()).units); } catch (e) { beli = null; }
      var adaBiaya = typeof x.biaya === 'number' || x.adaGambar;
      if (adaBiaya) { try { gambar = await B.lampiran(x.no); } catch (e) { gambar = null; } }
      var h = '<div class="hd"><h1>' + esc(x.tipe) + '</h1>' + chipSrv(x.status) + '</div>' +
        '<div class="card"><dl class="kv"><dt>No. tiket</dt><dd>' + esc(x.no) + '</dd><dt>Serial</dt><dd>' + esc(x.serial) + '</dd>' +
        '<dt>Diajukan</dt><dd>' + tglJam(x.dibuat) + '</dd><dt>Diperbarui</dt><dd>' + tglJam(x.diubah) + '</dd></dl></div>';
      if (x.status === 'Diajukan' || x.status === 'Menunggu unit') h += petunjukKirim(x);
      if (x.status !== 'Dibatalkan') h += '<h2>Progres</h2>' + stepper(x);
      if (adaBiaya) {
        h += '<h2>Penawaran biaya perbaikan</h2><div class="card">' +
          (typeof x.biaya === 'number' ? '<dl class="kv"><dt>Biaya</dt><dd><b>' + rupiah(x.biaya) + '</b></dd></dl>' : '') +
          (x.ketBiaya ? '<p class="syarat" style="margin:8px 0 0">' + esc(x.ketBiaya) + '</p>' : '') +
          (gambar ? '<a href="#" id="zoom"><img class="lamp" src="' + gambar + '" alt="Lampiran penawaran biaya"></a><p class="mut small" style="margin:4px 0 0">Ketuk gambar untuk memperbesar.</p>' : '') + '</div>';
        if (x.status === 'Penawaran biaya' && x.uid === USER.uid)
          h += '<div class="row" style="margin-top:4px"><button class="btn red" id="tolak" type="button">Tolak</button><button class="btn" id="setuju" type="button">Setujui</button></div>';
        if (x.status === 'Penawaran disetujui') h += '<div class="note">Biaya disetujui. Perbaikan segera dikerjakan teknisi STS Surabaya.</div>';
        if (x.status === 'Penawaran ditolak') h += '<div class="note warn">Biaya ditolak. STS Surabaya akan menghubungi Anda untuk pengembalian unit.</div>';
      }
      if (beli) h += kartuBeli(beli);
      if (st) h += kartuPelanggan(x);
      h += '<h2>Keluhan</h2><div class="card syarat">' + esc(x.keluhan) + '</div>';
      if (x.catatan) h += '<h2>Catatan STS Surabaya</h2><div class="note syarat">' + esc(x.catatan) + '</div>';
      if (x.riwayat && x.riwayat.length) {
        h += '<h2>Riwayat status</h2><ul class="tl">' + x.riwayat.slice().reverse().map(function (r) {
          return '<li><b>' + esc(SRV_LBL[r.status] || r.status) + '</b> <span class="mut">' + tglJam(waktuR(r.waktu)) + '</span>' + (r.catatan ? '<br>' + esc(r.catatan) : '') + '</li>';
        }).join('') + '</ul>';
      }
      if (st) {
        h += '<h2>Perbarui progres <span class="mut small">(staf)</span></h2><form id="fu" class="card" novalidate>' +
          '<label>Status<select name="status">' + SRV.map(function (s) { return '<option value="' + esc(s) + '"' + (s === x.status ? ' selected' : '') + '>' + esc(s + ' – ' + SRV_LBL[s]) + '</option>'; }).join('') + '</select></label>' +
          '<div id="fb"><label>Biaya perbaikan (Rp)<input name="biaya" type="number" inputmode="numeric" min="0" value="' + (typeof x.biaya === 'number' ? x.biaya : '') + '"></label>' +
          '<label>Keterangan biaya <small>pekerjaan, sparepart, garansi</small><textarea name="ketBiaya" maxlength="2000">' + esc(x.ketBiaya || '') + '</textarea></label>' +
          '<label>Gambar penawaran <small>PNG/JPG, otomatis dikecilkan' + (gambar ? '; kosongkan bila tidak diganti' : '') + '</small><input name="gambar" type="file" accept="image/png,image/jpeg,image/webp"></label></div>' +
          '<label>Catatan untuk pelanggan <small>tampil di riwayat status</small><textarea name="catatan" maxlength="1000"></textarea></label>' +
          '<p class="err" hidden></p><button class="btn" type="submit">Simpan progres</button></form>';
      }
      if (st === 'pemilik') h += '<h2>Hapus tiket <span class="mut small">(pemilik)</span></h2><div class="card"><p class="mut small" style="margin:0 0 8px">Untuk tiket uji coba atau salah input. Tiket dan gambar penawarannya hilang permanen, juga dari akun pelanggan.</p>' +
        '<button class="btn red" id="hapusSrv" type="button">Hapus ' + esc(x.no) + '</button></div>';
      view.innerHTML = h;
      var hs = $('#hapusSrv');
      if (hs) hs.onclick = async function () {
        if (!(await tanya('Hapus tiket ' + x.no + ' (' + x.tipe + ', ' + x.serial + ')?\nData dihapus permanen dan tidak bisa dikembalikan.', 'Hapus'))) return;
        hs.disabled = true;
        try { await B.hapusPerbaikan(x.no); toast(x.no + ' dihapus.'); location.replace('#/perbaikan'); }
        catch (er) { hs.disabled = false; toast(er.message); }
      };
      var z = $('#zoom');
      if (z) z.onclick = function (e) { e.preventDefault(); var o = document.createElement('div'); o.className = 'zoom'; o.innerHTML = '<img src="' + gambar + '" alt="">'; o.onclick = function () { o.remove(); }; document.body.appendChild(o); };
      async function jawab(s) {
        var ok = await tanya(s === 'Penawaran disetujui' ? 'Setujui biaya perbaikan ' + (typeof x.biaya === 'number' ? rupiah(x.biaya) : '') + ' untuk ' + x.no + '?' : 'Tolak biaya perbaikan ' + x.no + '?\nUnit akan dikembalikan tanpa perbaikan.', s === 'Penawaran disetujui' ? 'Setujui' : 'Tolak');
        if (!ok) return;
        try { await B.jawabPerbaikan(x.no, s, (x.riwayat || []).concat([{ status: s, waktu: new Date() }])); toast(s === 'Penawaran disetujui' ? 'Biaya disetujui.' : 'Biaya ditolak.'); R.perbaikanDetail(no); }
        catch (er) { toast(er.message); }
      }
      if ($('#setuju')) { $('#setuju').onclick = function () { jawab('Penawaran disetujui'); }; $('#tolak').onclick = function () { jawab('Penawaran ditolak'); }; }
      var fu = $('#fu');
      if (fu) {
        var fb = $('#fb');
        var cekB = function () { fb.hidden = fu.status.value !== 'Penawaran biaya' && !adaBiaya; };
        fu.status.onchange = cekB; cekB();
        fu.onsubmit = async function (e) {
          e.preventDefault(); errBox(fu);
          var s = fu.status.value, cat = fu.catatan.value.trim(), patch = { status: s }, bi = fu.biaya.value.trim(), file = fu.gambar.files[0];
          if (s === 'Penawaran biaya' && !bi && !file && !gambar) return errBox(fu, 'Isi biaya perbaikan atau lampirkan gambar penawaran.');
          if (bi) patch.biaya = Number(bi);
          patch.ketBiaya = fu.ketBiaya.value.trim();
          if (cat) patch.catatan = cat;
          if (s === x.status && !cat && !file && patch.biaya === x.biaya && patch.ketBiaya === (x.ketBiaya || '')) return errBox(fu, 'Tidak ada perubahan.');
          busy(fu, true);
          try {
            if (file) { await B.simpanLampiran(x.no, await kecilkanGambar(file)); patch.adaGambar = true; }
            var r = { status: s, waktu: new Date(), oleh: USER.email }; if (cat) r.catatan = cat;
            await B.updatePerbaikan(x.no, patch, (x.riwayat || []).concat([r]));
            toast('Progres disimpan.'); R.perbaikanDetail(no);
          } catch (er) { errBox(fu, er.message); busy(fu, false); }
        };
      }
    } catch (e) { gagal(e); }
  };

  // ----- Permintaan penawaran -----
  R.penawaran = async function () {
    setTop('Permintaan penawaran', '#/'); loading();
    try {
      var st = await staf(), xs = await B.penawaranSaya(), penuh = xs.length >= MAKS_RFQ, semua = st ? await B.semuaPenawaran() : null;
      var h = '<h1>Permintaan penawaran</h1>' +
        (penuh ? '<div class="note warn">Sudah ada ' + xs.length + ' dari ' + MAKS_RFQ + ' permintaan tersimpan. Hapus permintaan lama untuk membuat yang baru.</div>'
          : '<p><a class="btn wide" href="#/penawaran/baru">Buat permintaan penawaran</a></p>') +
        (xs.length ? '<p class="mut small">' + xs.length + ' dari ' + MAKS_RFQ + ' permintaan tersimpan' + (st ? ' (akun Anda)' : '') + '.</p>' : '');
      if (st) { h += '<p class="mut small">Mode staf: semua permintaan dari pelanggan.</p>'; xs = semua; }
      if (!xs.length) h += '<p class="empty">Belum ada permintaan penawaran.</p>';
      xs.forEach(function (x) {
        var n = (x.items || []).length, t = hitung(x);
        h += '<a class="card" href="#/penawaran/' + encodeURIComponent(x.id || x.no) + '"><div class="hd"><h3>' + esc(x.no) + '</h3>' + chip(x.status) + '</div>' +
          '<dl class="kv">' + (st ? '<dt>Pelanggan</dt><dd>' + esc(x.perusahaan || x.nama || x.email) + '</dd>' : '') + '<dt>Item</dt><dd>' + n + ' item: ' + esc((x.items || []).map(function (i) { return i.tipe; }).join(', ')) + '</dd>' +
          '<dt>Diajukan</dt><dd>' + tgl(x.dibuat) + '</dd>' + (x.status !== 'Diajukan' && t.tot ? '<dt>Total</dt><dd>' + rupiah(t.tot) + '</dd>' : '') + '</dl></a>';
      });
      view.innerHTML = h;
    } catch (e) { gagal(e); }
  };

  R.penawaranBaru = async function (ubahId) {
    setTop(ubahId ? 'Ubah permintaan penawaran' : 'Permintaan penawaran baru', '#/penawaran'); loading();
    try {
      var produk = await B.produk(), cs = await B.customersSaya(), ada = await B.penawaranSaya();
      var uid = USER.uid, pakai = {}, slot = 0, lama = null;
      if (ubahId) {
        lama = ada.filter(function (x) { return x.id === ubahId; })[0];
        if (!lama || lama.status !== 'Diajukan') { view.innerHTML = '<div class="note warn">Permintaan ini sudah diproses STS Surabaya dan tidak bisa diubah lagi.</div>'; return; }
      }
      if (!lama) {
      ada.forEach(function (x) { var m = String(x.id || '').split('_'); if (m[0] === uid) pakai[m[1]] = 1; });
      for (var sl = 1; sl <= MAKS_RFQ && !slot; sl++) if (!pakai[sl]) slot = sl;
      if (ada.length >= MAKS_RFQ || !slot) {
        view.innerHTML = '<h1>Permintaan penawaran</h1><div class="note warn">Sudah ada ' + ada.length + ' dari ' + MAKS_RFQ + ' permintaan tersimpan. Hapus permintaan lama untuk membuat yang baru.</div><p style="margin-top:12px"><a class="btn sec" href="#/penawaran">Lihat daftar permintaan</a></p>';
        return;
      }
      }
      var kunci = {}; produk.forEach(function (t) { kunci[t.toLowerCase()] = t; });
      var idx = produk.map(function (t) { return [ringkas(t), t]; });
      view.innerHTML = '<h1>' + (lama ? 'Ubah ' + esc(lama.no) : 'Permintaan penawaran') + '</h1><p class="mut small">Ketik tipe produk lalu pilih dari daftar, atau tulis sendiri bila tidak ada. Maksimal ' + MAKS_ITEM + ' item per permintaan. Harga akan diisi oleh STS Surabaya.</p>' +
        '<form id="f" novalidate><div id="items" style="display:flex;flex-direction:column;gap:10px"></div>' +
        '<button class="btn sec" type="button" id="add">+ Tambah item</button>' +
        '<label>Catatan <small>(boleh dikosongkan) mis. lokasi pengiriman, kebutuhan waktu</small><textarea name="catatan" maxlength="1000"></textarea></label>' +
        '<p class="err" hidden></p><button class="btn wide" type="submit">' + (lama ? 'Simpan perubahan' : 'Kirim permintaan') + '</button></form>';
      var box = $('#items');
      function cari(q) {
        var k = ringkas(q); if (!k) return [];
        var awal = [], isi = [];
        for (var i = 0; i < idx.length && awal.length < 8; i++) {
          var j = idx[i][0].indexOf(k);
          if (j === 0) awal.push(idx[i][1]); else if (j > 0 && isi.length < 8) isi.push(idx[i][1]);
        }
        return awal.concat(isi).slice(0, 8);
      }
      function addItem(isi) {
        var d = document.createElement('div'); d.className = 'item';
        d.innerHTML = '<div class="row2"><label>Tipe produk<input class="tp" maxlength="120" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Contoh: M100, iS7, L7C"></label><label>Qty<input class="qty" type="number" inputmode="numeric" min="1" max="9999" value="1"></label></div>' +
          '<div class="sug" role="listbox" hidden></div><p class="mut small lainH" hidden>Tidak ada di daftar, dikirim sebagai isian sendiri.</p>' +
          '<button class="del" type="button">Hapus item</button>';
        var tp = $('.tp', d), sug = $('.sug', d), lh = $('.lainH', d);
        function cek() { var v = tp.value.trim(); lh.hidden = !v || !!kunci[v.toLowerCase()] || !sug.hidden; }
        tp.oninput = function () {
          var r = cari(tp.value);
          sug.innerHTML = r.map(function (t) { return '<button type="button" role="option">' + esc(t) + '</button>'; }).join('');
          sug.hidden = !r.length || (r.length === 1 && r[0].toLowerCase() === tp.value.trim().toLowerCase()); cek();
        };
        sug.onpointerdown = function (e) { e.preventDefault(); };
        sug.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; tp.value = b.textContent; sug.hidden = true; cek(); $('.qty', d).focus(); };
        tp.onblur = function () { setTimeout(function () { sug.hidden = true; cek(); }, 120); };
        $('.del', d).onclick = function () { if ($$('.item', box).length > 1) d.remove(); };
        if (isi) { tp.value = isi.tipe || ''; $('.qty', d).value = isi.qty || 1; }
        box.appendChild(d);
      }
      if (lama) { (lama.items || []).forEach(function (it) { addItem(it); }); if (lama.catatan) $('#f').catatan.value = lama.catatan; }
      else addItem();
      function cekAdd() { $('#add').hidden = $$('.item', box).length >= MAKS_ITEM; }
      cekAdd();
      $('#add').onclick = function () { if ($$('.item', box).length < MAKS_ITEM) addItem(); cekAdd(); };
      box.addEventListener('click', function (e) { if (e.target.classList.contains('del')) setTimeout(cekAdd, 0); });
      var f = $('#f');
      f.onsubmit = async function (e) {
        e.preventDefault(); errBox(f);
        var items = [], bad = '';
        $$('.item', box).forEach(function (d, i) {
          var v = $('.tp', d).value.trim(), pas = kunci[v.toLowerCase()], lain = !pas, tipe = pas || v, qty = parseInt($('.qty', d).value, 10);
          if (!tipe) bad = bad || 'Item ' + (i + 1) + ': tipe produk belum diisi.';
          else if (!(qty >= 1 && qty <= 9999)) bad = bad || 'Item ' + (i + 1) + ': qty tidak valid.';
          items.push({ tipe: tipe, qty: qty, lainnya: lain });
        });
        if (bad) return errBox(f, bad);
        busy(f, true);
        if (lama) {
          try { await B.ubahPenawaran(lama.id, items, f.catatan.value.trim()); toast('Permintaan diperbarui.'); location.replace('#/penawaran/' + encodeURIComponent(lama.id)); }
          catch (er) { errBox(f, er.message); busy(f, false); }
          return;
        }
        try {
          var p = await profil(), no = nomor('RFQ');
          await B.buatPenawaran({ no: no, slot: slot, items: items, catatan: f.catatan.value.trim(), customerId: (cs[0] && cs[0].id) || '', nama: p.nama || '', perusahaan: p.perusahaan || '', hp: p.hp || '' });
          toast('Permintaan penawaran terkirim.'); location.replace('#/penawaran/' + encodeURIComponent(uid + '_' + slot));
        } catch (er) { errBox(f, er.message); busy(f, false); }
      };
    } catch (e) { gagal(e); }
  };

  R.penawaranDetail = async function (no) {
    setTop(no, '#/penawaran'); loading();
    try {
      var st = await staf(), x = (st ? await B.semuaPenawaran() : await B.penawaranSaya()).filter(function (r) { return r.id === no || r.no === no; })[0];
      if (!x) { view.innerHTML = '<p class="empty">Data tidak ditemukan.</p>'; return; }
      setTop(x.no, '#/penawaran');
      var ada = ['Penawaran dikirim', 'Diterima', 'Ditolak', 'Kedaluwarsa'].indexOf(x.status) >= 0, t = hitung(x);
      var h = '<div class="hd"><h1>' + (ada ? 'Penawaran harga' : 'Permintaan penawaran') + '</h1>' + chip(x.status) + '</div>' +
        '<div class="card"><dl class="kv"><dt>No.</dt><dd>' + esc(x.no) + '</dd><dt>Tanggal</dt><dd>' + tgl(x.dibuat) + '</dd>' +
        (x.customerId ? '<dt>ID Customer</dt><dd>' + esc(x.customerId) + '</dd>' : '') +
        (ada && x.berlaku ? '<dt>Berlaku s.d.</dt><dd>' + tgl(x.berlaku) + '</dd>' : '') + '</dl></div>';
      h += '<div class="card"><table class="qt"><thead><tr><th>Item</th><th class="n">' + (ada ? 'Jumlah' : 'Qty') + '</th></tr></thead><tbody>';
      (x.items || []).forEach(function (it, i) {
        var hs = typeof it.harga === 'number';
        var desc = '<b>' + (i + 1) + '. ' + esc(it.tipe) + '</b>' + (it.lainnya ? ' <span class="mut small">(isian sendiri)</span>' : '');
        if (ada) desc += '<br><span class="mut">' + esc(it.qty) + ' × ' + (hs ? rupiah(it.harga) : 'harga belum ada') + '</span>';
        if (ada && it.stok) desc += '<br><span class="stok s-' + esc(it.stok) + '">' + esc(stokLbl(it)) + '</span>';
        if (it.ket) desc += '<br><span class="small c-wait">' + esc(it.ket) + '</span>';
        h += '<tr><td>' + desc + '</td><td class="n">' + (ada ? (hs ? rupiah(it.harga * it.qty) : '–') : esc(it.qty)) + '</td></tr>';
      });
      h += '</tbody>';
      if (ada) h += '<tfoot><tr><td class="n">Subtotal</td><td class="n">' + rupiah(t.sub) + '</td></tr>' +
        '<tr><td class="n">PPN' + (t.pp ? ' ' + String(t.pp).replace('.', ',') + '%' : '') + '</td><td class="n">' + rupiah(t.ppn) + '</td></tr>' +
        '<tr class="tot"><td class="n">Total</td><td class="n">' + rupiah(t.tot) + '</td></tr></tfoot>';
      h += '</table></div>';
      if (st) h += kartuPelanggan(x);
      if (x.catatan) h += '<h2>' + (st && x.uid !== USER.uid ? 'Catatan pelanggan' : 'Catatan Anda') + '</h2><div class="card syarat">' + esc(x.catatan) + '</div>';
      if (ada && x.syarat) h += '<h2>Keterangan / Syarat dan Ketentuan</h2><div class="card syarat">' + esc(x.syarat) + '</div>';
      if (x.status === 'Diajukan') h += '<div class="note">Permintaan sedang diproses STS Surabaya. Penawaran harga akan tampil di halaman ini.</div>' +
        (x.uid === USER.uid ? '<p style="margin-top:12px"><a class="btn sec wide" href="#/penawaran/ubah/' + encodeURIComponent(x.id) + '">Ubah item permintaan</a></p>' : '');
      var bisaIsi = st && ['Diajukan', 'Penawaran dikirim'].indexOf(x.status) >= 0;
      if (bisaIsi) {
        var pg = {}; try { pg = await B.pengaturan(); } catch (e) {}
        var ppn = x.ppnPersen != null ? x.ppnPersen : pg.ppnPersen, syarat = x.syarat != null ? x.syarat : (pg.syarat || '');
        h += '<h2>' + (x.status === 'Diajukan' ? 'Isi harga dan stok' : 'Revisi penawaran') + ' <span class="mut small">(staf)</span></h2><form id="fh" novalidate>' +
          (x.items || []).map(function (it, i) {
            var sk = it.stok || '';
            return '<div class="item hrg" data-i="' + i + '"><b>' + (i + 1) + '. ' + esc(it.tipe) + ' <span class="mut">× ' + esc(it.qty) + '</span></b>' +
              '<div class="row2b"><label>Harga satuan (Rp)<input class="hs" type="number" inputmode="numeric" min="0" value="' + (typeof it.harga === 'number' ? it.harga : '') + '"></label>' +
              '<label>Stok<select class="sk"><option value="">Pilih…</option><option value="ready"' + (sk === 'ready' ? ' selected' : '') + '>Ready stock</option><option value="jakarta"' + (sk === 'jakarta' ? ' selected' : '') + '>Ready Jakarta</option><option value="indent"' + (sk === 'indent' ? ' selected' : '') + '>Indent</option></select></label></div>' +
              '<label class="skq"' + (sk === 'ready' ? '' : ' hidden') + '>Jumlah ready (unit)<input class="sq" type="number" inputmode="numeric" min="0" value="' + (it.stokQty != null ? it.stokQty : '') + '"></label>' +
              '<label>Keterangan item <small>mis. indent 4 minggu</small><input class="kt" maxlength="200" value="' + esc(it.ket || '') + '"></label></div>';
          }).join('') +
          '<div class="row2b"><label>PPN (%)<input name="ppn" type="number" inputmode="decimal" min="0" max="100" step="0.01" value="' + (ppn != null ? ppn : '') + '"></label>' +
          '<label>Berlaku s.d.<input name="berlaku" type="date" value="' + esc(x.berlaku || '') + '"></label></div>' +
          '<label>Keterangan / Syarat dan Ketentuan<textarea name="syarat" maxlength="3000">' + esc(syarat) + '</textarea></label>' +
          '<p class="err" hidden></p><button class="btn wide" type="submit">' + (x.status === 'Diajukan' ? 'Kirim penawaran ke pelanggan' : 'Simpan revisi penawaran') + '</button></form>';
      }
      if (x.status === 'Penawaran dikirim' && x.uid === USER.uid) h += '<div class="row" style="margin-top:14px"><button class="btn red" id="tolak" type="button">Tolak</button><button class="btn" id="terima" type="button">Terima</button></div>';
      h += '<p style="margin-top:22px"><button class="btn red wide" id="hapus" type="button">Hapus ' + (ada ? 'penawaran' : 'permintaan') + ' ini</button></p>';
      view.innerHTML = h;
      $('#hapus').onclick = async function () {
        if (!(await tanya('Hapus ' + x.no + '?\nData dihapus permanen, juga dari STS Surabaya, dan tidak bisa dikembalikan.', 'Hapus'))) return;
        try { await B.hapusPenawaran(x.id); toast(x.no + ' dihapus.'); location.replace('#/penawaran'); }
        catch (er) { toast(er.message); }
      };
      async function jawab(st) {
        if (!(await tanya(st === 'Diterima' ? 'Terima penawaran ' + x.no + '?\nTotal ' + rupiah(t.tot) + '.' : 'Tolak penawaran ' + x.no + '?', st === 'Diterima' ? 'Terima' : 'Tolak'))) return;
        try { await B.jawabPenawaran(x.id, st); toast(st === 'Diterima' ? 'Penawaran diterima. STS Surabaya akan menghubungi Anda.' : 'Penawaran ditolak.'); R.penawaranDetail(no); }
        catch (er) { toast(er.message); }
      }
      if ($('#terima')) { $('#terima').onclick = function () { jawab('Diterima'); }; $('#tolak').onclick = function () { jawab('Ditolak'); }; }
      var fh = $('#fh');
      if (fh) {
        $$('.hrg', fh).forEach(function (d) { $('.sk', d).onchange = function () { $('.skq', d).hidden = this.value !== 'ready'; }; });
        fh.onsubmit = async function (e) {
          e.preventDefault(); errBox(fh);
          var bad = '', items = (x.items || []).map(function (it, i) {
            var d = $$('.hrg', fh)[i], hs = $('.hs', d).value.trim(), sk = $('.sk', d).value, sq = $('.sq', d).value.trim(), kt = $('.kt', d).value.trim();
            var o = { tipe: it.tipe, qty: it.qty, lainnya: !!it.lainnya, harga: hs === '' ? null : Number(hs), stok: sk || null, stokQty: sk === 'ready' && sq !== '' ? Number(sq) : null, ket: kt };
            if (!sk) bad = bad || 'Item ' + (i + 1) + ': pilih status stok.';
            else if (hs === '' && sk !== 'indent') bad = bad || 'Item ' + (i + 1) + ': harga belum diisi.';
            return o;
          });
          var ppn = fh.ppn.value.trim();
          if (ppn === '') bad = bad || 'Isi tarif PPN (%).';
          if (bad) return errBox(fh, bad);
          if (!(await tanya('Kirim penawaran ' + x.no + ' ke pelanggan?', 'Kirim'))) return;
          busy(fh, true);
          try {
            await B.kirimHargaPenawaran(x.id, { items: items, ppnPersen: Number(ppn), berlaku: fh.berlaku.value || null, syarat: fh.syarat.value.trim(), status: 'Penawaran dikirim', oleh: USER.email });
            try { await B.simpanPengaturan({ ppnPersen: Number(ppn), syarat: fh.syarat.value.trim() }); } catch (e2) {}
            toast('Penawaran dikirim ke pelanggan.'); R.penawaranDetail(no);
          } catch (er) { errBox(fh, er.message); busy(fh, false); }
        };
      }
    } catch (e) { gagal(e); }
  };

  // ----- Katalog & user manual -----
  R.katalog = async function () {
    setTop('Katalog & user manual', '#/'); loading();
    try {
      var xs = (await B.katalog()).sort(function (a, b) { return (Number(a.urut) || 999) - (Number(b.urut) || 999) || String(a.judul).localeCompare(String(b.judul)); });
      var grup = {}, urut = [];
      xs.forEach(function (k) { var g = k.kategori || 'Lainnya'; if (!grup[g]) { grup[g] = []; urut.push(g); } grup[g].push(k); });
      var h = '<h1>Katalog &amp; user manual</h1>';
      if (!xs.length) h += '<p class="empty">Belum ada dokumen.</p>';
      else h += '<label class="cari">Cari<input id="q" type="search" autocomplete="off" spellcheck="false" placeholder="Judul, seri, atau jenis dokumen"></label><p class="mut small" id="qn" hidden></p>' +
        (urut.length > 1 ? '<div class="acts"><button class="btn sec sm" type="button" id="buka">Buka semua</button><button class="btn sec sm" type="button" id="tutup">Tutup semua</button></div>' : '');
      urut.forEach(function (g) {
        h += '<details class="cust grp"' + (urut.length === 1 ? ' open' : '') + '><summary><span class="gk">' + esc(g) + '</span> <span class="mut small">' + grup[g].length + ' dokumen</span></summary><div class="cb">' + grup[g].map(function (k) {
          var link = aman(k.link), img = aman(k.gambar);
          return '<div class="card doc" data-q="' + esc([k.judul, k.jenis, k.kategori, k.deskripsi].join(' ').toLowerCase()) + '">' +
            (img ? '<img class="thumb" src="' + esc(img) + '" alt="" loading="lazy">' : '') +
            '<div class="dtx"><div class="hd"><h3>' + esc(k.judul) + '</h3>' + (k.jenis ? chip('', k.jenis) : '') + '</div>' +
            (k.deskripsi ? '<p class="mut small" style="margin:2px 0 0">' + esc(k.deskripsi) + '</p>' : '') +
            (link ? '<a class="btn sec sm" href="' + esc(link) + '" target="_blank" rel="noopener">Buka dokumen</a>' : '') + '</div></div>';
        }).join('') + '</div></details>';
      });
      view.innerHTML = h;
      var semua = function (buka) { $$('.grp').forEach(function (g) { g.open = buka; }); };
      if ($('#buka')) { $('#buka').onclick = function () { semua(true); }; $('#tutup').onclick = function () { semua(false); }; }
      var q = $('#q');
      if (q) q.oninput = function () {
        var t = q.value.trim().toLowerCase(), n = 0;
        $$('.grp').forEach(function (g) {
          var any = false;
          $$('.doc', g).forEach(function (c) { var hit = !t || c.getAttribute('data-q').indexOf(t) >= 0; c.hidden = !hit; if (hit) { any = true; n++; } });
          g.hidden = !any;
          // saat mencari, kategori yang berisi hasil dibuka; saat kotak cari dikosongkan, kembali tertutup
          if (t) g.open = any; else if (urut.length > 1) g.open = false;
        });
        var qn = $('#qn'); qn.hidden = !t; qn.textContent = n ? n + ' dokumen ditemukan.' : 'Tidak ada yang cocok dengan "' + q.value.trim() + '".';
      };
    } catch (e) { gagal(e); }
  };

  // ----- Event & promo -----
  R.event = async function () {
    setTop('Event & promo', '#/'); loading();
    try {
      var hari = ymd(new Date());
      var xs = (await B.promo()).filter(function (k) { var s = ymd(k.sampai); return !s || s >= hari; })
        .sort(function (a, b) { return ymd(a.mulai).localeCompare(ymd(b.mulai)) || String(a.judul).localeCompare(String(b.judul)); });
      var h = '<h1>Event &amp; promo</h1>';
      if (!xs.length) h += '<p class="empty">Belum ada event atau promo.</p>';
      xs.forEach(function (k) {
        var link = aman(k.link), img = aman(k.gambar), m = ymd(k.mulai), s = ymd(k.sampai);
        var wkt = m && s ? (m === s ? tgl(m) : tgl(m) + ' – ' + tgl(s)) : m ? 'Mulai ' + tgl(m) : s ? 's.d. ' + tgl(s) : '';
        h += '<div class="card evt">' + (img ? '<img class="banner" src="' + esc(img) + '" alt="" loading="lazy">' : '') +
          '<div class="hd"><h3>' + esc(k.judul) + '</h3>' + (k.jenis ? chip('', k.jenis) : '') + '</div>' +
          (wkt || k.tempat ? '<dl class="kv">' + (wkt ? '<dt>Waktu</dt><dd>' + wkt + '</dd>' : '') + (k.tempat ? '<dt>Tempat</dt><dd>' + esc(k.tempat) + '</dd>' : '') + '</dl>' : '') +
          (k.isi ? '<p class="syarat" style="margin:8px 0 0">' + esc(k.isi) + '</p>' : '') +
          (link ? '<a class="btn sec sm" href="' + esc(link) + '" target="_blank" rel="noopener">Buka tautan</a>' : '') + '</div>';
      });
      view.innerHTML = h;
    } catch (e) { gagal(e); }
  };

  // ----- Riwayat kunjungan teknisi -----
  function tglWaktu(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?/.exec(String(s || ''));
    if (!m) return esc(s || '–');
    return tgl(s.slice(0, 10)) + (m[4] ? ', ' + m[4] + '.' + m[5] : '');
  }
  // Satu titik di garis waktu kunjungan; detail muncul saat diketuk
  function kartuKunjungan(k, staf) {
    var q = [k.woNo, k.job, k.jobDetail, k.engineer, k.sjr, k.idDetail, staf ? k.customer + ' ' + k.customerId : ''].join(' ').toLowerCase();
    return '<li class="tli" data-q="' + esc(q) + '"><details class="kjg"><summary><span class="tw">' + tglWaktu(k.waktu) + '</span>' +
      '<b class="tj">' + esc(k.jobDetail || k.job || '–') + '</b>' +
      '<span class="mut small">' + esc([k.job, staf ? k.customer : '', k.engineer].filter(Boolean).join(' · ')) + '</span></summary><div class="kd">' +
      (staf ? '<p class="small" style="margin:0 0 4px"><b>' + esc(k.customer || '') + '</b> <span class="mut">(' + esc(k.customerId) + ')</span></p>' : '') +
      '<dl class="kv"><dt>Waktu kunjungan</dt><dd>' + tglWaktu(k.waktu) + '</dd><dt>No. WO</dt><dd>' + esc(k.woNo || '–') + '</dd>' +
      '<dt>Engineer</dt><dd>' + esc(k.engineer || '–') + '</dd>' + (k.teknisi ? '<dt>Teknisi (input)</dt><dd>' + esc(k.teknisi) + '</dd>' : '') +
      (k.sales ? '<dt>Sales</dt><dd>' + esc(k.sales) + '</dd>' : '') + (k.sjr ? '<dt>SJR reference</dt><dd>' + esc(k.sjr) + '</dd>' : '') +
      (k.cp || k.phone ? '<dt>Kontak</dt><dd>' + esc([k.cp, k.phone].filter(Boolean).join(' · ')) + '</dd>' : '') +
      (k.type ? '<dt>Tipe</dt><dd>' + esc(k.type) + '</dd>' : '') + (k.alamat ? '<dt>Alamat</dt><dd>' + esc(k.alamat) + '</dd>' : '') +
      '<dt>ID detail</dt><dd class="mut">' + esc(k.idDetail || k.id) + '</dd></dl></div></details></li>';
  }
  function garisWaktu(ks, staf) { return '<ol class="tlk">' + ks.map(function (k) { return kartuKunjungan(k, staf); }).join('') + '</ol>'; }
  function urutKunjungan(xs) { return xs.sort(function (a, b) { return String(b.waktu).localeCompare(String(a.waktu)); }); }
  function pasangSaringKunjungan(inp, daftarSaran, info) {
    function saring() {
      var t = inp.value.trim().toLowerCase(), n = 0;
      $$('li.tli').forEach(function (c) { var hit = !t || c.dataset.q.indexOf(t) >= 0; c.hidden = !hit; if (hit) n++; });
      if (info) { info.hidden = !t; info.textContent = n ? n + ' kunjungan.' : 'Tidak ada yang cocok dengan "' + inp.value.trim() + '".'; }
    }
    inp.addEventListener('input', saring);
    saran(inp, function (t) { return cocokkan(daftarSaran, t, function (o) { return [o.t]; }); }, function (o) { inp.value = o.t; saring(); inp.blur(); });
  }
  function saranKunjungan(xs) {
    var sudah = {}, out = [];
    xs.forEach(function (k) {
      [[k.woNo, 'No. WO'], [k.job, 'Jenis pekerjaan'], [k.engineer, 'Engineer']].forEach(function (p) {
        if (p[0] && !sudah[p[0]]) { sudah[p[0]] = 1; out.push({ t: p[0], s: p[1] }); }
      });
    });
    return out;
  }

  R.kunjungan = async function () {
    setTop('Riwayat kunjungan teknisi', '#/'); loading();
    try {
      if (await staf()) return await R.kunjunganStaf();
      var cs = await B.customersSaya(), h = '<h1>Riwayat kunjungan teknisi</h1>';
      if (!cs.length) {
        view.innerHTML = h + '<div class="note warn">Hubungkan ID Customer di menu Riwayat pembelian untuk melihat riwayat kunjungan teknisi STS Surabaya ke lokasi Anda.</div><p style="margin-top:12px"><a class="btn sec" href="#/riwayat">Buka Riwayat pembelian</a></p>';
        return;
      }
      var semua = [], isi = '';
      for (var i = 0; i < cs.length; i++) {
        var ks = urutKunjungan(await B.kunjungan(cs[i].id)); semua = semua.concat(ks);
        isi += '<h2>' + esc(cs[i].nama || cs[i].id) + ' <span class="mut small">(' + esc(cs[i].id) + ')</span></h2>' +
          (ks.length ? garisWaktu(ks, false) : '<p class="mut">Belum ada data kunjungan.</p>');
      }
      if (semua.length) h += '<label class="cari">Cari<input id="q" type="search" autocomplete="off" spellcheck="false" placeholder="No. WO, jenis pekerjaan, engineer"></label><p class="mut small" id="qn" hidden></p><p class="mut small">Ketuk kunjungan untuk melihat detail.</p>';
      view.innerHTML = h + isi;
      if ($('#q')) pasangSaringKunjungan($('#q'), saranKunjungan(semua), $('#qn'));
    } catch (e) { gagal(e); }
  };

  R.kunjunganStaf = async function () {
    var r = await B.ringkasanKunjungan();
    var h = '<h1>Riwayat kunjungan teknisi</h1><p class="mut small">Mode staf: semua customer.</p>';
    if (!r) { view.innerHTML = h + '<div class="note warn">Data kunjungan belum tersedia. Jalankan sinkronKunjungan di Apps Script spreadsheet WORK ORDER.</div>'; return; }
    var daftar = r.daftar || [];
    h += '<form id="f" class="cariS" novalidate><label>Cari<input name="q" type="search" autocomplete="off" spellcheck="false" placeholder="Nama customer, No. WO, SJR"></label><button class="btn sec" type="submit">Cari</button></form><div id="hasil"></div>' +
      '<details class="cust" id="terbaru" open><summary><span class="cn"><b>Kunjungan terbaru</b><span class="mut small">' + (r.terbaru || []).length + ' terakhir dari ' + (r.jumlah || 0) + ' kunjungan</span></span></summary><div class="cb">' +
      garisWaktu(urutKunjungan(r.terbaru || []), true) + '</div></details>' +
      '<h2>Semua customer <span class="mut small">(' + daftar.length + ')</span></h2><p class="mut small" id="sn" hidden></p>' +
      daftar.map(function (c) {
        return '<details class="cust kc" data-id="' + esc(c.id) + '" data-q="' + esc((c.id + ' ' + (c.nama || '')).toLowerCase()) + '"><summary><span class="cn"><b>' + esc(c.nama || c.id) + '</b><span class="mut small">' + esc(c.id) + ' · ' + c.n + ' kunjungan · terakhir ' + tglWaktu(c.akhir) + '</span></span></summary><div class="cb"></div></details>';
      }).join('');
    view.innerHTML = h;
    $$('details.kc').forEach(function (d) {
      d.addEventListener('toggle', async function () {
        if (!d.open || d.dataset.ok) return;
        var cb = $('.cb', d); cb.innerHTML = '<p class="mut small">Memuat…</p>';
        try { var ks = urutKunjungan(await B.kunjunganCustomer(d.dataset.id)); cb.innerHTML = ks.length ? garisWaktu(ks, false) : '<p class="mut">Belum ada data.</p>'; d.dataset.ok = '1'; }
        catch (er) { cb.innerHTML = '<div class="note warn">' + esc(er.message) + '</div>'; }
      });
    });
    var f = $('#f'), box = $('#hasil');
    function saring() {
      var t = f.q.value.trim().toLowerCase(), n = 0;
      $$('details.kc').forEach(function (d) { var hit = !t || d.dataset.q.indexOf(t) >= 0; d.hidden = !hit; if (hit) n++; });
      $('#terbaru').hidden = !!t;
      var sn = $('#sn'); sn.hidden = !t; sn.textContent = n + ' customer cocok.';
      if (!t) box.innerHTML = '';
    }
    f.q.addEventListener('input', saring);
    var wo = saranKunjungan(r.terbaru || []).filter(function (o) { return o.s === 'No. WO'; });
    saran(f.q, function (t) {
      return cocokkan(daftar, t, function (o) { return [o.nama || '', o.id]; }, 6).map(function (o) { return { jenis: 'c', t: o.nama || o.id, s: 'Customer · ' + o.id + ' · ' + o.n + ' kunjungan', v: o.id }; })
        .concat(cocokkan(wo, t, function (o) { return [o.t]; }, 3).map(function (o) { return { jenis: 'w', t: o.t, s: 'No. WO', v: o.t }; }));
    }, function (o) {
      if (o.jenis === 'c') {
        f.q.value = o.t; saring();
        var d = $$('details.kc').filter(function (x) { return x.dataset.id === o.v; })[0];
        $$('details.kc').forEach(function (x) { x.hidden = x !== d; });
        if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); }
      } else { f.q.value = o.v; f.onsubmit(new Event('submit')); }
    });
    f.onsubmit = async function (e) {
      e.preventDefault();
      var t = f.q.value.trim(); if (!t) return;
      f.q.blur(); box.innerHTML = '<p class="mut">Mencari…</p>';
      try {
        var ks = urutKunjungan(await B.cariKunjungan(t));
        if (ks.length) { $$('details.kc').forEach(function (x) { x.hidden = true; }); $('#terbaru').hidden = true; $('#sn').hidden = true; }
        box.innerHTML = ks.length ? '<p class="mut small">' + ks.length + ' kunjungan ditemukan.</p>' + garisWaktu(ks, true) : (($$('details.kc:not([hidden])').length) ? '' : '<p class="mut small">Tidak ada yang cocok dengan "' + esc(t) + '".</p>');
      } catch (er) { box.innerHTML = '<div class="note warn">' + esc(er.message) + '</div>'; }
    };
  };

  // ----- Request kunjungan (calon pelanggan tanpa ID Customer) -----
  var REQ_ST = ['Diajukan', 'Dihubungi', 'Dijadwalkan', 'Selesai', 'Dibatalkan'];
  var REQ_LBL = { 'Diajukan': 'Menunggu dihubungi', 'Dihubungi': 'Sudah dihubungi', 'Dijadwalkan': 'Kunjungan dijadwalkan', 'Selesai': 'Selesai', 'Dibatalkan': 'Dibatalkan' };
  ST_CLS['Dihubungi'] = 'c-wait'; ST_CLS['Dijadwalkan'] = 'c-ok';
  var SBY = [-7.2575, 112.7521];
  function petaLink(x) { return x.lat != null && x.lng != null ? 'https://www.google.com/maps?q=' + x.lat + ',' + x.lng : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(x.alamat || ''); }
  var LEAFLET = null;
  function muatLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (LEAFLET) return LEAFLET;
    // file lokal (dibundel saat build aplikasi), lalu CDN sebagai cadangan
    function coba(base) {
      return new Promise(function (res, rej) {
        var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = base + 'leaflet.css'; document.head.appendChild(css);
        var js = document.createElement('script'); js.src = base + 'leaflet.js';
        js.onload = function () { window.L ? res(window.L) : rej(); }; js.onerror = function () { css.remove(); js.remove(); rej(); };
        document.head.appendChild(js);
      });
    }
    LEAFLET = coba('vendor/leaflet/').catch(function () { return coba('https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/'); })
      .catch(function () { LEAFLET = null; throw new Error('Peta tidak bisa dimuat. Periksa koneksi internet.'); });
    return LEAFLET;
  }
  function kartuReq(x, staf) {
    return '<div class="card req" data-no="' + esc(x.no) + '"><div class="hd"><h3>' + esc(x.perusahaan) + '</h3>' + chip(x.status, REQ_LBL[x.status] || x.status) + '</div>' +
      '<dl class="kv"><dt>No.</dt><dd>' + esc(x.no) + '</dd><dt>Diajukan</dt><dd>' + tglJam(x.dibuat) + '</dd><dt>Contact person</dt><dd>' + esc(x.cp) + '</dd><dt>No. WA</dt><dd>' + esc(x.wa) + '</dd>' +
      '<dt>Alamat</dt><dd>' + esc(x.alamat) + '</dd>' + (x.keperluan ? '<dt>Keperluan</dt><dd>' + esc(x.keperluan) + '</dd>' : '') +
      (staf ? '<dt>Akun</dt><dd>' + esc(x.email) + (x.nama ? ' (' + esc(x.nama) + ')' : '') + '</dd>' : '') +
      (x.catatan ? '<dt>Catatan STS</dt><dd>' + esc(x.catatan) + '</dd>' : '') + '</dl>' +
      '<a class="btn sec sm" href="' + petaLink(x) + '" target="_blank" rel="noopener">Lihat lokasi di peta</a>' +
      (staf ? '<form class="rs" novalidate><div class="row2b"><label>Status<select name="status">' + REQ_ST.map(function (s) { return '<option value="' + s + '"' + (s === x.status ? ' selected' : '') + '>' + esc(REQ_LBL[s]) + '</option>'; }).join('') + '</select></label>' +
        '<label>Catatan<input name="catatan" maxlength="300" value="' + esc(x.catatan || '') + '"></label></div><button class="btn sm" type="submit">Simpan status</button></form>' : '') +
      '</div>';
  }
  R.reqKunjungan = async function () {
    setTop('Request kunjungan', '#/'); loading();
    try {
      var st = await staf();
      if (st) {
        var xs = await B.semuaRequestKunjungan();
        view.innerHTML = '<h1>Request kunjungan</h1><p class="mut small">Mode staf: semua request dari calon pelanggan.</p>' +
          (xs.length ? xs.map(function (x) { return kartuReq(x, true); }).join('') : '<p class="empty">Belum ada request kunjungan.</p>');
        $$('.card.req').forEach(function (c) {
          var f = $('form.rs', c);
          f.onsubmit = async function (e) {
            e.preventDefault(); busy(f, true);
            try { await B.statusRequestKunjungan(c.dataset.no, f.status.value, f.catatan.value.trim()); toast('Status disimpan.'); R.reqKunjungan(); }
            catch (er) { toast(er.message); busy(f, false); }
          };
        });
        return;
      }
      var cs = await B.customersSaya(), saya = await B.requestKunjunganSaya(), p = await profil();
      var h = '<h1>Request kunjungan</h1>';
      if (cs.length) {
        view.innerHTML = h + '<div class="note">Akun Anda sudah terhubung dengan ID Customer. Untuk kunjungan teknisi, silakan hubungi sales STS Surabaya.</div>' +
          (saya.length ? '<h2>Request sebelumnya</h2>' + saya.map(function (x) { return kartuReq(x, false); }).join('') : '');
        return;
      }
      h += '<p class="lead">Kami siap membantu memaksimalkan sistem automasi Anda.</p>' +
        '<form id="f" novalidate>' +
        '<label>Nama perusahaan<input name="perusahaan" maxlength="120" autocomplete="organization" value="' + esc(p.perusahaan || '') + '"></label>' +
        '<label>No. WhatsApp<input name="wa" type="tel" inputmode="tel" maxlength="30" autocomplete="tel" value="' + esc(p.hp || '') + '"></label>' +
        '<label>Contact person<input name="cp" maxlength="100" autocomplete="name" value="' + esc(p.nama || '') + '"></label>' +
        '<label>Keperluan <small>(boleh dikosongkan) mis. survey inverter, troubleshooting mesin</small><textarea name="keperluan" maxlength="1000" style="min-height:70px"></textarea></label>' +
        '<div class="petaL"><b>Alamat lokasi</b><span class="mut small">Ketuk peta atau geser penanda ke lokasi Anda.</span></div>' +
        '<div class="cariP"><input id="qa" type="search" placeholder="Cari alamat / nama tempat" autocomplete="off"><button class="btn sec" type="button" id="cariA">Cari</button></div>' +
        '<div class="hasilA" id="hasilA" hidden></div>' +
        '<div id="peta" class="peta"><p class="mut small" style="padding:12px">Memuat peta…</p></div>' +
        '<button class="btn sec" type="button" id="lokasiSaya">Gunakan lokasi saya saat ini</button>' +
        '<label>Alamat lengkap <small>terisi dari peta, bisa diperbaiki</small><textarea name="alamat" maxlength="500" style="min-height:70px"></textarea></label>' +
        '<p class="err" hidden></p><button class="btn wide" type="submit">Kirim request kunjungan</button></form>';
      if (saya.length) h += '<h2>Request saya</h2>' + saya.map(function (x) { return kartuReq(x, false); }).join('');
      view.innerHTML = h;
      var f = $('#f'), titik = null, ubahManual = false, mk = null, map = null;
      f.alamat.addEventListener('input', function () { ubahManual = !!f.alamat.value.trim(); });
      async function isiAlamat(lat, lng) {
        if (ubahManual) return;
        try {
          var r = await fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=id&lat=' + lat + '&lon=' + lng);
          var j = await r.json();
          if (!ubahManual && j && j.display_name) f.alamat.value = j.display_name;
        } catch (e) {}
      }
      function pasang(lat, lng, zoom) {
        titik = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
        if (map) {
          if (!mk) { mk = L.marker([lat, lng], { draggable: true }).addTo(map); mk.on('dragend', function () { var q = mk.getLatLng(); pasang(q.lat, q.lng); }); }
          else mk.setLatLng([lat, lng]);
          if (zoom) map.setView([lat, lng], zoom);
        }
        isiAlamat(titik.lat, titik.lng);
      }
      try {
        var L = await muatLeaflet();
        $('#peta').innerHTML = '';
        map = L.map('peta', { zoomControl: true }).setView(SBY, 12);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
        map.on('click', function (e) { pasang(e.latlng.lat, e.latlng.lng); });
        window.L = L;
      } catch (er) { $('#peta').innerHTML = '<p class="note warn" style="margin:0">' + esc(er.message) + ' Alamat tetap bisa diketik manual.</p>'; }
      $('#lokasiSaya').onclick = function () {
        if (!navigator.geolocation) return toast('Lokasi tidak tersedia di perangkat ini.');
        toast('Mencari lokasi…');
        navigator.geolocation.getCurrentPosition(function (pos) { ubahManual = false; pasang(pos.coords.latitude, pos.coords.longitude, 17); },
          function () { toast('Lokasi tidak bisa dibaca. Izinkan akses lokasi atau pilih di peta.'); }, { enableHighAccuracy: true, timeout: 15000 });
      };
      async function cariAlamat() {
        var q = $('#qa').value.trim(), box = $('#hasilA'); if (!q) return;
        box.hidden = false; box.innerHTML = '<p class="mut small">Mencari…</p>';
        try {
          var r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&accept-language=id&countrycodes=id&limit=5&q=' + encodeURIComponent(q));
          var j = await r.json();
          box.innerHTML = j.length ? j.map(function (o, i) { return '<button type="button" data-i="' + i + '">' + esc(o.display_name) + '</button>'; }).join('') : '<p class="mut small">Alamat tidak ditemukan. Coba kata lain atau ketuk langsung di peta.</p>';
          box.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; var o = j[b.dataset.i]; box.hidden = true; ubahManual = false; f.alamat.value = o.display_name; ubahManual = true; pasang(+o.lat, +o.lon, 17); };
        } catch (e) { box.innerHTML = '<p class="mut small">Pencarian alamat gagal. Ketuk langsung di peta.</p>'; }
      }
      $('#cariA').onclick = cariAlamat;
      $('#qa').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); cariAlamat(); } });
      f.onsubmit = async function (e) {
        e.preventDefault(); errBox(f);
        var d = { perusahaan: f.perusahaan.value.trim(), wa: f.wa.value.trim(), cp: f.cp.value.trim(), alamat: f.alamat.value.trim(), keperluan: f.keperluan.value.trim() };
        if (!d.perusahaan || !d.wa || !d.cp) return errBox(f, 'Nama perusahaan, No. WhatsApp, dan contact person wajib diisi.');
        if (!d.alamat) return errBox(f, 'Pilih lokasi di peta atau isi alamat lengkap.');
        if (titik) { d.lat = titik.lat; d.lng = titik.lng; }
        d.no = nomor('KJG'); d.nama = p.nama || '';
        busy(f, true);
        try { await B.buatRequestKunjungan(d); toast('Request kunjungan terkirim. STS Surabaya akan menghubungi Anda melalui WhatsApp.'); R.reqKunjungan(); }
        catch (er) { errBox(f, er.message); busy(f, false); }
      };
    } catch (e) { gagal(e); }
  };

  // ----- Persetujuan ID customer (pemilik) -----
  R.persetujuan = async function () {
    setTop('Persetujuan ID customer', '#/'); loading();
    try {
      if ((await staf()) !== 'pemilik') { view.innerHTML = '<p class="empty">Menu ini khusus pemilik.</p>'; return; }
      var xs = await B.aksesMenunggu();
      var h = '<h1>Persetujuan ID customer</h1><p class="mut small">Permintaan muncul bila pelanggan memasukkan ID Customer yang sudah terhubung ke akun lain. Bila disetujui, akun tersebut ikut melihat riwayat pembelian ID itu.</p>';
      if (!xs.length) h += '<p class="empty">Tidak ada permintaan yang menunggu.</p>';
      xs.forEach(function (x, i) {
        h += '<div class="card akses" data-i="' + i + '"><div class="hd"><h3>' + esc(x.customerId) + '</h3><span class="mut small">' + tglJam(x.dibuat) + '</span></div>' +
          '<dl class="kv"><dt>Customer</dt><dd>' + esc(x.namaCustomer || '–') + '</dd>' +
          '<dt>Akun utama</dt><dd>' + esc(x.ownerEmail || 'belum ada') + (x.jumlahAnggota > 1 ? ' <span class="mut">(+' + (x.jumlahAnggota - 1) + ' akun lain)</span>' : '') + '</dd>' +
          '<dt>Peminta</dt><dd>' + esc(x.email) + '</dd><dt>Nama</dt><dd>' + esc(x.nama || '–') + '</dd><dt>Perusahaan</dt><dd>' + esc(x.perusahaan || '–') + '</dd></dl>' +
          '<div class="row" style="margin-top:10px"><button class="btn red tolak" type="button">Tolak</button><button class="btn setuju" type="button">Setujui</button></div></div>';
      });
      view.innerHTML = h;
      $$('.card.akses').forEach(function (c) {
        var x = xs[c.dataset.i];
        async function putus(ok) {
          if (!(await tanya((ok ? 'Setujui ' : 'Tolak ') + x.email + ' untuk ID ' + x.customerId + '?' + (ok ? '\nAkun ini akan melihat riwayat pembelian ' + (x.namaCustomer || x.customerId) + '.' : ''), ok ? 'Setujui' : 'Tolak'))) return;
          busy(c, true);
          try { await B.putuskanAkses(x, ok); toast(ok ? 'Disetujui.' : 'Ditolak.'); R.persetujuan(); } catch (er) { toast(er.message); busy(c, false); }
        }
        $('.setuju', c).onclick = function () { putus(true); };
        $('.tolak', c).onclick = function () { putus(false); };
      });
    } catch (e) { gagal(e); }
  };

  // ----- Pengaturan staf (pemilik) -----
  var PERAN = { pemilik: 'Pemilik (semua akses + pengaturan)', sales: 'Sales (riwayat sesuai kode marketing)', repair: 'Repair (semua riwayat, perbaikan)' };
  function pilihKode(kodes, aktif, nama) {
    var lain = aktif.filter(function (k) { return !kodes.some(function (x) { return x.kode === k; }); });
    return '<div class="kodes">' + kodes.map(function (k) {
      return '<label class="kd"><input type="checkbox" name="' + nama + '" value="' + esc(k.kode) + '"' + (aktif.indexOf(k.kode) >= 0 ? ' checked' : '') + '><span>' + esc(k.kode) + ' <small>(' + k.n + ')</small></span></label>';
    }).join('') + '</div><label>Kode lain <small>pisahkan dengan koma</small><input class="kl" value="' + esc(lain.join(', ')) + '" autocapitalize="characters" spellcheck="false"></label>';
  }
  function bacaKode(el, nama) {
    var out = $$('input[name="' + nama + '"]:checked', el).map(function (c) { return c.value; });
    String($('.kl', el).value || '').split(/[,\s]+/).forEach(function (k) { k = k.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (k && out.indexOf(k) < 0) out.push(k); });
    return out;
  }
  R.pengaturan = async function () {
    setTop('Pengaturan staf', '#/'); loading();
    try {
      if ((await staf()) !== 'pemilik') { view.innerHTML = '<p class="empty">Menu ini khusus pemilik.</p>'; return; }
      var xs = await B.daftarStaf(), kodes = []; try { kodes = await B.kodeMarketing(); } catch (e) {}
      xs.sort(function (a, b) { return String(a.role).localeCompare(String(b.role)) || String(a.email).localeCompare(String(b.email)); });
      var opsi = function (r) { return Object.keys(PERAN).map(function (k) { return '<option value="' + k + '"' + (k === r ? ' selected' : '') + '>' + esc(PERAN[k]) + '</option>'; }).join(''); };
      var h = '<h1>Pengaturan staf</h1><p class="mut small">Sales hanya melihat riwayat pembelian dengan kode MARKETING (sheet PJ LS) yang dicentang. Pemilik dan repair melihat semua.' +
        (kodes.length ? '' : ' Daftar kode muncul setelah sinkronSekarang dijalankan.') + '</p>';
      xs.forEach(function (x) {
        var aku = x.id === USER.uid;
        h += '<form class="card stf" data-uid="' + esc(x.id) + '" novalidate><div class="hd"><h3>' + esc(x.email || x.id) + '</h3>' + (aku ? chip('', 'Anda') : '') + '</div>' +
          (x.nama ? '<p class="mut small" style="margin:0 0 6px">' + esc(x.nama) + '</p>' : '') +
          '<label>Peran<select name="role"' + (aku ? ' disabled' : '') + '>' + opsi(x.role) + '</select></label>' +
          '<div class="kwrap"' + (x.role === 'sales' ? '' : ' hidden') + '><b class="small">Kode marketing</b>' + pilihKode(kodes, x.kode || [], 'k_' + x.id) + '</div>' +
          '<p class="err" hidden></p><div class="row"><button class="btn" type="submit">Simpan</button>' + (aku ? '' : '<button class="btn red hps" type="button">Hapus staf</button>') + '</div></form>';
      });
      h += '<h2>Tambah staf</h2><form id="fa" class="card" novalidate><p class="mut small" style="margin:0">Orang tersebut harus sudah daftar dan verifikasi email di aplikasi.</p>' +
        '<label>Email akun<input name="email" type="email" inputmode="email" autocomplete="off"></label>' +
        '<label>Peran<select name="role">' + opsi('sales') + '</select></label>' +
        '<div class="kwrap"><b class="small">Kode marketing</b>' + pilihKode(kodes, [], 'k_baru') + '</div>' +
        '<p class="err" hidden></p><button class="btn" type="submit">Tambah</button></form>';
      view.innerHTML = h;
      $$('form.stf, #fa').forEach(function (f) {
        f.role.onchange = function () { $('.kwrap', f).hidden = f.role.value !== 'sales'; };
      });
      $$('form.stf').forEach(function (f) {
        var uid = f.dataset.uid, x = xs.filter(function (s) { return s.id === uid; })[0];
        f.onsubmit = async function (e) {
          e.preventDefault(); errBox(f);
          var role = f.role.value, kode = role === 'sales' ? bacaKode(f, 'k_' + uid) : [];
          if (role === 'sales' && !kode.length) return errBox(f, 'Pilih minimal satu kode marketing untuk sales.');
          busy(f, true);
          try { await B.simpanStaf(uid, { role: role, kode: kode, email: x.email || '', nama: x.nama || '' }); toast('Disimpan.'); }
          catch (er) { errBox(f, er.message); }
          busy(f, false); if (uid === USER.uid) f.role.disabled = true;
        };
        var hp = $('.hps', f);
        if (hp) hp.onclick = async function () {
          if (!(await tanya('Hapus ' + (x.email || uid) + ' dari daftar staf?\nAkun tetap ada sebagai akun pelanggan biasa.', 'Hapus'))) return;
          try { await B.hapusStaf(uid); toast('Staf dihapus.'); R.pengaturan(); } catch (er) { errBox(f, er.message); }
        };
      });
      var fa = $('#fa');
      fa.onsubmit = async function (e) {
        e.preventDefault(); errBox(fa);
        var role = fa.role.value, kode = role === 'sales' ? bacaKode(fa, 'k_baru') : [];
        if (!fa.email.value.trim()) return errBox(fa, 'Isi email akun.');
        if (role === 'sales' && !kode.length) return errBox(fa, 'Pilih minimal satu kode marketing untuk sales.');
        busy(fa, true);
        try {
          var a = await B.cariAkun(fa.email.value);
          if (!a) { errBox(fa, 'Email belum terdaftar di aplikasi. Minta orang tersebut daftar terlebih dahulu.'); busy(fa, false); return; }
          await B.simpanStaf(a.uid, { role: role, kode: kode, email: a.email, nama: a.nama || '' });
          toast(a.email + ' ditambahkan sebagai ' + role + '.'); R.pengaturan();
        } catch (er) { errBox(fa, er.message); busy(fa, false); }
      };
    } catch (e) { gagal(e); }
  };

  // ----- Tentang -----
  R.tentang = async function () {
    setTop('Tentang', '#/');
    var versi = 'Versi web';
    try {
      var A = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
      if (A && A.getInfo) { var i = await A.getInfo(); versi = 'Versi ' + i.version + ' (build ' + i.build + ')'; }
    } catch (e) {}
    var peta = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Jl. Dukuh Kupang XX No. 52 Surabaya 60225');
    view.innerHTML = '<div class="about"><img src="img/sts_surabaya.svg" alt="STS Surabaya" class="alogo" onerror="this.remove()">' +
      '<h1>STS Surabaya</h1><p class="sub">Authorized Distributor LS Electric Indonesia</p></div>' +
      '<div class="card"><h3>Lini produk</h3><ul class="prod"><li>Inverter (AC Drive)</li><li>PLC</li><li>AC Servo System</li><li>Soft Starter</li></ul></div>' +
      '<div class="card"><h3>Alamat kantor</h3><p style="margin:4px 0 0">' + esc(ALAMAT) + '</p>' +
      '<a class="btn sec sm" href="' + peta + '" target="_blank" rel="noopener">Lihat di peta</a></div>' +
      '<div class="card"><h3>Aplikasi STS Surabaya</h3><p class="small" style="margin:4px 0 6px">Simulator keypad inverter, riwayat pembelian, request perbaikan, permintaan penawaran, katalog dan user manual, serta informasi event.</p>' +
      '<dl class="kv"><dt>Versi aplikasi</dt><dd id="ver">' + esc(versi) + '</dd></dl></div>' +
      '<p class="foot">Simulator dari STS Surabaya, bukan perangkat lunak resmi LS Electric.<br>LS Electric adalah merek dagang milik LS Electric Co., Ltd.</p>';
  };

  // ----- Akun -----
  R.akun = async function () {
    setTop('Akun', '#/'); loading();
    try {
      PROFIL = null; // selalu baca ulang dari server di halaman ini
      var p = await profil(), kosong = !p.nama && !p.perusahaan && !p.hp;
      view.innerHTML = '<h1>Akun</h1><p class="mut">' + esc(USER.email) + '</p>' +
        (kosong ? '<div class="note warn">Profil di server untuk akun ini kosong' + (p.email ? '' : ' (dokumen profil tidak ditemukan)') + '. ID akun: <b>' + esc(USER.uid) + '</b></div>' : '') +
        '<form id="f" novalidate>' +
        '<label>Nama<input name="nama" maxlength="100" value="' + esc(p.nama) + '"></label>' +
        '<label>Perusahaan<input name="perusahaan" maxlength="120" value="' + esc(p.perusahaan) + '"></label>' +
        '<label>No. HP / WhatsApp<input name="hp" type="tel" maxlength="30" value="' + esc(p.hp) + '"></label>' +
        '<p class="err" hidden></p><button class="btn" type="submit">Simpan profil</button></form>' +
        '<h2>Keamanan</h2><div class="row" style="flex-direction:column">' +
        '<button class="btn sec" id="pw" type="button">Kirim link ganti password ke email</button>' +
        '<button class="btn sec" id="out" type="button">Keluar</button></div>' +
        '<p class="mut small" style="margin-top:14px">ID akun: ' + esc(USER.uid) + '</p>' +
        '<h2>Hapus akun</h2><p class="mut small">Akun dan profil Anda dihapus. Riwayat pembelian tetap tersimpan di STS Surabaya dan bisa dihubungkan lagi dengan akun baru.</p>' +
        '<form id="fd" novalidate><label>Password<input name="pass" type="password" autocomplete="current-password"></label><p class="err" hidden></p><button class="btn red" type="submit">Hapus akun saya</button></form>';
      var f = $('#f');
      f.onsubmit = async function (e) {
        e.preventDefault(); errBox(f); busy(f, true);
        try { PROFIL = { nama: f.nama.value.trim(), perusahaan: f.perusahaan.value.trim(), hp: f.hp.value.trim() }; await B.simpanProfil(PROFIL); toast('Profil disimpan.'); }
        catch (er) { errBox(f, er.message); }
        busy(f, false);
      };
      $('#pw').onclick = async function () { try { await B.lupa(USER.email); toast('Link ganti password dikirim ke ' + USER.email + '.'); } catch (er) { toast(er.message); } };
      $('#out').onclick = async function () { await lepasNotifikasi(); await B.keluar(); PROFIL = null; go('#/'); };
      var fd = $('#fd');
      fd.onsubmit = async function (e) {
        e.preventDefault(); errBox(fd);
        if (!fd.pass.value) return errBox(fd, 'Masukkan password untuk konfirmasi.');
        if (!(await tanya('Hapus akun ' + USER.email + '? Tindakan ini tidak bisa dibatalkan.', 'Hapus'))) return;
        busy(fd, true);
        try { await lepasNotifikasi(); await B.hapusAkun(fd.pass.value); PROFIL = null; toast('Akun dihapus.'); go('#/'); }
        catch (er) { errBox(fd, er.message); busy(fd, false); }
      };
    } catch (e) { gagal(e); }
  };

  // ---------- notifikasi (hanya di aplikasi Android) ----------
  var PUSH = { siap: false, token: null, uid: null };
  function pluginPush() {
    var C = window.Capacitor;
    return C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.PushNotifications;
  }
  async function aktifkanNotifikasi() {
    var P = pluginPush();
    if (!P || !USER || !USER.emailVerified || PUSH.uid === USER.uid) return;
    PUSH.uid = USER.uid;
    try {
      if (!PUSH.siap) {
        PUSH.siap = true;
        P.addListener('registration', function (t) {
          PUSH.token = t.value;
          if (USER) B.simpanToken(t.value).catch(function () {});
        });
        P.addListener('registrationError', function () {});
        // notifikasi saat aplikasi terbuka: tampilkan sebagai toast
        P.addListener('pushNotificationReceived', function (n) { toast((n.title ? n.title + ': ' : '') + (n.body || '')); });
        // notifikasi diketuk: buka halaman terkait
        P.addListener('pushNotificationActionPerformed', function (a) {
          var link = a && a.notification && a.notification.data && a.notification.data.link;
          if (link && /^#\//.test(link)) location.hash = link;
        });
        try { await P.createChannel({ id: 'sts', name: 'STS Surabaya', description: 'Status perbaikan, penawaran, dan permintaan', importance: 4, visibility: 1 }); } catch (e) {}
      }
      var izin = await P.checkPermissions();
      if (izin.receive === 'prompt' || izin.receive === 'prompt-with-rationale') izin = await P.requestPermissions();
      if (izin.receive !== 'granted') { PUSH.uid = null; return; }
      await P.register();
    } catch (e) { PUSH.uid = null; }
  }
  async function lepasNotifikasi() {
    var t = PUSH.token; PUSH.uid = null;
    if (t) { try { await B.hapusToken(t); } catch (e) {} }
  }

  // ---------- router ----------
  var PERLU_LOGIN = { 'request-kunjungan': 1, kunjungan: 1, riwayat: 1, perbaikan: 1, penawaran: 1, akun: 1, pengaturan: 1, persetujuan: 1 };
  function route() {
    if (!READY) return;
    var h = location.hash.replace(/^#\/?/, ''), q = '';
    var qi = h.indexOf('?'); if (qi >= 0) { q = h.slice(qi + 1); h = h.slice(0, qi); }
    var parts = h.split('/').map(decodeURIComponent), p0 = parts[0] || '';
    var next = (/(?:^|&)next=([^&]*)/.exec(q) || [])[1];
    next = next ? decodeURIComponent(next) : '';
    window.scrollTo(0, 0);
    if (PERLU_LOGIN[p0]) {
      if (!USER) return R.masuk('#/' + h);
      if (!USER.emailVerified && p0 !== 'akun') return R.verifikasi();
    }
    if ((p0 === 'masuk' || p0 === 'daftar') && USER) return go(next || '#/');
    if (USER && USER.emailVerified && !ID_AWAL_CEK) hubungkanIdAwal();
    if (USER && USER.emailVerified) aktifkanNotifikasi();
    switch (p0) {
      case 'masuk': return R.masuk(next);
      case 'daftar': return R.daftar(next);
      case 'lupa': return R.lupa();
      case 'riwayat': return R.riwayat();
      case 'perbaikan': return parts[1] === 'baru' ? R.perbaikanBaru() : parts[1] ? R.perbaikanDetail(parts[1]) : R.perbaikan();
      case 'penawaran': return parts[1] === 'baru' ? R.penawaranBaru() : parts[1] === 'ubah' && parts[2] ? R.penawaranBaru(parts[2]) : parts[1] ? R.penawaranDetail(parts[1]) : R.penawaran();
      case 'akun': return R.akun();
      case 'katalog': return R.katalog();
      case 'event': return R.event();
      case 'tentang': return R.tentang();
      case 'pengaturan': return R.pengaturan();
      case 'persetujuan': return R.persetujuan();
      case 'kunjungan': return R.kunjungan();
      case 'request-kunjungan': return R.reqKunjungan();
      default: return R.home();
    }
  }
  window.addEventListener('hashchange', route);
  if (B.mode === 'uji') $('#uji').hidden = false;
  B.onAuth(function (u) {
    var was = USER && USER.uid;
    USER = u;
    if ((was || null) !== (u ? u.uid : null)) { STAF = undefined; ID_AWAL_CEK = false; }
    if (!u || (was && was !== u.uid)) PROFIL = null;
    var first = !READY; READY = true;
    if (first || !u || (was !== (u && u.uid))) route();
  });
})();
