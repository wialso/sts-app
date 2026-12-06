/**
 * Sinkron sheet "PJ LS" (spreadsheet PENJUALAN) ke Firestore aplikasi STS Surabaya.
 *
 * - Hanya MEMBACA sheet. Tidak mengubah isi sheet maupun AppSheet.
 * - Menulis ke Firestore: customers/{ID CUSTOMER} (nama), customerIds/{ID} (penanda), customers/{ID}/penjualan/{LABEL},
 *   hargaJual/{LABEL} (salinan lengkap + harga + nama customer, hanya bisa dibaca staf STS) dan produk/daftar (sheet UNIT_LS).
 * - Yang dikirim untuk pelanggan hanya: invoice, tanggal, No PO, kode & nama barang, deskripsi, jumlah,
 *   serial number. Harga satuan (HS, sebelum PPN) dipisah ke hargaJual. Kolom internal (marketing, komisi, poin,
 *   status bayar, subtotal, PPN, dll.) TIDAK dikirim.
 * - Daftar unit: sheet UNIT LS, kolom TYPE_UNIT dengan STATUS_UNIT = Yes. PL_UNIT (price list) TIDAK dikirim.
 * - Baris retur (TGL RETUR atau RETUR terisi) tidak dikirim, dan dihapus bila sebelumnya sudah terkirim.
 * - Hanya baris baru/berubah yang dikirim (hemat kuota Firestore).
 *
 * Fungsi yang dijalankan dari editor:
 *   cekData()        uji baca sheet, TIDAK menulis apa pun (lihat hasilnya di Log eksekusi)
 *   tesKoneksi()     uji akses ke Firestore (menulis lalu menghapus 1 dokumen uji)
 *   sinkronSekarang() kirim data penjualan + daftar unit
 *   sinkronProduk()  kirim daftar unit saja
 *   pasangJadwal()   sinkron otomatis tiap 1 jam
 *   hapusJadwal()    matikan sinkron otomatis (juga cek permintaan baru)
 *   cekPermintaanBaru() kirim email ke EMAIL_PEMILIK bila ada permintaan ID customer, request perbaikan,
 *                    atau permintaan penawaran baru (dijadwalkan tiap 15 menit oleh pasangJadwal)
 *   kirimNotifikasi() notifikasi push (Firebase Cloud Messaging) ke HP pelanggan dan staf saat status
 *                    perbaikan/penawaran/request berubah (dijadwalkan tiap 5 menit oleh pasangJadwal)
 *   resetStatus()    lupakan status sinkron, kirim ulang semua baris pada sinkron berikutnya
 */

var PROJECT_ID = 'sts-app-695b6';
var NAMA_SHEET = 'PJ LS';
var NAMA_SHEET_UNIT = 'UNIT_LS';
var EMAIL_PEMILIK = 'teamtigasts@gmail.com'; // penerima email pemberitahuan

// Judul kolom di baris 1 (huruf besar/kecil dan spasi di tepi diabaikan)
var KOLOM = {
  label: 'LABEL',
  invoice: 'NO INV',
  tanggal: 'TANGGAL INV',
  customer: 'ID CUSTOMER',
  nama: 'NAMA CUSTOMER',
  noPo: 'NO PO',
  kodeBarang: 'KODE BARANG',
  tipe: 'NAMA BARANG',
  qty: 'JUMLAH',
  tglRetur: 'TGL RETUR',
  retur: 'RETUR',
  harga: 'HS',
  deskripsi: 'KURS DOLLAR', // kolom AM: judulnya KURS DOLLAR tetapi berisi deskripsi barang
  serial: 'SERIAL NUMBER',
};

var BASE = 'https://firestore.googleapis.com/v1/projects/' + PROJECT_ID + '/databases/(default)/documents';
var DOCROOT = 'projects/' + PROJECT_ID + '/databases/(default)/documents';

// ---------------------------------------------------------------- menu di spreadsheet
function onOpen() {
  SpreadsheetApp.getUi().createMenu('STS App')
    .addItem('Sinkron ke aplikasi sekarang', 'sinkronSekarang')
    .addItem('Sinkron daftar unit saja', 'sinkronProduk')
    .addToUi();
}

// ---------------------------------------------------------------- baca sheet
function bacaSheet_() {
  var sh = SpreadsheetApp.getActive().getSheetByName(NAMA_SHEET);
  if (!sh) throw new Error('Sheet "' + NAMA_SHEET + '" tidak ditemukan.');
  var tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  var values = sh.getDataRange().getValues();
  var head = values[0].map(function (h) { return String(h).trim().toUpperCase(); });
  var idx = {};
  Object.keys(KOLOM).forEach(function (k) {
    var i = head.indexOf(KOLOM[k].toUpperCase());
    if (i < 0) throw new Error('Kolom "' + KOLOM[k] + '" tidak ditemukan di baris 1 sheet ' + NAMA_SHEET + '.');
    idx[k] = i;
  });
  idx.marketing = head.indexOf('MARKETING'); // opsional: kode sales (T1, T2, OMP, ...)
  return parseBaris_(values.slice(1), idx, tz);
}

/** Mengubah baris sheet menjadi data penjualan dan customer. Dipisah agar bisa diuji. */
function parseBaris_(rows, idx, tz) {
  var jual = {}, cust = {}, lewat = { kosong: 0, retur: 0, tanpaCustomer: 0, tanggal: 0, dobel: 0 };
  rows.forEach(function (r) {
    var label = teks_(r[idx.label]);
    if (!label) { lewat.kosong++; return; }
    if (teks_(r[idx.tglRetur]) || teks_(r[idx.retur])) { lewat.retur++; return; }
    var cid = idCustomer_(r[idx.customer]);
    if (!cid) { lewat.tanpaCustomer++; return; }
    var tgl = tanggal_(r[idx.tanggal], tz);
    if (!tgl) lewat.tanggal++;
    var id = label.replace(/\//g, '_');
    if (jual[id]) lewat.dobel++;
    jual[id] = {
      cid: cid,
      data: {
        label: label,
        invoice: teks_(r[idx.invoice]),
        tanggal: tgl,
        noPo: teks_(r[idx.noPo]),
        kodeBarang: teks_(r[idx.kodeBarang]),
        tipe: teks_(r[idx.tipe]),
        deskripsi: teks_(r[idx.deskripsi]),
        qty: angka_(r[idx.qty]),
        serials: serials_(r[idx.serial]),
      },
      harga: angka_(r[idx.harga]),
      mk: idx.marketing >= 0 ? kodeMarketing_(r[idx.marketing]) : '',
    };
    var nama = teks_(r[idx.nama]);
    if (nama) cust[cid] = nama; // baris terbawah (terbaru) menang
  });
  return { jual: jual, cust: cust, lewat: lewat };
}

/** Kode marketing: huruf besar, hanya huruf/angka (contoh "t1 " -> "T1"). */
function kodeMarketing_(v) { return teks_(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function teks_(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
function angka_(v) {
  if (typeof v === 'number') return v;
  var s = teks_(v).replace(/[^0-9,.-]/g, '');
  if (!s) return null;
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/[.,](?=\d{3}\b)/g, '');
  var n = Number(s);
  return isFinite(n) ? n : null;
}
function idCustomer_(v) { return teks_(v).toUpperCase().replace(/\s+/g, '').replace(/\//g, '_'); }
function pad_(n) { return (n < 10 ? '0' : '') + n; }
function tanggal_(v, tz) {
  if (v instanceof Date && !isNaN(v)) return tz ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : v.getFullYear() + '-' + pad_(v.getMonth() + 1) + '-' + pad_(v.getDate());
  var s = teks_(v), m;
  if ((m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(s))) return m[3] + '-' + pad_(+m[2]) + '-' + pad_(+m[1]); // hari/bulan/tahun
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return m[1] + '-' + pad_(+m[2]) + '-' + pad_(+m[3]);
  return '';
}
/** "50026705DA2_18112026 , G10125_20112026" -> ["50026705DA2", "G10125"]. Akhiran _tanggal masuk gudang dibuang. */
function serials_(v) {
  var out = [];
  String(v == null ? '' : v).split(/[,;\s]+/).forEach(function (p) {
    var s = p.trim().toUpperCase().replace(/_\d{5,8}$/, '').replace(/^[^A-Z0-9]+|[^A-Z0-9]+$/g, '');
    if (s && out.indexOf(s) < 0) out.push(s);
  });
  return out;
}

// ---------------------------------------------------------------- Firestore REST
function nilai_(v) {
  if (v === null || v === undefined || v === '') return { nullValue: null };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(nilai_) } };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  return { stringValue: String(v) };
}
function fields_(o) { var f = {}; Object.keys(o).forEach(function (k) { f[k] = nilai_(o[k]); }); return f; }
function minta_(method, url, body) {
  var res = UrlFetchApp.fetch(url, {
    method: method,
    contentType: 'application/json',
    payload: body ? JSON.stringify(body) : undefined,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Goog-User-Project': PROJECT_ID },
    muteHttpExceptions: true,
  });
  var code = res.getResponseCode();
  if (code >= 300) throw new Error('Firestore ' + code + ': ' + res.getContentText().slice(0, 500));
  return res.getContentText() ? JSON.parse(res.getContentText()) : {};
}
function commit_(writes) {
  for (var i = 0; i < writes.length; i += 400) minta_('post', BASE + ':commit', { writes: writes.slice(i, i + 400) });
}

// ---------------------------------------------------------------- status sinkron (disimpan di Script Properties)
function hash_(o) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(o))).slice(0, 12);
}
function muatStatus_() {
  var p = PropertiesService.getScriptProperties(), n = Number(p.getProperty('st_n') || 0), s = '';
  for (var i = 0; i < n; i++) s += p.getProperty('st_' + i) || '';
  try { return s ? JSON.parse(s) : {}; } catch (e) { return {}; }
}
function simpanStatus_(st) {
  var p = PropertiesService.getScriptProperties(), s = JSON.stringify(st), n = Number(p.getProperty('st_n') || 0), all = {}, k = 0;
  for (var i = 0; i < s.length; i += 8000) all['st_' + (k++)] = s.slice(i, i + 8000);
  all.st_n = String(k);
  for (var j = k; j < n; j++) p.deleteProperty('st_' + j);
  p.setProperties(all);
}
function resetStatus() { simpanStatus_({}); Logger.log('Status sinkron dikosongkan.'); }

// ---------------------------------------------------------------- fungsi utama
function cekData() {
  var d = bacaSheet_(), ids = Object.keys(d.jual);
  Logger.log('Baris penjualan siap kirim: ' + ids.length + ', customer: ' + Object.keys(d.cust).length);
  Logger.log('Dilewati: ' + JSON.stringify(d.lewat));
  ids.slice(-3).forEach(function (id) { Logger.log(d.jual[id].cid + ' / ' + id + ' -> ' + JSON.stringify(d.jual[id].data) + ' HS ' + d.jual[id].harga); });
  var u = bacaUnit_();
  Logger.log('Sheet unit: "' + u.sheet + '". Unit (STATUS_UNIT Yes): ' + u.tipe.length + ', dilewati: ' + JSON.stringify(u.lewat) + ', contoh: ' + u.tipe.slice(0, 5).join(' | '));
}

// ---------------------------------------------------------------- ringkasan untuk staf
/**
 * ringkasan/customer dan ringkasan/serial: semua data (pemilik, repair).
 * ringkasan/customer_{KODE} dan ringkasan/serial_{KODE}: per kode marketing (sales).
 * ringkasan/kode: daftar kode marketing + jumlah baris (untuk menu Pengaturan staf).
 * Masing-masing 1 dokumen (1 kali baca di aplikasi), dikirim hanya bila berubah.
 */
function sinkronRingkasan_(d) {
  var semua = Object.keys(d.jual), perKode = {};
  semua.forEach(function (id) { var mk = d.jual[id].mk; if (mk) (perKode[mk] = perKode[mk] || []).push(id); });
  var kodes = Object.keys(perKode).sort();
  var p = PropertiesService.getScriptProperties(), n = 0;
  n += tulisRingkasan_(p, 'customer', daftarCustomer_(d, semua));
  n += tulisRingkasan_(p, 'serial', daftarSerial_(d, semua));
  kodes.forEach(function (k) {
    n += tulisRingkasan_(p, 'customer_' + k, daftarCustomer_(d, perKode[k]));
    n += tulisRingkasan_(p, 'serial_' + k, daftarSerial_(d, perKode[k]));
  });
  n += tulisRingkasan_(p, 'kode', kodes.map(function (k) { return { kode: k, n: perKode[k].length }; }));
  // kode yang sudah tidak dipakai: hapus dokumennya
  var lama = (p.getProperty('kode_list') || '').split(',').filter(String), hapus = [];
  lama.forEach(function (k) { if (!perKode[k]) { hapus.push({ delete: DOCROOT + '/ringkasan/customer_' + k }, { delete: DOCROOT + '/ringkasan/serial_' + k }); p.deleteProperty('rk_customer_' + k); p.deleteProperty('rk_serial_' + k); } });
  if (hapus.length) commit_(hapus);
  p.setProperty('kode_list', kodes.join(','));
  Logger.log('Ringkasan: ' + n + ' dokumen diperbarui. Kode marketing: ' + (kodes.join(', ') || '(kolom MARKETING kosong / tidak ada)'));
}
function daftarCustomer_(d, ids) {
  var per = {};
  ids.forEach(function (id) {
    var j = d.jual[id], c = per[j.cid] || (per[j.cid] = { id: j.cid, nama: d.cust[j.cid] || '', n: 0, akhir: '' });
    c.n++;
    if (j.data.tanggal > c.akhir) c.akhir = j.data.tanggal;
  });
  return Object.keys(per).map(function (k) { return per[k]; })
    .sort(function (a, b) { return b.akhir.localeCompare(a.akhir) || a.id.localeCompare(b.id); });
}
/** "SERIAL\tTIPE\tIDCUSTOMER" untuk saran ketik */
function daftarSerial_(d, ids) {
  var seen = {}, out = [];
  ids.forEach(function (id) {
    var j = d.jual[id];
    (j.data.serials || []).forEach(function (sn) {
      var k = sn + '\t' + j.cid;
      if (!seen[k]) { seen[k] = 1; out.push(sn + '\t' + j.data.tipe + '\t' + j.cid); }
    });
  });
  return out.sort();
}
function tulisRingkasan_(p, nama, daftar) {
  var h = hash_(daftar);
  if (p.getProperty('rk_' + nama) === h) return 0;
  var ukuran = JSON.stringify(daftar).length;
  if (ukuran > 900000) { Logger.log('Ringkasan ' + nama + ' terlalu besar (' + ukuran + ' byte), tidak dikirim.'); return 0; }
  var nilai = { arrayValue: { values: daftar.map(function (c) { return typeof c === 'object' ? { mapValue: { fields: fields_(c) } } : nilai_(c); }) } };
  commit_([{ update: { name: DOCROOT + '/ringkasan/' + nama, fields: { daftar: nilai, jumlah: nilai_(daftar.length), diubah: nilai_(new Date().toISOString()) } } }]);
  p.setProperty('rk_' + nama, h);
  return 1;
}

// ---------------------------------------------------------------- daftar unit (sheet UNIT LS)
function bacaUnit_() {
  // Cari sheet bernama UNIT LS; bila tidak ada, sheet mana pun yang baris 1-nya berisi TYPE_UNIT dan STATUS_UNIT
  var ss = SpreadsheetApp.getActive(), sheets = [ss.getSheetByName(NAMA_SHEET_UNIT)].concat(ss.getSheets());
  for (var i = 0; i < sheets.length; i++) {
    var sh = sheets[i];
    if (!sh || sh.getLastRow() < 2) continue;
    var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim().toUpperCase(); });
    var iT = head.indexOf('TYPE_UNIT'), iS = head.indexOf('STATUS_UNIT');
    if (iT < 0 || iS < 0) continue;
    var u = parseUnit_(sh.getDataRange().getValues().slice(1), iT, iS);
    u.sheet = sh.getName();
    return u;
  }
  throw new Error('Sheet daftar unit tidak ditemukan: tidak ada sheet dengan kolom TYPE_UNIT dan STATUS_UNIT di baris 1.');
}
/** Ambil TYPE_UNIT yang STATUS_UNIT = Yes, tanpa duplikat, urut abjad. */
function parseUnit_(rows, iT, iS) {
  var seen = {}, out = [], lewat = { kosong: 0, tidakAktif: 0, dobel: 0 };
  rows.forEach(function (r) {
    var t = teks_(r[iT]);
    if (!t) { lewat.kosong++; return; }
    if (teks_(r[iS]).toUpperCase() !== 'YES') { lewat.tidakAktif++; return; }
    var k = t.toUpperCase();
    if (seen[k]) { lewat.dobel++; return; }
    seen[k] = 1; out.push(t);
  });
  out.sort(function (a, b) { return a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true }); });
  return { tipe: out, lewat: lewat };
}
/** Satu dokumen produk/daftar berisi array tipe: aplikasi cukup 1 kali baca. Dikirim hanya bila berubah. */
function sinkronProduk() {
  var u = bacaUnit_(), p = PropertiesService.getScriptProperties(), h = hash_(u.tipe);
  if (p.getProperty('produk_hash') === h) { Logger.log('Daftar unit tidak berubah (' + u.tipe.length + ' tipe).'); return; }
  commit_([{ update: { name: DOCROOT + '/produk/daftar', fields: fields_({ tipe: u.tipe, jumlah: u.tipe.length, diubah: new Date().toISOString() }) } }]);
  p.setProperty('produk_hash', h);
  Logger.log('Daftar unit dikirim: ' + u.tipe.length + ' tipe. Dilewati: ' + JSON.stringify(u.lewat));
}

function tesKoneksi() {
  var name = DOCROOT + '/settings/_tes_koneksi';
  commit_([{ update: { name: name, fields: fields_({ dari: 'Apps Script', waktu: new Date().toISOString() }) } }]);
  commit_([{ delete: name }]);
  Logger.log('Koneksi ke Firestore ' + PROJECT_ID + ' berhasil.');
}

function sinkronSekarang() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) { Logger.log('Sinkron lain sedang berjalan.'); return; }
  try {
    var d = bacaSheet_(), st = muatStatus_(), baru = {}, writes = [], n = { tulis: 0, hapus: 0, customer: 0, staf: 0 };
    Object.keys(d.cust).forEach(function (cid) {
      var key = 'C:' + cid, h = hash_(d.cust[cid]);
      baru[key] = h;
      if (st[key] !== h) {
        // hanya field "nama" yang diubah; ownerUid/members pelanggan tidak tersentuh
        writes.push({ update: { name: DOCROOT + '/customers/' + cid, fields: fields_({ nama: d.cust[cid] }) }, updateMask: { fieldPaths: ['nama'] } });
        n.customer++;
      }
      // penanda ID ada (tanpa data), agar aplikasi bisa memberi pesan "ID tidak ditemukan"
      baru['I:' + cid] = '1';
      if (st['I:' + cid] !== '1') writes.push({ update: { name: DOCROOT + '/customerIds/' + cid, fields: fields_({ ada: true }) } });
    });
    var baruMasuk = {}, adaStatus = Object.keys(st).length > 0; // baris baru untuk notifikasi
    Object.keys(d.jual).forEach(function (id) {
      if (adaStatus && !st['P:' + id]) { var jb = d.jual[id]; (baruMasuk[jb.cid] = baruMasuk[jb.cid] || []).push(jb.data); }
      // status per baris: <hash data pelanggan>|<ID customer>|<hash salinan staf>|<kode marketing>
      var j = d.jual[id], key = 'P:' + id, h = hash_({ cid: j.cid, data: j.data, harga: j.harga }) + '|' + j.cid, lama = (st[key] || '').split('|');
      if (lama[0] + '|' + lama[1] !== h) {
        var old = st[key];
        if (old && old.split('|')[1] !== j.cid) writes.push({ delete: DOCROOT + '/customers/' + old.split('|')[1] + '/penjualan/' + id });
        writes.push({ update: { name: DOCROOT + '/customers/' + j.cid + '/penjualan/' + id, fields: fields_(j.data) } });
        n.tulis++;
      }
      // Salinan lengkap untuk staf STS (termasuk harga dan nama customer), dicari per serial/ID/invoice.
      // Hanya staf yang boleh membaca. Status hash terpisah agar data pelanggan tidak ikut ditulis ulang.
      var staf = { customerId: j.cid, namaCustomer: d.cust[j.cid] || '', hargaSatuan: j.harga, marketing: j.mk };
      Object.keys(j.data).forEach(function (k) { staf[k] = j.data[k]; });
      var hh = hash_(staf).slice(0, 8);
      baru[key] = h + '|' + hh + '|' + j.mk;
      var ubahStaf = lama[2] !== hh || lama.length < 4;
      if (ubahStaf) { writes.push({ update: { name: DOCROOT + '/hargaJual/' + id, fields: fields_(staf) } }); n.staf++; }
      // salinan per kode marketing: jualSales/{KODE}/baris/{LABEL}, hanya sales dengan kode itu (dan pemilik/repair) yang bisa membaca
      if (lama[3] && lama[3] !== j.mk) writes.push({ delete: DOCROOT + '/jualSales/' + lama[3] + '/baris/' + id });
      if (j.mk && (ubahStaf || lama[3] !== j.mk)) writes.push({ update: { name: DOCROOT + '/jualSales/' + j.mk + '/baris/' + id, fields: fields_(staf) } });
    });
    Object.keys(st).forEach(function (key) {
      if (key.indexOf('P:') === 0 && !baru[key]) {
        writes.push({ delete: DOCROOT + '/customers/' + st[key].split('|')[1] + '/penjualan/' + key.slice(2) });
        writes.push({ delete: DOCROOT + '/hargaJual/' + key.slice(2) });
        var mkLama = st[key].split('|')[3];
        if (mkLama) writes.push({ delete: DOCROOT + '/jualSales/' + mkLama + '/baris/' + key.slice(2) });
        n.hapus++;
      }
    });
    if (writes.length > 18000) throw new Error('Terlalu banyak perubahan (' + writes.length + ') untuk kuota harian. Hubungi pengembang.');
    commit_(writes);
    simpanStatus_(baru);
    try { notifPenjualanBaru_(baruMasuk, d.cust); } catch (e) { Logger.log('Notifikasi penjualan dilewati: ' + e.message); }
    try { sinkronRingkasan_(d); } catch (e) { Logger.log('Ringkasan customer dilewati: ' + e.message); }
    try { sinkronProduk(); } catch (e) { Logger.log('Daftar unit dilewati: ' + e.message); }
    Logger.log('Selesai. Penjualan dikirim: ' + n.tulis + ', dihapus: ' + n.hapus + ', customer diperbarui: ' + n.customer + ', salinan staf: ' + n.staf + '. Dilewati: ' + JSON.stringify(d.lewat));
  } finally {
    lock.releaseLock();
  }
}

function pasangJadwal() {
  hapusJadwal();
  ScriptApp.newTrigger('sinkronSekarang').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('cekPermintaanBaru').timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger('kirimNotifikasi').timeBased().everyMinutes(5).create();
  Logger.log('Sinkron tiap 1 jam, email permintaan baru tiap 15 menit, notifikasi HP tiap 5 menit aktif.');
}
function hapusJadwal() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (['sinkronSekarang', 'cekPermintaanBaru', 'kirimNotifikasi'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
}

// ---------------------------------------------------------------- email pemberitahuan
/** Ambil dokumen koleksi yang dibuat setelah waktu tertentu (REST runQuery). */
function dokumenBaru_(koleksi, sejak, bidang) {
  bidang = bidang || 'dibuat';
  var res = minta_('post', BASE + ':runQuery', { structuredQuery: {
    from: [{ collectionId: koleksi }],
    where: { fieldFilter: { field: { fieldPath: bidang }, op: 'GREATER_THAN', value: { timestampValue: sejak } } },
    orderBy: [{ field: { fieldPath: bidang }, direction: 'ASCENDING' }],
    limit: 50,
  } });
  return (Array.isArray(res) ? res : []).filter(function (r) { return r.document; }).map(function (r) {
    var f = r.document.fields || {}, o = { _id: r.document.name.split('/').pop(), _name: r.document.name };
    Object.keys(f).forEach(function (k) { var v = f[k]; o[k] = v.stringValue != null ? v.stringValue : v.timestampValue || v.integerValue || v.doubleValue || (v.arrayValue ? (v.arrayValue.values || []).length : ''); });
    return o;
  });
}
/** Kirim email bila ada permintaan baru sejak pengecekan terakhir. */
function cekPermintaanBaru() {
  var p = PropertiesService.getScriptProperties(), sekarang = new Date().toISOString();
  var sejak = p.getProperty('notif_sejak');
  if (!sejak) { p.setProperty('notif_sejak', sekarang); Logger.log('Pengecekan pertama: mulai mencatat dari sekarang.'); return; }
  var akses = dokumenBaru_('accessRequests', sejak).filter(function (x) { return x.status === 'menunggu'; });
  var srv = dokumenBaru_('perbaikan', sejak), rfq = dokumenBaru_('penawaran', sejak), kjg = dokumenBaru_('requestKunjungan', sejak);
  var baris = [];
  if (akses.length) {
    baris.push('PERMINTAAN AKSES ID CUSTOMER (perlu persetujuan):');
    akses.forEach(function (x) { baris.push('- ' + x.customerId + ': ' + x.email + (x.nama ? ' (' + x.nama + (x.perusahaan ? ', ' + x.perusahaan : '') + ')' : '')); });
    baris.push('Buka aplikasi STS Surabaya > Persetujuan ID customer.', '');
  }
  if (srv.length) {
    baris.push('REQUEST PERBAIKAN BARU:');
    srv.forEach(function (x) { baris.push('- ' + x.no + ': ' + x.tipe + ' SN ' + x.serial + ' · ' + (x.perusahaan || x.nama || x.email) + (x.customerId ? ' (' + x.customerId + ')' : '')); });
    baris.push('');
  }
  if (rfq.length) {
    baris.push('PERMINTAAN PENAWARAN BARU:');
    rfq.forEach(function (x) { baris.push('- ' + x.no + ': ' + x.items + ' item · ' + (x.perusahaan || x.nama || x.email) + (x.customerId ? ' (' + x.customerId + ')' : '')); });
    baris.push('');
  }
  if (kjg.length) {
    baris.push('REQUEST KUNJUNGAN TEKNISI (calon pelanggan):');
    kjg.forEach(function (x) { baris.push('- ' + x.no + ': ' + x.perusahaan + ' · ' + x.cp + ' · WA ' + x.wa + '\n  ' + x.alamat + (x.lat ? '\n  https://www.google.com/maps?q=' + x.lat + ',' + x.lng : '')); });
    baris.push('');
  }
  var semua = akses.concat(srv, rfq, kjg);
  if (semua.length) {
    var judul = 'STS App: ' + [akses.length ? akses.length + ' permintaan ID customer' : '', srv.length ? srv.length + ' request perbaikan' : '', rfq.length ? rfq.length + ' permintaan penawaran' : '', kjg.length ? kjg.length + ' request kunjungan' : ''].filter(String).join(', ');
    MailApp.sendEmail(EMAIL_PEMILIK, judul, baris.join('\n') + '\nPesan otomatis dari Apps Script "Sinkron STS App".');
    Logger.log('Email dikirim: ' + judul);
  } else Logger.log('Tidak ada permintaan baru.');
  // waktu dokumen terakhir yang diproses (agar tidak ada yang terlewat)
  var akhir = semua.reduce(function (m, x) { return x.dibuat > m ? x.dibuat : m; }, sejak);
  p.setProperty('notif_sejak', akhir > sejak ? akhir : sekarang);
}

// ---------------------------------------------------------------- notifikasi HP (Firebase Cloud Messaging)
var LBL_SRV = {
  'Diajukan': 'Menunggu unit dikirim', 'Unit diterima': 'Unit sudah diterima STS Surabaya', 'Pemeriksaan': 'Unit sedang diperiksa teknisi',
  'Penawaran biaya': 'Menunggu persetujuan biaya perbaikan', 'Dalam perbaikan': 'Perbaikan sedang dikerjakan',
  'Selesai diperbaiki': 'Selesai diperbaiki, unit siap diambil atau dikirim', 'Unit dikembalikan': 'Unit dikembalikan',
  'Diserahkan': 'Selesai, unit sudah diserahkan', 'Dibatalkan': 'Dibatalkan',
};
var LBL_KJG = { 'Dihubungi': 'Sudah dihubungi STS Surabaya', 'Dijadwalkan': 'Kunjungan teknisi dijadwalkan', 'Selesai': 'Selesai', 'Dibatalkan': 'Dibatalkan' };

/** Nilai REST Firestore -> nilai JS (string, angka, array, map). */
function dariNilai_(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(dariNilai_);
  if ('mapValue' in v) { var o = {}, f = v.mapValue.fields || {}; Object.keys(f).forEach(function (k) { o[k] = dariNilai_(f[k]); }); return o; }
  return null;
}
function bacaDok_(path) {
  var res = UrlFetchApp.fetch(BASE + '/' + path, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Goog-User-Project': PROJECT_ID }, muteHttpExceptions: true });
  if (res.getResponseCode() === 404) return null;
  if (res.getResponseCode() >= 300) throw new Error('Firestore ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 300));
  var f = JSON.parse(res.getContentText()).fields || {}, o = {};
  Object.keys(f).forEach(function (k) { o[k] = dariNilai_(f[k]); });
  return o;
}
function daftarStaf_() {
  var res = minta_('post', BASE + ':runQuery', { structuredQuery: { from: [{ collectionId: 'staff' }], limit: 200 } });
  return (Array.isArray(res) ? res : []).filter(function (r) { return r.document; }).map(function (r) {
    var f = r.document.fields || {};
    return { uid: r.document.name.split('/').pop(), role: dariNilai_(f.role), kode: dariNilai_(f.kode) || [], email: dariNilai_(f.email) || '' };
  });
}
/** Kode marketing pemegang customer (dari ringkasan/customer_{KODE}). */
function kodeCustomer_(cid, cache) {
  if (!cache.kode) {
    cache.kode = {};
    var ks = (bacaDok_('ringkasan/kode') || {}).daftar || [];
    ks.forEach(function (k) {
      ((bacaDok_('ringkasan/customer_' + k.kode) || {}).daftar || []).forEach(function (c) { (cache.kode[c.id] = cache.kode[c.id] || []).push(k.kode); });
    });
  }
  return cache.kode[cid] || [];
}
/** Penerima staf: 'repair' | 'pemilik' | 'semua' | 'sales' (sesuai kode marketing customer) | 'oleh' (staf pengirim harga) */
function penerimaStaf_(jenis, x, cache) {
  var st = cache.staf || (cache.staf = daftarStaf_()), out = [];
  st.forEach(function (s) {
    var ok = s.role === 'pemilik';
    if (jenis === 'semua') ok = true;
    if (jenis === 'repair' && s.role === 'repair') ok = true;
    if (jenis === 'sales' || jenis === 'oleh') {
      if (!x.customerId) ok = true; // calon pelanggan tanpa ID: semua staf
      else if (s.role === 'sales') {
        var kc = kodeCustomer_(x.customerId, cache);
        if (s.kode.some(function (k) { return kc.indexOf(k) >= 0; })) ok = true;
      }
      if (jenis === 'oleh' && x.oleh && s.email && s.email.toLowerCase() === String(x.oleh).toLowerCase()) ok = true;
    }
    if (ok) out.push(s.uid);
  });
  return out;
}
/** Pelanggan penerima: pembuat dokumen + semua akun (members) yang terhubung ke ID Customer yang sama. */
function pelanggan_(x, cache) {
  var out = [x.uid];
  if (x.customerId) {
    cache.anggota = cache.anggota || {};
    if (!cache.anggota[x.customerId]) {
      var c = null; try { c = bacaDok_('customers/' + x.customerId); } catch (e) { c = null; }
      cache.anggota[x.customerId] = (c && c.members) || [];
    }
    out = out.concat(cache.anggota[x.customerId]);
  }
  return out;
}
function kirimFcm_(token, judul, isi, link) {
  var res = UrlFetchApp.fetch('https://fcm.googleapis.com/v1/projects/' + PROJECT_ID + '/messages:send', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: JSON.stringify({ message: {
      token: token,
      notification: { title: judul, body: isi },
      data: { link: link || '#/' },
      android: { priority: 'high', notification: { channel_id: 'sts', icon: 'ic_stat_sts', color: '#1d8a4a' } },
    } }),
  });
  var c = res.getResponseCode();
  if (c < 300) return 'ok';
  var t = res.getContentText();
  if (c === 404 || /UNREGISTERED|INVALID_ARGUMENT.*registration/i.test(t)) return 'invalid';
  Logger.log('FCM ' + c + ': ' + t.slice(0, 300));
  return 'error';
}
function kirimKe_(uids, judul, isi, link, n) {
  var sudah = {};
  uids.forEach(function (uid) {
    if (!uid || sudah[uid]) return;
    sudah[uid] = 1;
    var u = bacaDok_('users/' + uid), tokens = (u && u.fcmTokens) || [], buang = [];
    tokens.forEach(function (t) { var r = kirimFcm_(t, judul, isi, link); if (r === 'ok') n.kirim++; if (r === 'invalid') buang.push(t); });
    if (buang.length) commit_([{ transform: { document: DOCROOT + '/users/' + uid, fieldTransforms: [{ fieldPath: 'fcmTokens', removeAllFromArray: { values: buang.map(nilai_) } }] } }]);
  });
}
function tandai_(name, status) {
  commit_([{ update: { name: name, fields: { notif: nilai_(status) } }, updateMask: { fieldPaths: ['notif'] } }]);
}

/** Kirim notifikasi HP untuk perubahan sejak pengecekan terakhir. Dijadwalkan tiap 5 menit. */
function kirimNotifikasi() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    var p = PropertiesService.getScriptProperties(), mulai = new Date(), sejak = p.getProperty('push_sejak');
    if (!sejak) { p.setProperty('push_sejak', mulai.toISOString()); Logger.log('Notifikasi aktif mulai sekarang.'); return; }
    var cache = {}, n = { kirim: 0, kejadian: 0 };

    dokumenBaru_('perbaikan', sejak, 'diubah').forEach(function (x) {
      if (!x.status || x.notif === x.status) return;
      var link = '#/perbaikan/' + x._id, siapa = x.perusahaan || x.nama || x.email || '';
      if (x.status === 'Diajukan') kirimKe_(penerimaStaf_('repair', x, cache), 'Request perbaikan baru', x.no + ' · ' + x.tipe + ' SN ' + x.serial + ' · ' + siapa, link, n);
      else if (x.status === 'Penawaran disetujui' || x.status === 'Penawaran ditolak')
        kirimKe_(penerimaStaf_('repair', x, cache), 'Biaya perbaikan ' + (x.status === 'Penawaran disetujui' ? 'disetujui' : 'ditolak'), x.no + ' · ' + x.tipe + ' · ' + siapa, link, n);
      else kirimKe_(pelanggan_(x, cache), 'Perbaikan ' + x.no, (LBL_SRV[x.status] || x.status) + (x.status === 'Penawaran biaya' && x.biaya ? ': Rp ' + String(Math.round(Number(x.biaya))).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '') + ' · ' + x.tipe, link, n);
      tandai_(x._name, x.status); n.kejadian++;
    });

    dokumenBaru_('penawaran', sejak, 'diubah').forEach(function (x) {
      if (!x.status || x.notif === x.status) return;
      var link = '#/penawaran/' + x._id, siapa = x.perusahaan || x.nama || x.email || '';
      if (x.status === 'Diajukan') kirimKe_(penerimaStaf_('sales', x, cache), 'Permintaan penawaran baru', x.no + ' · ' + x.items + ' item · ' + siapa + (x.customerId ? ' (' + x.customerId + ')' : ''), link, n);
      else if (x.status === 'Penawaran dikirim') kirimKe_(pelanggan_(x, cache), 'Penawaran harga ' + x.no, 'Penawaran harga sudah dikirim STS Surabaya.', link, n);
      else if (x.status === 'Diterima' || x.status === 'Ditolak') kirimKe_(penerimaStaf_('oleh', x, cache), 'Penawaran ' + (x.status === 'Diterima' ? 'diterima' : 'ditolak'), x.no + ' · ' + siapa, link, n);
      tandai_(x._name, x.status); n.kejadian++;
    });

    dokumenBaru_('requestKunjungan', sejak, 'diubah').forEach(function (x) {
      if (!x.status || x.notif === x.status) return;
      var link = '#/request-kunjungan';
      if (x.status === 'Diajukan') kirimKe_(penerimaStaf_('semua', x, cache), 'Request kunjungan baru', x.perusahaan + ' · ' + x.cp + ' · WA ' + x.wa, link, n);
      else kirimKe_([x.uid], 'Request kunjungan ' + x.no, LBL_KJG[x.status] || x.status, link, n);
      tandai_(x._name, x.status); n.kejadian++;
    });

    dokumenBaru_('accessRequests', sejak, 'dibuat').forEach(function (x) {
      if (x.status !== 'menunggu' || x.notif === 'menunggu') return;
      kirimKe_(penerimaStaf_('pemilik', x, cache), 'Permintaan ID customer', x.customerId + ' · ' + x.email, '#/persetujuan', n);
      tandai_(x._name, 'menunggu'); n.kejadian++;
    });
    dokumenBaru_('accessRequests', sejak, 'diputus').forEach(function (x) {
      if (x.status === 'menunggu' || x.notif === x.status) return;
      kirimKe_([x.uid], 'ID Customer ' + x.customerId, x.status === 'disetujui' ? 'Permintaan akses disetujui. Riwayat pembelian sudah bisa dilihat.' : 'Permintaan akses tidak disetujui.', '#/riwayat', n);
      tandai_(x._name, x.status); n.kejadian++;
    });

    // mundur 2 menit agar perubahan yang tercatat bersamaan tidak terlewat (penanda "notif" mencegah kirim ganda)
    p.setProperty('push_sejak', new Date(mulai.getTime() - 120000).toISOString());
    if (n.kejadian) Logger.log('Notifikasi: ' + n.kejadian + ' kejadian, ' + n.kirim + ' terkirim.');
  } finally {
    lock.releaseLock();
  }
}

/** Notifikasi pembelian baru (dari sinkron PJ LS, tiap 1 jam): akun dalam ID Customer per invoice, staf satu ringkasan. */
function notifPenjualanBaru_(baruMasuk, namaCust) {
  var cids = Object.keys(baruMasuk);
  if (!cids.length) return;
  var total = cids.reduce(function (a, c) { return a + baruMasuk[c].length; }, 0);
  if (total > 300) { Logger.log('Baris baru ' + total + ' (sinkron ulang?), notifikasi dilewati.'); return; }
  var cache = {}, n = { kirim: 0 }, nInv = 0;
  cids.forEach(function (cid) {
    var inv = {};
    baruMasuk[cid].forEach(function (r) { var k = r.invoice || r.label; (inv[k] = inv[k] || []).push(r); });
    var anggota = pelanggan_({ customerId: cid }, cache).filter(Boolean);
    Object.keys(inv).forEach(function (k) {
      nInv++;
      if (!anggota.length) return;
      var rs = inv[k], isi = rs.slice(0, 3).map(function (r) { return (r.qty ? r.qty + '× ' : '') + r.tipe; }).join(', ') + (rs.length > 3 ? ' dan ' + (rs.length - 3) + ' lainnya' : '');
      kirimKe_(anggota, 'Pembelian baru ' + k, isi, '#/riwayat', n);
    });
  });
  kirimKe_(penerimaStaf_('semua', {}, cache), 'Penjualan baru', nInv + ' invoice dari ' + cids.length + ' customer: ' +
    cids.slice(0, 3).map(function (c) { return namaCust[c] || c; }).join(', ') + (cids.length > 3 ? ', …' : ''), '#/riwayat', n);
  Logger.log('Notifikasi penjualan baru: ' + nInv + ' invoice, ' + n.kirim + ' terkirim.');
}
