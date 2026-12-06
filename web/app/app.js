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
    'Penawaran dikirim': 'c-ok', 'Diterima': 'c-ok', 'Ditolak': 'c-no', 'Kedaluwarsa': 'c-mut', 'menunggu': 'c-wait', 'disetujui': 'c-ok', 'ditolak': 'c-no',
  };
  function chip(s, label) { return '<span class="chip ' + (ST_CLS[s] || 'c-mut') + '">' + esc(label || s) + '</span>'; }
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
    sim: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="5" y="2.5" width="14" height="19" rx="2"/><rect x="8" y="5.5" width="8" height="5" rx="1"/><circle cx="12" cy="15.5" r="2.5"/></svg>',
    riw: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7M9 7h3"/></svg>',
    rep: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 6.5a4 4 0 0 0-5.3 5L4 16.7 7.3 20l5.2-5.2a4 4 0 0 0 5-5.3l-2.4 2.4-2.6-.6-.6-2.6z"/></svg>',
    kat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 4.5h6a2 2 0 0 1 2 2V20a1.5 1.5 0 0 0-1.5-1.5H4z"/><path d="M20 4.5h-6a2 2 0 0 0-2 2V20a1.5 1.5 0 0 1 1.5-1.5H20z"/></svg>',
    evt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8.5 14h3v3h-3z"/></svg>',
    pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg>',
  };

  // ---------- halaman ----------
  var R = {};

  R.home = async function () {
    setTop('', null);
    var st = USER && USER.emailVerified ? await staf().catch(function () { return null; }) : null;
    var who = USER ? '<p class="mut small">Masuk sebagai ' + esc(USER.email) + (st ? ' · <b class="c-ok">Staf STS (' + esc(st) + ')</b>' : '') + '</p>' : '<p class="mut small"><a href="#/masuk">Masuk</a> atau <a href="#/daftar">daftar</a> untuk riwayat pembelian, request perbaikan, dan permintaan penawaran.</p>';
    view.innerHTML = '<h1>STS Surabaya</h1>' + who +
      '<nav class="tiles">' +
      '<a class="tile" href="simulasi.html">' + IC.sim + '<b>Simulasi</b><span>Simulator keypad inverter LS Electric</span></a>' +
      '<a class="tile" href="#/riwayat">' + IC.riw + '<b>Riwayat pembelian</b><span>Invoice, unit, dan serial number</span></a>' +
      '<a class="tile" href="#/perbaikan">' + IC.rep + '<b>Request perbaikan</b><span>Ajukan dan pantau perbaikan unit</span></a>' +
      '<a class="tile" href="#/penawaran">' + IC.pen + '<b>Permintaan penawaran</b><span>Minta harga produk dan lihat penawaran</span></a>' +
      '<a class="tile" href="#/katalog">' + IC.kat + '<b>Katalog &amp; user manual</b><span>Dokumen produk dan panduan</span></a>' +
      '<a class="tile" href="#/event">' + IC.evt + '<b>Event &amp; promo</b><span>Acara, pelatihan, dan promo</span></a>' +
      '</nav><p class="foot">Simulator dari STS Surabaya, bukan perangkat lunak resmi LS Electric.</p>';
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
      '<p class="small mut">Data ini dipakai STS Surabaya untuk riwayat pembelian, perbaikan, dan penawaran Anda.</p>' +
      '<p class="err" hidden></p><button class="btn wide" type="submit">Daftar</button></form>' +
      '<div class="links"><a href="#/masuk">Sudah punya akun? Masuk</a></div>';
    var f = $('#f');
    f.onsubmit = async function (e) {
      e.preventDefault(); errBox(f);
      if (!f.nama.value.trim()) return errBox(f, 'Nama wajib diisi.');
      if (f.pass.value !== f.pass2.value) return errBox(f, 'Password dan ulangi password tidak sama.');
      busy(f, true);
      try {
        PROFIL = { nama: f.nama.value.trim(), perusahaan: f.perusahaan.value.trim(), hp: f.hp.value.trim() };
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
      '<p class="mut small">Tidak menemukan email? Periksa folder spam.</p>' +
      '<p class="err" id="ve" hidden></p><div class="row" style="flex-direction:column">' +
      '<button class="btn" id="cek" type="button">Saya sudah verifikasi</button>' +
      '<button class="btn sec" id="ulang" type="button">Kirim ulang link</button>' +
      '<button class="btn sec" id="out" type="button">Keluar</button></div>';
    var ve = $('#ve');
    $('#cek').onclick = async function () {
      ve.hidden = true;
      try { USER = await B.muatUlang(); if (USER.emailVerified) { toast('Email terverifikasi.'); route(); } else { ve.textContent = 'Email belum terverifikasi. Tekan link di email terlebih dahulu.'; ve.hidden = false; } }
      catch (er) { ve.textContent = er.message; ve.hidden = false; }
    };
    $('#ulang').onclick = async function () {
      try { await B.kirimVerifikasi(); toast('Link verifikasi dikirim ulang.'); } catch (er) { ve.textContent = er.message; ve.hidden = false; }
    };
    $('#out').onclick = function () { B.keluar(); go('#/'); };
  };

  // ----- Riwayat pembelian -----
  R.riwayat = async function () {
    setTop('Riwayat pembelian', '#/'); loading();
    try {
      if (await staf()) return R.riwayatStaf();
      var cs = await B.customersSaya(), ak = await B.permintaanAkses();
      var pend = ak.filter(function (a) { return a.status !== 'disetujui'; });
      var h = '<h1>Riwayat pembelian</h1>';
      if (cs.length) h += '<label class="cari">Cari<input id="q" type="search" autocomplete="off" spellcheck="false" placeholder="Serial number, tipe, invoice, atau No. PO"></label><p class="mut small" id="qn" hidden></p>';
      for (var i = 0; i < cs.length; i++) {
        var c = cs[i], ps = await B.penjualan(c.id), inv = {}, order = [];
        ps.forEach(function (p) {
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
        (cs.length ? '' : '<p class="mut">Masukkan ID Customer yang diberikan STS Surabaya untuk menampilkan riwayat pembelian Anda.</p>') +
        '<form id="f" novalidate><label>ID Customer<input name="cid" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="40" placeholder="Contoh: T10111"></label>' +
        '<p class="err" hidden></p><button class="btn" type="submit">Hubungkan</button></form>';
      view.innerHTML = h;
      var q = $('#q');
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

  // Staf: cari semua penjualan (dengan harga) per ID customer, nama customer, serial, invoice, atau No. PO
  R.riwayatStaf = function (awal) {
    view.innerHTML = '<h1>Riwayat pembelian</h1><p class="mut small">Mode staf: semua customer, termasuk harga.</p>' +
      '<form id="f" class="cariS" novalidate><label>Cari<input name="q" type="search" autocomplete="off" spellcheck="false" placeholder="ID customer, awal nama customer, serial, invoice, No. PO"></label>' +
      '<button class="btn" type="submit">Cari</button></form><div id="hasil"></div>';
    var f = $('#f'), box = $('#hasil');
    f.onsubmit = async function (e) {
      e.preventDefault();
      var t = f.q.value.trim(); if (!t) return;
      box.innerHTML = '<p class="mut">Mencari…</p>';
      try {
        var ps = await B.cariPenjualan(t), cust = {}, urutC = [];
        ps.forEach(function (p) {
          var c = p.customerId || '–';
          if (!cust[c]) { cust[c] = { nama: p.namaCustomer, inv: {}, urut: [] }; urutC.push(c); }
          var k = p.invoice || p.label;
          if (!cust[c].inv[k]) { cust[c].inv[k] = { invoice: p.invoice, tanggal: p.tanggal, noPo: p.noPo, items: [] }; cust[c].urut.push(k); }
          cust[c].inv[k].items.push(p);
        });
        var h = '<p class="mut small">' + (ps.length ? ps.length + ' baris ditemukan.' : 'Tidak ada yang cocok dengan "' + esc(t) + '".') + '</p>';
        urutC.forEach(function (c) {
          var C = cust[c];
          C.urut.sort(function (a, b) { return String(C.inv[b].tanggal).localeCompare(String(C.inv[a].tanggal)); });
          h += '<h2>' + esc(C.nama || c) + ' <span class="mut small">(' + esc(c) + ')</span></h2>';
          C.urut.forEach(function (k) {
            var v = C.inv[k], tot = 0;
            h += '<div class="card inv"><div class="hd"><h3>' + esc(v.invoice || '–') + '</h3><span class="mut small">' + tgl(v.tanggal) + '</span></div>' +
              (v.noPo ? '<p class="mut small" style="margin:0">No. PO ' + esc(v.noPo) + '</p>' : '') +
              v.items.map(function (p) {
                var sr = (p.serials || []).filter(Boolean), hs = typeof p.hargaSatuan === 'number';
                if (hs) tot += p.hargaSatuan * (Number(p.qty) || 0);
                return '<div class="li"><b>' + esc(p.tipe) + '</b>' + (p.deskripsi ? '<br><span class="mut small">' + esc(p.deskripsi) + '</span>' : '') +
                  '<dl class="kv"><dt>Jumlah</dt><dd>' + esc(p.qty == null ? '–' : p.qty) + '</dd>' +
                  '<dt>Harga satuan</dt><dd>' + (hs ? rupiah(p.hargaSatuan) + ' <span class="mut small">(sebelum PPN)</span>' : '–') + '</dd>' +
                  (sr.length ? '<dt>Serial</dt><dd>' + sr.map(esc).join('<br>') + '</dd>' : '') + '</dl></div>';
              }).join('') + (tot ? '<p class="small" style="margin:10px 0 0;text-align:right"><b>Total ' + rupiah(tot) + '</b> <span class="mut">(sebelum PPN)</span></p>' : '') + '</div>';
          });
        });
        box.innerHTML = h;
      } catch (er) { box.innerHTML = '<div class="note warn">' + esc(er.message) + '</div>'; }
    };
    if (awal) { f.q.value = awal; f.onsubmit(new Event('submit')); }
  };

  // ----- Request perbaikan -----
  R.perbaikan = async function () {
    setTop('Request perbaikan', '#/'); loading();
    try {
      var st = await staf(), xs = st ? await B.semuaPerbaikan() : await B.perbaikanSaya();
      var h = '<div class="hd"><h1>Request perbaikan</h1></div>' + (st ? '<p class="mut small">Mode staf: semua request dari pelanggan.</p>' : '') + '<p><a class="btn wide" href="#/perbaikan/baru">Buat request perbaikan</a></p>';
      if (!xs.length) h += '<p class="empty">Belum ada request perbaikan.</p>';
      xs.forEach(function (x) {
        h += '<a class="card" href="#/perbaikan/' + encodeURIComponent(x.no) + '"><div class="hd"><h3>' + esc(x.tipe) + '</h3>' + chip(x.status) + '</div>' +
          '<dl class="kv"><dt>No. tiket</dt><dd>' + esc(x.no) + '</dd><dt>Serial</dt><dd>' + esc(x.serial) + '</dd>' +
          (st ? '<dt>Pelanggan</dt><dd>' + esc(x.perusahaan || x.nama || x.email) + '</dd>' : '') + '<dt>Diajukan</dt><dd>' + tgl(x.dibuat) + '</dd></dl></a>';
      });
      view.innerHTML = h;
    } catch (e) { gagal(e); }
  };

  R.perbaikanBaru = async function () {
    setTop('Request perbaikan baru', '#/perbaikan'); loading();
    try {
      var st = await staf(), units = [], cs = await B.customersSaya();
      for (var i = 0; i < cs.length; i++) (await B.penjualan(cs[i].id)).forEach(function (p) {
        (p.serials || (p.serial ? [p.serial] : [])).forEach(function (sn) { if (sn) units.push({ cid: cs[i].id, perusahaan: cs[i].nama || cs[i].id, tipe: p.tipe, serial: normId(sn), invoice: p.invoice, tanggal: p.tanggal }); });
      });
      units.sort(function (a, b) { return a.tipe.localeCompare(b.tipe) || a.serial.localeCompare(b.serial); });
      var dl = units.map(function (u) { return '<option value="' + esc(u.serial) + '">' + esc(u.tipe) + '</option>'; }).join('');
      view.innerHTML = '<h1>Request perbaikan baru</h1><form id="f" novalidate>' +
        '<label>Serial number' + (units.length ? ' <small>ketik untuk mencari unit dari riwayat pembelian</small>' : '') +
        '<input name="serial" list="dlsn" maxlength="60" autocapitalize="characters" autocomplete="off" spellcheck="false"></label>' +
        '<datalist id="dlsn">' + dl + '</datalist><div id="hit" hidden></div>' +
        '<label>Tipe unit<input name="tipe" maxlength="80" placeholder="Contoh: LSLV0008M100-1EOFNS" autocapitalize="characters" spellcheck="false"></label>' +
        '<label>Keluhan <small>gejala, kode trip/error di layar, kondisi saat terjadi</small><textarea name="keluhan" maxlength="2000"></textarea></label>' +
        '<p class="err" hidden></p><button class="btn wide" type="submit">Kirim request</button></form>';
      var f = $('#f'), cidPilih = '', auto = false;
      var urutCek = 0;
      function tampil(u) {
        var hit = $('#hit');
        if (u) { f.tipe.value = u.tipe; cidPilih = u.cid; auto = true; hit.innerHTML = kartuBeli(u); hit.hidden = false; }
        else { if (auto) { f.tipe.value = ''; auto = false; } cidPilih = ''; hit.hidden = true; }
      }
      f.serial.oninput = function () {
        var sn = normId(f.serial.value), u = units.filter(function (x) { return x.serial === sn; })[0], no = ++urutCek;
        if (u || !st || sn.length < 5) return tampil(u);
        // staf: cari serial di semua data penjualan
        clearTimeout(f.serial.t);
        f.serial.t = setTimeout(async function () {
          var r = null; try { r = await infoSerial(sn); } catch (e) {}
          if (no === urutCek) tampil(r);
        }, 400);
      };
      f.onsubmit = async function (e) {
        e.preventDefault(); errBox(f);
        var tipe = f.tipe.value.trim(), serial = normId(f.serial.value), kel = f.keluhan.value.trim();
        if (!tipe || !serial) return errBox(f, 'Tipe unit dan serial number wajib diisi.');
        if (!kel) return errBox(f, 'Keluhan wajib diisi.');
        busy(f, true);
        try {
          var p = await profil(), no = nomor('SRV');
          await B.buatPerbaikan({ no: no, tipe: tipe, serial: serial, keluhan: kel, customerId: cidPilih || (cs[0] && cs[0].id) || '', nama: p.nama || '', perusahaan: p.perusahaan || '', hp: p.hp || '' });
          toast('Request perbaikan terkirim.'); location.replace('#/perbaikan/' + encodeURIComponent(no));
        } catch (er) { errBox(f, er.message); busy(f, false); }
      };
    } catch (e) { gagal(e); }
  };

  R.perbaikanDetail = async function (no) {
    setTop(no, '#/perbaikan'); loading();
    try {
      var st = await staf(), x = (st ? await B.semuaPerbaikan() : await B.perbaikanSaya()).filter(function (r) { return r.no === no; })[0];
      if (!x) { view.innerHTML = '<p class="empty">Data tidak ditemukan.</p>'; return; }
      var beli = null;
      try {
        if (st) beli = await infoSerial(x.serial);
        else {
          var cs = await B.customersSaya(), us = [];
          for (var i = 0; i < cs.length; i++) (await B.penjualan(cs[i].id)).forEach(function (p) { (p.serials || []).forEach(function (sn) { us.push({ cid: cs[i].id, perusahaan: cs[i].nama || cs[i].id, tipe: p.tipe, serial: normId(sn), invoice: p.invoice, tanggal: p.tanggal }); }); });
          beli = await infoSerial(x.serial, us);
        }
      } catch (e) { beli = null; }
      var h = '<div class="hd"><h1>' + esc(x.tipe) + '</h1>' + chip(x.status) + '</div>' +
        '<div class="card"><dl class="kv"><dt>No. tiket</dt><dd>' + esc(x.no) + '</dd><dt>Serial</dt><dd>' + esc(x.serial) + '</dd>' +
        '<dt>Diajukan</dt><dd>' + tglJam(x.dibuat) + '</dd><dt>Diperbarui</dt><dd>' + tglJam(x.diubah) + '</dd></dl></div>' +
        (beli ? kartuBeli(beli) : '') + (st ? kartuPelanggan(x) : '') +
        '<h2>Keluhan</h2><div class="card syarat">' + esc(x.keluhan) + '</div>';
      if (x.catatan) h += '<h2>Catatan STS Surabaya</h2><div class="note syarat">' + esc(x.catatan) + '</div>';
      if (x.riwayat && x.riwayat.length) {
        h += '<h2>Riwayat status</h2><ul class="tl">' + x.riwayat.map(function (r) {
          var w = r.waktu && r.waktu.toDate ? r.waktu.toDate() : (r.waktu ? new Date(r.waktu) : null);
          return '<li><b>' + esc(r.status) + '</b> <span class="mut">' + tglJam(w) + '</span>' + (r.catatan ? '<br>' + esc(r.catatan) : '') + '</li>';
        }).join('') + '</ul>';
      }
      view.innerHTML = h;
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

  R.penawaranBaru = async function () {
    setTop('Permintaan penawaran baru', '#/penawaran'); loading();
    try {
      var produk = await B.produk(), cs = await B.customersSaya(), ada = await B.penawaranSaya();
      var uid = USER.uid, pakai = {}, slot = 0;
      ada.forEach(function (x) { var m = String(x.id || '').split('_'); if (m[0] === uid) pakai[m[1]] = 1; });
      for (var sl = 1; sl <= MAKS_RFQ && !slot; sl++) if (!pakai[sl]) slot = sl;
      if (ada.length >= MAKS_RFQ || !slot) {
        view.innerHTML = '<h1>Permintaan penawaran</h1><div class="note warn">Sudah ada ' + ada.length + ' dari ' + MAKS_RFQ + ' permintaan tersimpan. Hapus permintaan lama untuk membuat yang baru.</div><p style="margin-top:12px"><a class="btn sec" href="#/penawaran">Lihat daftar permintaan</a></p>';
        return;
      }
      var kunci = {}; produk.forEach(function (t) { kunci[t.toLowerCase()] = t; });
      var idx = produk.map(function (t) { return [ringkas(t), t]; });
      view.innerHTML = '<h1>Permintaan penawaran</h1><p class="mut small">Ketik tipe produk lalu pilih dari daftar, atau tulis sendiri bila tidak ada. Maksimal ' + MAKS_ITEM + ' item per permintaan. Harga akan diisi oleh STS Surabaya.</p>' +
        '<form id="f" novalidate><div id="items" style="display:flex;flex-direction:column;gap:10px"></div>' +
        '<button class="btn sec" type="button" id="add">+ Tambah item</button>' +
        '<label>Catatan <small>(boleh dikosongkan) mis. lokasi pengiriman, kebutuhan waktu</small><textarea name="catatan" maxlength="1000"></textarea></label>' +
        '<p class="err" hidden></p><button class="btn wide" type="submit">Kirim permintaan</button></form>';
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
      function addItem() {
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
        box.appendChild(d);
      }
      addItem();
      function cekAdd() { $('#add').hidden = $$('.item', box).length >= MAKS_ITEM; }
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
      if (x.status === 'Diajukan') h += '<div class="note">Permintaan sedang diproses STS Surabaya. Penawaran harga akan tampil di halaman ini.</div>';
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
      else h += '<label class="cari">Cari<input id="q" type="search" autocomplete="off" spellcheck="false" placeholder="Judul, seri, atau jenis dokumen"></label><p class="mut small" id="qn" hidden></p>';
      urut.forEach(function (g) {
        h += '<section class="grp"><h2>' + esc(g) + '</h2>' + grup[g].map(function (k) {
          var link = aman(k.link), img = aman(k.gambar);
          return '<div class="card doc" data-q="' + esc([k.judul, k.jenis, k.kategori, k.deskripsi].join(' ').toLowerCase()) + '">' +
            (img ? '<img class="thumb" src="' + esc(img) + '" alt="" loading="lazy">' : '') +
            '<div class="dtx"><div class="hd"><h3>' + esc(k.judul) + '</h3>' + (k.jenis ? chip('', k.jenis) : '') + '</div>' +
            (k.deskripsi ? '<p class="mut small" style="margin:2px 0 0">' + esc(k.deskripsi) + '</p>' : '') +
            (link ? '<a class="btn sec sm" href="' + esc(link) + '" target="_blank" rel="noopener">Buka dokumen</a>' : '') + '</div></div>';
        }).join('') + '</section>';
      });
      view.innerHTML = h;
      var q = $('#q');
      if (q) q.oninput = function () {
        var t = q.value.trim().toLowerCase(), n = 0;
        $$('.grp').forEach(function (g) {
          var any = false;
          $$('.doc', g).forEach(function (c) { var hit = !t || c.getAttribute('data-q').indexOf(t) >= 0; c.hidden = !hit; if (hit) { any = true; n++; } });
          g.hidden = !any;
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

  // ----- Akun -----
  R.akun = async function () {
    setTop('Akun', '#/'); loading();
    try {
      var p = await profil();
      view.innerHTML = '<h1>Akun</h1><p class="mut">' + esc(USER.email) + '</p><form id="f" novalidate>' +
        '<label>Nama<input name="nama" maxlength="100" value="' + esc(p.nama) + '"></label>' +
        '<label>Perusahaan<input name="perusahaan" maxlength="120" value="' + esc(p.perusahaan) + '"></label>' +
        '<label>No. HP / WhatsApp<input name="hp" type="tel" maxlength="30" value="' + esc(p.hp) + '"></label>' +
        '<p class="err" hidden></p><button class="btn" type="submit">Simpan profil</button></form>' +
        '<h2>Keamanan</h2><div class="row" style="flex-direction:column">' +
        '<button class="btn sec" id="pw" type="button">Kirim link ganti password ke email</button>' +
        '<button class="btn sec" id="out" type="button">Keluar</button></div>' +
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
      $('#out').onclick = async function () { await B.keluar(); PROFIL = null; go('#/'); };
      var fd = $('#fd');
      fd.onsubmit = async function (e) {
        e.preventDefault(); errBox(fd);
        if (!fd.pass.value) return errBox(fd, 'Masukkan password untuk konfirmasi.');
        if (!(await tanya('Hapus akun ' + USER.email + '? Tindakan ini tidak bisa dibatalkan.', 'Hapus'))) return;
        busy(fd, true);
        try { await B.hapusAkun(fd.pass.value); PROFIL = null; toast('Akun dihapus.'); go('#/'); }
        catch (er) { errBox(fd, er.message); busy(fd, false); }
      };
    } catch (e) { gagal(e); }
  };

  // ---------- router ----------
  var PERLU_LOGIN = { riwayat: 1, perbaikan: 1, penawaran: 1, akun: 1 };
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
    switch (p0) {
      case 'masuk': return R.masuk(next);
      case 'daftar': return R.daftar(next);
      case 'lupa': return R.lupa();
      case 'riwayat': return R.riwayat();
      case 'perbaikan': return parts[1] === 'baru' ? R.perbaikanBaru() : parts[1] ? R.perbaikanDetail(parts[1]) : R.perbaikan();
      case 'penawaran': return parts[1] === 'baru' ? R.penawaranBaru() : parts[1] ? R.penawaranDetail(parts[1]) : R.penawaran();
      case 'akun': return R.akun();
      case 'katalog': return R.katalog();
      case 'event': return R.event();
      default: return R.home();
    }
  }
  window.addEventListener('hashchange', route);
  if (B.mode === 'uji') $('#uji').hidden = false;
  B.onAuth(function (u) {
    var was = USER && USER.uid;
    USER = u;
    if ((was || null) !== (u ? u.uid : null)) STAF = undefined;
    if (!u || (was && was !== u.uid)) PROFIL = null;
    var first = !READY; READY = true;
    if (first || !u || (was !== (u && u.uid))) route();
  });
})();
