/**
 * Sinkron sheet "WO DETAIL" (spreadsheet WORK ORDER) ke Firestore aplikasi STS Surabaya:
 * menu "Riwayat kunjungan teknisi".
 *
 * Dipasang di spreadsheet WORK ORDER (Ekstensi > Apps Script), dengan akun yang menjadi anggota
 * proyek Firebase sts-app-695b6 (role Editor). Hanya MEMBACA sheet.
 *
 * Menulis:
 *   customers/{ID CUSTOMER}/kunjungan/{ID DETAIL}  dibaca akun pelanggan pemilik ID tersebut
 *   kunjunganSemua/{ID DETAIL}                     dibaca semua staf STS
 *   ringkasan/kunjungan                            daftar customer + 30 kunjungan terbaru (staf)
 * Yang dikirim hanya kolom: ID DETAIL, WO NO, ID CUSTOMER, CUSTOMER, ENGINEER, JOB DESCRIPTION,
 * JOB DESCRIPTION DETAIL, SALES, SJR REFERENCE, CP, PHONE, TYPE, ALAMAT, db_time, user_time.
 *
 * Fungsi: cekData (uji baca), sinkronKunjungan, pasangJadwal (tiap 1 jam), hapusJadwal, resetStatus.
 * Kunjungan baru dikirim sebagai notifikasi HP ke akun dalam ID Customer dan ringkasan ke semua staf.
 */

var PROJECT_ID = 'sts-app-695b6';
var NAMA_SHEET = 'WO DETAIL';

var KOLOM = {
  id: 'ID DETAIL',
  wo: 'WO NO',
  customer: 'ID CUSTOMER',
  nama: 'CUSTOMER',
  engineer: 'ENGINEER',
  job: 'JOB DESCRIPTION',
  detail: 'JOB DESCRIPTION DETAIL',
  sales: 'SALES',
  sjr: 'SJR REFERENCE',
  cp: 'CP',
  phone: 'PHONE',
  type: 'TYPE',
  alamat: 'ALAMAT',
  waktu: 'DB_TIME',
  teknisi: 'USER_TIME',
};

var BASE = 'https://firestore.googleapis.com/v1/projects/' + PROJECT_ID + '/databases/(default)/documents';
var DOCROOT = 'projects/' + PROJECT_ID + '/databases/(default)/documents';

function onOpen() {
  SpreadsheetApp.getUi().createMenu('STS App')
    .addItem('Sinkron kunjungan ke aplikasi', 'sinkronKunjungan')
    .addToUi();
}

// ---------------------------------------------------------------- baca sheet
function bacaSheet_() {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(NAMA_SHEET);
  if (!sh) throw new Error('Sheet "' + NAMA_SHEET + '" tidak ditemukan.');
  var tz = ss.getSpreadsheetTimeZone(), values = sh.getDataRange().getValues();
  var head = values[0].map(function (h) { return String(h).trim().toUpperCase(); }), idx = {};
  Object.keys(KOLOM).forEach(function (k) {
    var i = head.indexOf(KOLOM[k]);
    if (i < 0) throw new Error('Kolom "' + KOLOM[k] + '" tidak ditemukan di baris 1 sheet ' + NAMA_SHEET + '.');
    idx[k] = i;
  });
  var out = {}, lewat = { kosong: 0, tanpaCustomer: 0, dobel: 0 };
  values.slice(1).forEach(function (r) {
    var id = teks_(r[idx.id]).replace(/\//g, '_');
    if (!id) { lewat.kosong++; return; }
    var cid = teks_(r[idx.customer]).toUpperCase().replace(/\s+/g, '').replace(/\//g, '_');
    if (!cid) { lewat.tanpaCustomer++; return; }
    if (out[id]) lewat.dobel++;
    out[id] = {
      idDetail: teks_(r[idx.id]),
      woNo: teks_(r[idx.wo]),
      customerId: cid,
      customer: teks_(r[idx.nama]),
      engineer: teks_(r[idx.engineer]),
      job: teks_(r[idx.job]),
      jobDetail: teks_(r[idx.detail]),
      sales: teks_(r[idx.sales]),
      sjr: teks_(r[idx.sjr]),
      cp: teks_(r[idx.cp]),
      phone: teks_(r[idx.phone]),
      type: teks_(r[idx.type]),
      alamat: teks_(r[idx.alamat]),
      waktu: waktu_(r[idx.waktu], tz),
      teknisi: teks_(r[idx.teknisi]),
    };
  });
  return { data: out, lewat: lewat };
}
function teks_(v) {
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v);
  return v == null ? '' : String(v).replace(/\s+/g, ' ').trim();
}
function pad_(n) { return (n < 10 ? '0' : '') + n; }
/** Tanggal + jam kunjungan -> "yyyy-MM-dd HH:mm" */
function waktu_(v, tz) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, tz, 'yyyy-MM-dd HH:mm');
  var s = teks_(v), m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})(?:\s+(\d{1,2})[:.](\d{2}))?/.exec(s);
  if (m) return m[3] + '-' + pad_(+m[2]) + '-' + pad_(+m[1]) + (m[4] ? ' ' + pad_(+m[4]) + ':' + m[5] : '');
  return s;
}

// ---------------------------------------------------------------- Firestore REST
function nilai_(v) {
  if (v === null || v === undefined || v === '') return { nullValue: null };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(nilai_) } };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'object') return { mapValue: { fields: fields_(v) } };
  return { stringValue: String(v) };
}
function fields_(o) { var f = {}; Object.keys(o).forEach(function (k) { f[k] = nilai_(o[k]); }); return f; }
function minta_(method, url, body) {
  var res = UrlFetchApp.fetch(url, {
    method: method, contentType: 'application/json', payload: body ? JSON.stringify(body) : undefined,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Goog-User-Project': PROJECT_ID },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() >= 300) throw new Error('Firestore ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 500));
  return res.getContentText() ? JSON.parse(res.getContentText()) : {};
}
function commit_(writes) {
  for (var i = 0; i < writes.length; i += 400) minta_('post', BASE + ':commit', { writes: writes.slice(i, i + 400) });
}

// ---------------------------------------------------------------- status sinkron (Script Properties)
function hash_(o) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(o))).slice(0, 10);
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
function resetStatus() { simpanStatus_({}); PropertiesService.getScriptProperties().deleteProperty('rk_hash'); Logger.log('Status sinkron dikosongkan.'); }

// ---------------------------------------------------------------- fungsi utama
function cekData() {
  var d = bacaSheet_(), ids = Object.keys(d.data);
  Logger.log('Kunjungan siap kirim: ' + ids.length + '. Dilewati: ' + JSON.stringify(d.lewat));
  ids.slice(-3).forEach(function (id) { Logger.log(id + ' -> ' + JSON.stringify(d.data[id])); });
}

function sinkronKunjungan() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) { Logger.log('Sinkron lain sedang berjalan.'); return; }
  try {
    var d = bacaSheet_(), st = muatStatus_(), baru = {}, writes = [], n = { tulis: 0, hapus: 0 }, kjgBaru = [], adaStatus = Object.keys(st).length > 0;
    Object.keys(d.data).forEach(function (id) {
      var x = d.data[id], h = hash_(x) + '|' + x.customerId, lama = st[id];
      baru[id] = h;
      if (lama === h) return;
      if (adaStatus && !lama) kjgBaru.push(x);
      if (lama && lama.split('|')[1] !== x.customerId) writes.push({ delete: DOCROOT + '/customers/' + lama.split('|')[1] + '/kunjungan/' + id });
      writes.push({ update: { name: DOCROOT + '/customers/' + x.customerId + '/kunjungan/' + id, fields: fields_(x) } });
      writes.push({ update: { name: DOCROOT + '/kunjunganSemua/' + id, fields: fields_(x) } });
      n.tulis++;
    });
    Object.keys(st).forEach(function (id) {
      if (baru[id]) return;
      writes.push({ delete: DOCROOT + '/customers/' + st[id].split('|')[1] + '/kunjungan/' + id });
      writes.push({ delete: DOCROOT + '/kunjunganSemua/' + id });
      n.hapus++;
    });
    if (writes.length > 18000) throw new Error('Terlalu banyak perubahan (' + writes.length + ') untuk kuota harian.');
    commit_(writes);
    simpanStatus_(baru);
    try { notifKunjunganBaru_(kjgBaru); } catch (e) { Logger.log('Notifikasi kunjungan dilewati: ' + e.message); }
    ringkasan_(d.data);
    Logger.log('Selesai. Kunjungan dikirim: ' + n.tulis + ', dihapus: ' + n.hapus + '. Dilewati: ' + JSON.stringify(d.lewat));
  } finally {
    lock.releaseLock();
  }
}

/** ringkasan/kunjungan: daftar customer (ID, nama, jumlah, terakhir) + 30 kunjungan terbaru, 1 kali baca di aplikasi staf */
function ringkasan_(data) {
  var per = {}, semua = Object.keys(data).map(function (id) { return data[id]; });
  semua.forEach(function (x) {
    var c = per[x.customerId] || (per[x.customerId] = { id: x.customerId, nama: x.customer, n: 0, akhir: '' });
    c.n++;
    if (x.waktu > c.akhir) { c.akhir = x.waktu; if (x.customer) c.nama = x.customer; }
  });
  var daftar = Object.keys(per).map(function (k) { return per[k]; }).sort(function (a, b) { return b.akhir.localeCompare(a.akhir); });
  var terbaru = semua.sort(function (a, b) { return b.waktu.localeCompare(a.waktu); }).slice(0, 30);
  var p = PropertiesService.getScriptProperties(), h = hash_([daftar, terbaru]);
  if (p.getProperty('rk_hash') === h) return;
  commit_([{ update: { name: DOCROOT + '/ringkasan/kunjungan', fields: fields_({ daftar: daftar, terbaru: terbaru, jumlah: semua.length, diubah: new Date().toISOString() }) } }]);
  p.setProperty('rk_hash', h);
}

function pasangJadwal() {
  hapusJadwal();
  ScriptApp.newTrigger('sinkronKunjungan').timeBased().everyHours(1).create();
  Logger.log('Sinkron kunjungan otomatis tiap 1 jam aktif.');
}
function hapusJadwal() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'sinkronKunjungan') ScriptApp.deleteTrigger(t); });
}

// ---------------------------------------------------------------- notifikasi HP (salinan fungsi dari SinkronPenjualan.gs)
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

function tglKunjungan_(w) {
  var m = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?/.exec(w || ''), b = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  return m ? +m[3] + ' ' + b[+m[2] - 1] + ' ' + m[1] + (m[4] ? ', ' + m[4] + '.' + m[5] : '') : (w || '');
}
/** Notifikasi kunjungan teknisi baru (tiap sinkron 1 jam): akun dalam ID Customer per kunjungan, staf satu ringkasan. */
function notifKunjunganBaru_(xs) {
  if (!xs.length) return;
  if (xs.length > 200) { Logger.log('Kunjungan baru ' + xs.length + ' (sinkron ulang?), notifikasi dilewati.'); return; }
  var cache = {}, n = { kirim: 0 }, cust = {};
  xs.forEach(function (x) {
    cust[x.customerId] = x.customer || x.customerId;
    var anggota = pelanggan_({ customerId: x.customerId }, cache).filter(Boolean);
    if (anggota.length) kirimKe_(anggota, 'Kunjungan teknisi ' + tglKunjungan_(x.waktu), (x.jobDetail || x.job) + (x.engineer ? ' · ' + x.engineer : ''), '#/kunjungan', n);
  });
  var cs = Object.keys(cust);
  kirimKe_(penerimaStaf_('semua', {}, cache), 'Kunjungan teknisi baru', xs.length + ' kunjungan: ' + cs.slice(0, 3).map(function (c) { return cust[c]; }).join(', ') + (cs.length > 3 ? ', …' : ''), '#/kunjungan', n);
  Logger.log('Notifikasi kunjungan baru: ' + xs.length + ' kunjungan, ' + n.kirim + ' terkirim.');
}
