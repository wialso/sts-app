// Backend UJI LOKAL (tanpa Firebase). Data disimpan di localStorage browser ini saja.
// Saat build aplikasi, file ini diganti backend Firebase (src/backend-firebase.js).
(function () {
  var KEY = 'sts-mock-v6';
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
          { id: 'STS10-00042901', label: 'STS10-00042901', invoice: 'STS10-0004290', tanggal: '2026-12-03', noPo: '005/PO/XII/2026', tipe: 'SV0220iS7-4 NO', deskripsi: '22 kW 30 HP 3 Phase 380V~480V Built-in DBU', qty: 1, serials: ['550F1152A73'] },
          { id: 'STS10-00042902', label: 'STS10-00042902', invoice: 'STS10-0004290', tanggal: '2026-12-03', noPo: '005/PO/XII/2026', tipe: 'MCRF 3.6kW 20 OHM J', deskripsi: '3600 Watt 20 Ohm 18.5 ~ 22 kW 25 ~ 30 HP', qty: 1, serials: [] },
          { id: 'STS10-00042651', label: 'STS10-00042651', invoice: 'STS10-0004265', tanggal: '2026-11-20', noPo: 'PONB000130', tipe: 'LSLV0015G100C-4EONN', deskripsi: '1.5 kW 2 HP 3 Phase 380V~460V Built-in Potensio Meter & Dynamic Braking Unit', qty: 2, serials: ['55026609107', '55026609108'] },
        ],
        DR0054: [
          { id: 'STS10-00041102', label: 'STS10-00041102', marketing: 'T2', invoice: 'STS10-0004110', tanggal: '2026-09-14', noPo: 'PO-2209', tipe: 'SV0110iS7-4', deskripsi: '11 kW 15 HP 3 Phase 380V~480V', qty: 1, serials: ['550A7781B10'] },
        ],
      },
      // harga satuan per LABEL (hanya terlihat staf)
      // kode MARKETING per LABEL (kolom MARKETING sheet PJ LS)
      mk: { 'STS10-00042901': 'T1', 'STS10-00042902': 'T1', 'STS10-00042651': 'OMP', 'STS10-00041102': 'T2' },
      harga: { 'STS10-00042901': 35000000, 'STS10-00042902': 7750000, 'STS10-00042651': 5200000, 'STS10-00041102': 9100000 },
      kunjungan: [
        { id: '7fe2551d', idDetail: '7fe2551d', woNo: 'STS/12/2026/1063', customerId: 'T10111', customer: 'PT. CONTOH MESIN JAYA', engineer: 'CANDRA ALMIZAN', job: 'TRIAL', jobDetail: 'Inverter Veichi 75kW untuk mesin corrugated carton box', sales: 'INDRA DWI ASTUTI', sjr: '261204083505', cp: 'BP ANDIK', phone: '082139938165', type: 'END-USER', alamat: 'Kebaron Satu, Kebaron, Kec. Tulangan', waktu: '2026-12-04 09:14', teknisi: 'CHANDRA' },
        { id: '2c9138b1', idDetail: '2c9138b1', woNo: 'STS/11/2026/1043', customerId: 'T10111', customer: 'PT. CONTOH MESIN JAYA', engineer: 'SURYANTO', job: 'TROUBLESHOOTING', jobDetail: 'Trouble shooting untuk mesin printing sotex', sales: '', sjr: '261022093752', cp: 'BP ALI', phone: '0818366789', type: 'END-USER', alamat: 'Jl. Bypass Krian', waktu: '2026-11-24 08:31', teknisi: 'SURYANTO' },
        { id: '1e222d6a', idDetail: '1e222d6a', woNo: 'STS/12/2026/1062', customerId: 'DR0054', customer: 'CV. POMPA SENTOSA', engineer: 'RIZAL', job: 'SURVEY', jobDetail: 'Survey plc ls type lama upgrade type baru untuk mesin sortir', sales: 'SETIAWAN AGUNG', sjr: '261202162951', cp: 'BU DINDA', phone: '082338612132', type: 'END-USER', alamat: 'JL. TAMBAK SARI', waktu: '2026-12-03 08:38', teknisi: 'RIZAL' },
      ],
      akses: [], perbaikan: [], penawaran: [],
      // contoh sebagian tipe dari sheet UNIT LS
      produk: ["APC-PN05CS", "APC-PN20ES", "APCF-PF20NB", "APCS-CN101A", "APCS-EN05AS", "APCS-EN05DS1", "APCS-PN20LSC", "APM-FE09GEK", "APM-FE09GMK", "APM-FE13GEK2", "APM-FEP13GMK", "APM-FF75GEK", "APM-FFP12MMK2", "APM-FFP20MMK2", "APM-FFP75DMK2", "APM-FGP30MEK", "APMC-FCL03DYK", "C40HF-10PB-1", "C40HF-30PB-XGP1", "iS7 16BIT BINARY XB-S7M1", "iS7 24V ENCORDER, XK-S7M1", "iS7 CANOpen", "iS7 CC-LINK", "iS7 DEVICENET", "iS7 DRIVE COPY UNIT UX-S7M1", "iXP2-1200A-EX", "iXP2-1500A", "iXP2H-0704D10", "L7CA004U", "LSLV0004M100-1EOFNA", "LSLV0004M100-1EOFNS", "LSLV0008M100-1EOFNA", "LSLV0008M100-1EOFNS", "LSLV0015M100-1EOFNA", "LSLV0015M100-1EOFNS", "LSLV0015S100-4EXFNS", "LSLV0055S100-4EXFNS", "LSLV0075H100-4COFN", "LSLV0110H100-2CONN(NEW)", "LSLV0110S100-2EONNM", "LSLV0550H100-4COND", "LSLV1850H100-4COFD", "LSLV2200H100-4COFD", "PCB ASS`Y,CONTROL,SV-IS7", "R32C-NS5A-40P", "SI 240R", "SI 4630NF", "SI 550 (Mixing)", "SOFT STARTER,SSCi-140-V6-C2,140A", "SOFT STARTER,SSMi-1250B-V5-C1-H,1250A", "SV0075iS7-2 NO", "SV0220iS7-4 NO", "SV1320iP5A-4OL", "SV1600IS7-4SODT (SAFETY)", "XBC-DP60SU", "XBC-DR14E", "XBF-TC04RT", "XBL-RMEA", "XGB-M08A", "XGF-AD8A", "XGF-PN8B", "XGQ-TR8A"],
      katalog: [
        { id: 'k1', judul: 'Katalog Factory Automation', kategori: 'Katalog', jenis: 'Katalog', deskripsi: 'PLC, HMI, servo, dan perangkat otomasi LS Electric', link: 'https://example.com/katalog-fa.pdf', urut: 1 },
        { id: 'k2', judul: 'User manual LSLV-M100', kategori: 'Inverter', jenis: 'User manual', deskripsi: 'Inverter 1 fasa 200 V, 0,1–2,2 kW', link: 'https://example.com/m100.pdf', urut: 2 },
        { id: 'k3', judul: 'User manual SV-iS7', kategori: 'Inverter', jenis: 'User manual', deskripsi: 'Inverter 400 V', link: 'https://example.com/is7.pdf', urut: 3 },
        { id: 'k4', judul: 'User manual L7C', kategori: 'Servo', jenis: 'User manual', link: 'https://example.com/l7c.pdf', urut: 4 },
      ],
      promo: [
        { id: 'p1', judul: 'Pelatihan setting inverter LS', isi: 'Pelatihan dasar parameter dan wiring inverter M100 dan iS7 di kantor STS Surabaya.\nKuota 20 peserta.', mulai: '2026-12-01', sampai: '2026-12-31', tempat: 'STS Surabaya', link: 'https://example.com/pelatihan' },
        { id: 'p2', judul: 'Acara yang sudah lewat', isi: 'Tidak tampil karena tanggal sudah lewat.', mulai: '2026-01-01', sampai: '2026-01-31' },
      ],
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
      if (!c) return new Promise(function (_, j) { setTimeout(function () { var e = new Error('ID Customer tidak ditemukan. Periksa kembali ID yang diberikan STS Surabaya.'); e.code = 'sts/id-tidak-ada'; j(e); }, 150); });
      if (c && !c.ownerUid) { c.ownerUid = u.uid; c.ownerEmail = u.email; c.members = [u.uid]; save(); return wait('terhubung'); }
      d.akses = d.akses.filter(function (a) { return !(a.customerId === cid && a.uid === u.uid); });
      d.akses.push({ id: cid + '_' + u.uid, customerId: cid, uid: u.uid, email: u.email, nama: profil.nama, status: 'menunggu', dibuat: Date.now() });
      save(); return wait('menunggu');
    },
    penjualan: function (cid) { return wait((load().penjualan[cid] || []).map(clone)); },
    produk: function () { return wait(load().produk.slice()); },
    katalog: function () { return wait(JSON.parse(JSON.stringify(load().katalog || []))); },
    promo: function () { return wait(JSON.parse(JSON.stringify(load().promo || []))); },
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
      var id = u.uid + '_' + data.slot;
      if (!(data.slot >= 1 && data.slot <= 10) || d.penawaran.some(function (x) { return x.id === id; })) return fail('Akses ditolak.');
      d.penawaran.push(Object.assign({}, data, { id: id, uid: u.uid, email: u.email, status: 'Diajukan', dibuat: Date.now(), diubah: Date.now() }));
      save(); return wait(data.no);
    },
    penawaranSaya: function () {
      var d = load();
      return wait(d.penawaran.filter(function (x) { return x.uid === d.sesi; }).map(clone).sort(function (a, b) { return b.dibuat - a.dibuat; }));
    },
    jawabPenawaran: function (id, status) {
      var d = load();
      d.penawaran.forEach(function (x) { if (x.id === id) { x.status = status; x.dijawab = Date.now(); x.diubah = Date.now(); } });
      save(); return wait();
    },
    hapusPerbaikan: function (no) {
      var d = load(); d.perbaikan = d.perbaikan.filter(function (x) { return x.no !== no; });
      if (d.lampiran) delete d.lampiran[no];
      save(); return wait();
    },
    hapusPenawaran: function (id) {
      var d = load(); d.penawaran = d.penawaran.filter(function (x) { return x.id !== id; }); save(); return wait();
    },
    staf: function () { var u = cur(); return wait(u && u.role ? u.role : null); },
    kodeSaya: function () { var u = cur(); return wait((u && u.kode) || []); },
    _boleh: function (label) { var u = cur(), d = load(); return !u || u.role !== 'sales' || (u.kode || []).indexOf(d.mk[label]) >= 0; },
    cariPenjualan: function (teks) {
      var self = this, d = load(), t = String(teks || '').trim(), U = t.toUpperCase(), sn = U.replace(/[^A-Z0-9]/g, ''), out = [];
      if (!t) return wait([]);
      Object.keys(d.penjualan).forEach(function (cid) {
        var nama = (d.customers[cid] || {}).nama || '';
        d.penjualan[cid].forEach(function (p) {
          var hit = cid === U.replace(/\s+/g, '') || p.invoice === U || p.noPo === t || p.tipe === t || (nama && nama.indexOf(U) === 0) || (sn && (p.serials || []).indexOf(sn) >= 0);
          if (hit && self._boleh(p.label)) out.push(Object.assign(clone(p), { customerId: cid, namaCustomer: nama, hargaSatuan: d.harga[p.label] == null ? null : d.harga[p.label] }));
        });
      });
      return wait(out);
    },
    ringkasanCustomer: function () {
      var self = this, d = load(), out = [];
      Object.keys(d.penjualan).forEach(function (cid) {
        var ps = d.penjualan[cid].filter(function (p) { return self._boleh(p.label); }), akhir = '';
        if (!ps.length) return;
        ps.forEach(function (p) { if (p.tanggal > akhir) akhir = p.tanggal; });
        out.push({ id: cid, nama: (d.customers[cid] || {}).nama || '', n: ps.length, akhir: akhir });
      });
      return wait(out.sort(function (a, b) { return b.akhir.localeCompare(a.akhir); }));
    },
    indeksSerial: function () {
      var d = load(), out = [];
      var self = this;
      Object.keys(d.penjualan).forEach(function (cid) { d.penjualan[cid].filter(function (p) { return self._boleh(p.label); }).forEach(function (p) { (p.serials || []).forEach(function (sn) { out.push({ sn: sn, tipe: p.tipe, cid: cid }); }); }); });
      return wait(out);
    },
    penjualanCustomer: function (cid) {
      var d = load(), nama = (d.customers[cid] || {}).nama || '';
      var self = this;
      return wait((d.penjualan[cid] || []).filter(function (p) { return self._boleh(p.label); }).map(function (p) { return Object.assign(clone(p), { customerId: cid, namaCustomer: nama, hargaSatuan: d.harga[p.label] == null ? null : d.harga[p.label] }); }));
    },
    updatePerbaikan: function (no, patch, riwayat) {
      var d = load();
      d.perbaikan.forEach(function (x) { if (x.no === no) { Object.assign(x, patch); x.riwayat = riwayat; x.diubah = Date.now(); } });
      save(); return wait();
    },
    jawabPerbaikan: function (no, status, riwayat) {
      var d = load();
      d.perbaikan.forEach(function (x) { if (x.no === no && x.status === 'Penawaran biaya') { x.status = status; x.riwayat = riwayat; x.diubah = x.dijawab = Date.now(); } });
      save(); return wait();
    },
    simpanLampiran: function (no, data) { var d = load(); d.lampiran = d.lampiran || {}; d.lampiran[no] = data; save(); return wait(); },
    lampiran: function (no) { var d = load(); return wait((d.lampiran || {})[no] || null); },
    semuaPerbaikan: function () { return wait(load().perbaikan.map(clone).sort(function (a, b) { return b.dibuat - a.dibuat; })); },
    semuaPenawaran: function () { return wait(load().penawaran.map(clone).sort(function (a, b) { return b.dibuat - a.dibuat; })); },
    kunjungan: function (cid) { return wait(load().kunjungan.filter(function (k) { return k.customerId === cid; }).map(clone)); },
    ringkasanKunjungan: function () {
      var ks = load().kunjungan, per = {};
      ks.forEach(function (x) { var c = per[x.customerId] || (per[x.customerId] = { id: x.customerId, nama: x.customer, n: 0, akhir: '' }); c.n++; if (x.waktu > c.akhir) c.akhir = x.waktu; });
      return wait({ daftar: Object.keys(per).map(function (k) { return per[k]; }), terbaru: ks.slice().sort(function (a, b) { return b.waktu.localeCompare(a.waktu); }).map(clone), jumlah: ks.length });
    },
    kunjunganCustomer: function (cid) { return this.kunjungan(cid); },
    cariKunjungan: function (t) {
      t = String(t || '').trim(); var U = t.toUpperCase();
      return wait(load().kunjungan.filter(function (k) { return k.woNo === U || k.sjr === t || k.customerId === U; }).map(clone));
    },
    buatRequestKunjungan: function (data) {
      var d = load(), u = cur(); d.reqKjg = d.reqKjg || [];
      d.reqKjg.push(Object.assign({}, data, { id: data.no, uid: u.uid, email: u.email, status: 'Diajukan', dibuat: Date.now(), diubah: Date.now() }));
      save(); return wait(data.no);
    },
    requestKunjunganSaya: function () { var d = load(); return wait((d.reqKjg || []).filter(function (x) { return x.uid === d.sesi; }).map(clone).reverse()); },
    semuaRequestKunjungan: function () { return wait((load().reqKjg || []).map(clone).reverse()); },
    statusRequestKunjungan: function (no, status, catatan) { var d = load(); (d.reqKjg || []).forEach(function (x) { if (x.no === no) { x.status = status; x.catatan = catatan || ''; x.diubah = Date.now(); } }); save(); return wait(); },
    hapusRequestKunjungan: function (no) { var d = load(); d.reqKjg = (d.reqKjg || []).filter(function (x) { return x.no !== no; }); save(); return wait(); },
    simpanToken: function () { return wait(); },
    hapusToken: function () { return wait(); },
    aksesMenunggu: function () {
      var d = load();
      return wait(d.akses.filter(function (a) { return a.status === 'menunggu'; }).map(function (a) {
        var c = d.customers[a.customerId] || {};
        return Object.assign(clone(a), { namaCustomer: c.nama, ownerEmail: c.ownerEmail || '', jumlahAnggota: (c.members || []).length });
      }));
    },
    jumlahAksesMenunggu: function () { return wait(load().akses.filter(function (a) { return a.status === 'menunggu'; }).length); },
    putuskanAkses: function (x, setuju) {
      var d = load();
      d.akses.forEach(function (a) {
        if (a.id !== x.id) return;
        a.status = setuju ? 'disetujui' : 'ditolak';
        if (setuju) { var c = d.customers[a.customerId]; if (c) { if (!c.ownerUid) { c.ownerUid = a.uid; c.ownerEmail = a.email; } if (c.members.indexOf(a.uid) < 0) c.members.push(a.uid); } }
      });
      save(); return wait();
    },
    daftarStaf: function () {
      var d = load(), out = [];
      Object.keys(d.users).forEach(function (k) { var u = d.users[k]; if (u.role) out.push({ id: k, role: u.role, kode: u.kode || [], email: u.email, nama: (u.profil || {}).nama }); });
      return wait(out);
    },
    cariAkun: function (email) {
      var d = load(), e = String(email || '').trim().toLowerCase();
      for (var k in d.users) if (d.users[k].email === e) return wait({ uid: k, email: d.users[k].email, nama: (d.users[k].profil || {}).nama || '' });
      return wait(null);
    },
    simpanStaf: function (uid, data) { var u = load().users[uid]; if (u) { u.role = data.role; u.kode = data.kode || []; save(); } return wait(); },
    hapusStaf: function (uid) { var u = load().users[uid]; if (u) { delete u.role; delete u.kode; save(); } return wait(); },
    kodeMarketing: function () {
      var d = load(), n = {};
      Object.keys(d.mk).forEach(function (l) { n[d.mk[l]] = (n[d.mk[l]] || 0) + 1; });
      return wait(Object.keys(n).sort().map(function (k) { return { kode: k, n: n[k] }; }));
    },
    pengaturan: function () { return wait(Object.assign({}, load().pengaturan || {})); },
    simpanPengaturan: function (p) { var d = load(); d.pengaturan = Object.assign(d.pengaturan || {}, p); save(); return wait(); },
    kirimHargaPenawaran: function (id, data) {
      var d = load(); d.penawaran.forEach(function (x) { if (x.id === id) { Object.assign(x, data); x.diubah = Date.now(); } }); save(); return wait();
    },
    ubahPenawaran: function (id, items, catatan) {
      var d = load(); d.penawaran.forEach(function (x) { if (x.id === id && x.status === 'Diajukan') { x.items = items; x.catatan = catatan; x.diubah = Date.now(); } }); save(); return wait();
    },
    // khusus uji: jadikan akun yang sedang masuk sebagai staf (null = kembali pelanggan)
    _ujiJadiStaf: function (role, kode) { var u = cur(); if (u) { u.role = role === null ? null : (role || 'pemilik'); u.kode = kode || []; save(); } },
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
        x.status = 'Penawaran biaya'; x.biaya = 1850000; x.ketBiaya = 'Ganti IGBT dan kapasitor DC link. Garansi perbaikan 3 bulan.';
        x.riwayat = [{ status: 'Diajukan', waktu: x.dibuat }, { status: 'Unit diterima', waktu: Date.now() }, { status: 'Pemeriksaan', waktu: Date.now() }, { status: 'Penawaran biaya', waktu: Date.now() }];
      });
      save();
    },
  };
})();
