// Backend UJI LOKAL (tanpa Firebase). Data disimpan di localStorage browser ini saja.
// Saat build aplikasi, file ini diganti backend Firebase (src/backend-firebase.js).
(function () {
  var KEY = 'sts-mock-v1';
  var mem = null;
  function seed() {
    var t = Date.now();
    return {
      users: {}, sesi: null,
      customers: {
        T10111: { nama: 'PT. CONTOH MESIN JAYA', ownerUid: null, members: [] },
        DR0054: { nama: 'CV. POMPA SENTOSA', ownerUid: 'lain', ownerEmail: 'pemilik@contoh.id', members: ['lain'] },
      },
      penjualan: {
        T10111: [
          { id: 'STS10-00042901', label: 'STS10-00042901', invoice: 'STS10-0004290', tanggal: '2026-12-03', noPo: '005/PO/XII/2026', tipe: 'SV0220iS7-4 NO', deskripsi: '22 kW 30 HP 3 Phase 380V~480V Built-in DBU', qty: 1, hargaSatuan: 35000000, serials: ['550F1152A73'] },
          { id: 'STS10-00042902', label: 'STS10-00042902', invoice: 'STS10-0004290', tanggal: '2026-12-03', noPo: '005/PO/XII/2026', tipe: 'MCRF 3.6kW 20 OHM J', deskripsi: '3600 Watt 20 Ohm 18.5 ~ 22 kW 25 ~ 30 HP', qty: 1, hargaSatuan: 7750000, serials: [] },
          { id: 'STS10-00042651', label: 'STS10-00042651', invoice: 'STS10-0004265', tanggal: '2026-11-20', noPo: 'PONB000130', tipe: 'LSLV0015G100C-4EONN', deskripsi: '1.5 kW 2 HP 3 Phase 380V~460V Built-in Potensio Meter & Dynamic Braking Unit', qty: 2, hargaSatuan: 5200000, serials: ['55026609107', '55026609108'] },
        ],
      },
      akses: [], perbaikan: [], penawaran: [],
      produk: ['LSLV0004M100-1EOFNS', 'LSLV0008M100-1EOFNS', 'LSLV0015M100-1EOFNS', 'SV0055iS7-4', 'SV0110iS7-4', 'SV0220iS7-4'],
      t: t,
    };
  }
  function load() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(KEY)) || seed(); } catch (e) { mem = seed(); }
    return mem;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) {} }
  function wait(v) { return new Promise(function (r) { setTimeout(function () { r(v); }, 150); }); }
  function fail(m) { return new Promise(function (_, j) { setTimeout(function () { j(new Error(m)); }, 150); }); }
  function cur() { var d = load(); return d.sesi ? d.users[d.sesi] : null; }
  function info(u) { return u ? { uid: u.uid, email: u.email, emailVerified: !!u.verified } : null; }
  function dates(o) { ['dibuat', 'diubah', 'dijawab'].forEach(function (k) { if (o[k]) o[k] = new Date(o[k]); }); return o; }
  function clone(o) { return dates(JSON.parse(JSON.stringify(o))); }
  var listeners = [];
  function emit() { var u = info(cur()); listeners.forEach(function (cb) { cb(u); }); }

  window.STS = {
    mode: 'uji',
    onAuth: function (cb) { listeners.push(cb); setTimeout(function () { cb(info(cur())); }, 50); },
    user: function () { return info(cur()); },
    daftar: function (email, pass, profil) {
      var d = load(); email = String(email).trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('Format email tidak valid.');
      if (String(pass).length < 6) return fail('Password minimal 6 karakter.');
      for (var k in d.users) if (d.users[k].email === email) return fail('Email ini sudah terdaftar. Silakan masuk.');
      var uid = 'u' + Date.now();
      d.users[uid] = { uid: uid, email: email, pass: pass, verified: false, profil: profil };
      d.sesi = uid; save(); emit(); return wait(info(d.users[uid]));
    },
    masuk: function (email, pass) {
      var d = load(); email = String(email).trim().toLowerCase();
      for (var k in d.users) if (d.users[k].email === email && d.users[k].pass === pass) { d.sesi = k; save(); emit(); return wait(info(d.users[k])); }
      return fail('Email atau password salah.');
    },
    keluar: function () { load().sesi = null; save(); emit(); return wait(); },
    lupa: function () { return wait(); },
    kirimVerifikasi: function () { return wait(); },
    muatUlang: function () { var u = cur(); u.verified = true; save(); emit(); return wait(info(u)); },
    profil: function () { return wait(Object.assign({}, cur().profil)); },
    simpanProfil: function (p) { cur().profil = p; save(); return wait(); },
    customersSaya: function () {
      var d = load(), uid = d.sesi, out = [];
      for (var k in d.customers) if (d.customers[k].members.indexOf(uid) >= 0) out.push(Object.assign({ id: k }, d.customers[k]));
      return wait(out);
    },
    permintaanAkses: function () { var d = load(); return wait(d.akses.filter(function (a) { return a.uid === d.sesi; }).map(clone)); },
    klaimCustomer: function (cid, profil) {
      var d = load(), c = d.customers[cid], u = cur();
      if (!c) return fail('ID Customer tidak ditemukan. Periksa kembali ID yang diberikan STS Surabaya.');
      if (c && !c.ownerUid) { c.ownerUid = u.uid; c.ownerEmail = u.email; c.members = [u.uid]; save(); return wait('terhubung'); }
      d.akses = d.akses.filter(function (a) { return !(a.customerId === cid && a.uid === u.uid); });
      d.akses.push({ id: cid + '_' + u.uid, customerId: cid, uid: u.uid, email: u.email, nama: profil.nama, status: 'menunggu', dibuat: Date.now() });
      save(); return wait('menunggu');
    },
    penjualan: function (cid) { return wait((load().penjualan[cid] || []).map(clone)); },
    produk: function () { return wait(load().produk.slice()); },
    buatPerbaikan: function (data) {
      var d = load(), u = cur();
      d.perbaikan.push(Object.assign({}, data, { id: data.no, uid: u.uid, email: u.email, status: 'Diajukan', dibuat: Date.now(), diubah: Date.now() }));
      save(); return wait(data.no);
    },
    perbaikanSaya: function () {
      var d = load();
      return wait(d.perbaikan.filter(function (x) { return x.uid === d.sesi; }).map(clone).sort(function (a, b) { return b.dibuat - a.dibuat; }));
    },
    buatPenawaran: function (data) {
      var d = load(), u = cur();
      d.penawaran.push(Object.assign({}, data, { id: data.no, uid: u.uid, email: u.email, status: 'Diajukan', dibuat: Date.now(), diubah: Date.now() }));
      save(); return wait(data.no);
    },
    penawaranSaya: function () {
      var d = load();
      return wait(d.penawaran.filter(function (x) { return x.uid === d.sesi; }).map(clone).sort(function (a, b) { return b.dibuat - a.dibuat; }));
    },
    jawabPenawaran: function (no, status) {
      var d = load();
      d.penawaran.forEach(function (x) { if (x.no === no) { x.status = status; x.dijawab = Date.now(); x.diubah = Date.now(); } });
      save(); return wait();
    },
    hapusAkun: function (pass) {
      var d = load(), u = cur();
      if (u.pass !== pass) return fail('Email atau password salah.');
      delete d.users[u.uid]; d.sesi = null; save(); emit(); return wait();
    },
    // khusus uji: isi harga penawaran seolah-olah dari sales
    _ujiKirimPenawaran: function (no) {
      var d = load();
      d.penawaran.forEach(function (x) {
        if (x.no !== no) return;
        x.items.forEach(function (it, i) { it.harga = i === 2 ? null : 4250000 + i * 1000000; if (i === 2) it.ket = 'Inden 4 minggu'; });
        x.ppnPersen = 11; x.berlaku = '2026-12-20';
        x.syarat = '1. Harga belum termasuk ongkos kirim.\n2. Pembayaran: transfer sebelum pengiriman.\n3. Garansi 12 bulan.';
        x.status = 'Penawaran dikirim'; x.diubah = Date.now();
      });
      save();
    },
    _ujiStatusPerbaikan: function (no) {
      var d = load();
      d.perbaikan.forEach(function (x) {
        if (x.no !== no) return;
        x.status = 'Diproses'; x.catatan = 'Unit sudah diterima, sedang dicek teknisi.';
        x.riwayat = [{ status: 'Diajukan', waktu: x.dibuat }, { status: 'Diproses', waktu: Date.now(), catatan: 'Unit sudah diterima.' }];
      });
      save();
    },
  };
})();
