// Backend Firebase untuk aplikasi STS Surabaya.
// Dibundel oleh scripts/build-www.mjs (esbuild) menjadi www/app/backend.js dan mengisi window.STS.
// Antarmuka harus sama dengan web/app/backend.js (versi uji lokal).
import { initializeApp } from 'firebase/app';
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, onAuthStateChanged,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendEmailVerification,
  sendPasswordResetEmail, signOut, reload, EmailAuthProvider, reauthenticateWithCredential, deleteUser,
} from 'firebase/auth';
import {
  initializeFirestore, doc, getDoc, getDocFromServer, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where,
  serverTimestamp, limit, arrayUnion, arrayRemove,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyDBeWB3QCeFYecj-3VnJy4nV715GeLEeQ8',
  authDomain: 'sts-app-695b6.firebaseapp.com',
  projectId: 'sts-app-695b6',
  storageBucket: 'sts-app-695b6.firebasestorage.app',
  messagingSenderId: '477516082127',
  appId: '1:477516082127:web:24103a51d594db3e5f00ba',
};

const app = initializeApp(firebaseConfig);
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
auth.languageCode = 'id';
const db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });

const ERR = {
  'auth/email-already-in-use': 'Email ini sudah terdaftar. Silakan masuk.',
  'auth/invalid-email': 'Format email tidak valid.',
  'auth/weak-password': 'Password minimal 6 karakter.',
  'auth/invalid-credential': 'Email atau password salah.',
  'auth/wrong-password': 'Email atau password salah.',
  'auth/user-not-found': 'Email atau password salah.',
  'auth/too-many-requests': 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.',
  'auth/network-request-failed': 'Tidak ada koneksi internet.',
  'auth/requires-recent-login': 'Untuk alasan keamanan, masuk ulang lalu coba lagi.',
  'permission-denied': 'Akses ditolak.',
  'unavailable': 'Tidak ada koneksi internet.',
};
function wrap(e) {
  const err = new Error(ERR[e && e.code] || (e && e.message) || 'Terjadi kesalahan.');
  err.code = e && e.code;
  return err;
}
async function run(fn) { try { return await fn(); } catch (e) { throw wrap(e); } }
// Baca dokumen LANGSUNG dari server dengan coba ulang. getDoc biasa, saat server belum terjangkau,
// bisa mengembalikan salinan lokal yang hanya berisi tulisan yang belum terkirim (mis. token notifikasi),
// sehingga profil tampak kosong. Saat aplikasi baru dibuka / baru login koneksi dan token kadang belum siap.
// Gagal terus = lempar error (bukan dianggap kosong).
async function getDocUlang(ref) {
  let err = null;
  for (let i = 0; i < 4; i++) {
    try { return await getDocFromServer(ref); } catch (e) {
      err = e;
      if (i === 1 && auth.currentUser) { try { await auth.currentUser.getIdToken(true); } catch (e2) { /* abaikan */ } }
      await new Promise((r) => setTimeout(r, 700 * (i + 1)));
    }
  }
  throw err;
}

function userInfo(u) { return u ? { uid: u.uid, email: u.email, emailVerified: u.emailVerified } : null; }
function toDate(v) { return v && typeof v.toDate === 'function' ? v.toDate() : (v ? new Date(v) : null); }
function plain(snap) {
  const d = snap.data();
  for (const k of ['dibuat', 'diubah', 'dijawab', 'diklaim']) if (k in d) d[k] = toDate(d[k]);
  for (const k of Object.keys(d)) if (d[k] && typeof d[k].toDate === 'function') d[k] = d[k].toDate();
  return { id: snap.id, ...d };
}
let PRODUK = null;
let SERIAL = null;
let STAF = { uid: null, role: null, kode: [] };
// sales hanya melihat data kode marketing miliknya; pemilik/repair semua (null)
async function kodeCakupan() { await window.STS.staf(); return STAF.role === 'sales' ? (STAF.kode || []) : null; }
function gabungRingkasan(lists) {
  const per = {};
  lists.flat().forEach((c) => {
    const x = per[c.id];
    if (!x) per[c.id] = { ...c };
    else { x.n += c.n; if (c.akhir > x.akhir) x.akhir = c.akhir; }
  });
  return Object.values(per).sort((a, b) => String(b.akhir).localeCompare(String(a.akhir)));
}
async function bacaDaftar(id) {
  const s = await getDoc(doc(db, 'ringkasan', id));
  return s.exists() && Array.isArray(s.data().daftar) ? s.data().daftar : null;
}
const BATAS_CARI = 300;
function byNewest(a, b) { return (b.dibuat || 0) - (a.dibuat || 0); }

window.STS = {
  mode: 'firebase',

  onAuth(cb) { return onAuthStateChanged(auth, (u) => cb(userInfo(u))); },
  user() { return userInfo(auth.currentUser); },

  daftar: (email, pass, profil) => run(async () => {
    const c = await createUserWithEmailAndPassword(auth, email, pass);
    await setDoc(doc(db, 'users', c.user.uid), {
      email, nama: profil.nama || '', perusahaan: profil.perusahaan || '', hp: profil.hp || '',
      idCustomer: profil.idCustomer || '', dibuat: serverTimestamp(),
    });
    await sendEmailVerification(c.user);
    return userInfo(c.user);
  }),
  masuk: (email, pass) => run(async () => userInfo((await signInWithEmailAndPassword(auth, email, pass)).user)),
  keluar: () => run(() => signOut(auth)),
  lupa: (email) => run(() => sendPasswordResetEmail(auth, email)),
  kirimVerifikasi: () => run(() => sendEmailVerification(auth.currentUser)),
  muatUlang: () => run(async () => {
    await reload(auth.currentUser);
    await auth.currentUser.getIdToken(true); // agar status verifikasi ikut ke aturan Firestore
    return userInfo(auth.currentUser);
  }),

  profil: () => run(async () => {
    const s = await getDocUlang(doc(db, 'users', auth.currentUser.uid));
    return s.exists() ? s.data() : {};
  }),
  simpanProfil: (p) => run(() => setDoc(doc(db, 'users', auth.currentUser.uid), {
    email: auth.currentUser.email, nama: p.nama || '', perusahaan: p.perusahaan || '', hp: p.hp || '',
    diubah: serverTimestamp(),
  }, { merge: true })),

  customersSaya: () => run(async () => {
    const q = query(collection(db, 'customers'), where('members', 'array-contains', auth.currentUser.uid));
    return (await getDocs(q)).docs.map(plain);
  }),
  permintaanAkses: () => run(async () => {
    const q = query(collection(db, 'accessRequests'), where('uid', '==', auth.currentUser.uid));
    return (await getDocs(q)).docs.map(plain).sort(byNewest);
  }),
  klaimCustomer: (cid, profil) => run(async () => {
    const u = auth.currentUser;
    try {
      await updateDoc(doc(db, 'customers', cid), {
        ownerUid: u.uid, ownerEmail: u.email, members: [u.uid], diklaim: serverTimestamp(),
      });
      return 'terhubung';
    } catch (e) {
      if (e.code !== 'permission-denied' && e.code !== 'not-found') throw e;
    }
    // Klaim gagal: ID tidak ada, atau sudah dimiliki akun lain.
    const ada = await getDoc(doc(db, 'customerIds', cid));
    if (!ada.exists()) {
      const e = new Error('ID Customer tidak ditemukan. Periksa kembali ID yang diberikan STS Surabaya.');
      e.code = 'sts/id-tidak-ada';
      throw e;
    }
    await setDoc(doc(db, 'accessRequests', cid + '_' + u.uid), {
      customerId: cid, uid: u.uid, email: u.email, nama: profil.nama || '', perusahaan: profil.perusahaan || '',
      status: 'menunggu', dibuat: serverTimestamp(),
    });
    return 'menunggu';
  }),
  penjualan: (cid) => run(async () => (await getDocs(collection(db, 'customers', cid, 'penjualan'))).docs.map(plain)),

  // Satu dokumen produk/daftar berisi array tipe (dari sheet UNIT LS lewat Apps Script)
  produk: () => run(async () => {
    if (!PRODUK) {
      const s = await getDoc(doc(db, 'produk', 'daftar'));
      PRODUK = s.exists() && Array.isArray(s.data().tipe) ? s.data().tipe : [];
    }
    return PRODUK.slice();
  }),

  // Katalog / user manual dan event & promo: boleh dibaca tanpa login
  katalog: () => run(async () => (await getDocs(collection(db, 'katalog'))).docs.map(plain)
    .filter((k) => k.aktif !== false && k.judul)),
  promo: () => run(async () => (await getDocs(collection(db, 'promo'))).docs.map(plain)
    .filter((k) => k.aktif !== false && k.judul)),

  buatPerbaikan: (data) => run(async () => {
    await setDoc(doc(db, 'perbaikan', data.no), {
      ...data, uid: auth.currentUser.uid, email: auth.currentUser.email, status: 'Diajukan',
      dibuat: serverTimestamp(), diubah: serverTimestamp(),
    });
    return data.no;
  }),
  perbaikanSaya: () => run(async () => {
    const q = query(collection(db, 'perbaikan'), where('uid', '==', auth.currentUser.uid));
    return (await getDocs(q)).docs.map(plain).sort(byNewest);
  }),

  // ID dokumen = <uid>_<slot 1..10>: aturan Firestore membatasi 10 permintaan tersimpan per akun
  buatPenawaran: (data) => run(async () => {
    await setDoc(doc(db, 'penawaran', auth.currentUser.uid + '_' + data.slot), {
      ...data, uid: auth.currentUser.uid, email: auth.currentUser.email, status: 'Diajukan',
      dibuat: serverTimestamp(), diubah: serverTimestamp(),
    });
    return data.no;
  }),
  penawaranSaya: () => run(async () => {
    const q = query(collection(db, 'penawaran'), where('uid', '==', auth.currentUser.uid));
    return (await getDocs(q)).docs.map(plain).sort(byNewest);
  }),
  // Pelanggan: setujui / tolak penawaran biaya perbaikan
  jawabPerbaikan: (no, status, riwayat) => run(() => updateDoc(doc(db, 'perbaikan', no), {
    status, riwayat, diubah: serverTimestamp(), dijawab: serverTimestamp(),
  })),
  jawabPenawaran: (id, status) => run(() => updateDoc(doc(db, 'penawaran', id), {
    status, diubah: serverTimestamp(), dijawab: serverTimestamp(),
  })),
  hapusPenawaran: (id) => run(() => deleteDoc(doc(db, 'penawaran', id))),

  // ----- staf STS (pemilik, sales, repair: akses sama) -----
  staf: () => run(async () => {
    const u = auth.currentUser;
    if (!u) return null;
    if (STAF.uid !== u.uid) {
      // Baca peran staf. Saat aplikasi baru dibuka koneksi/token login kadang belum siap: coba ulang,
      // dan bila tetap gagal lempar error TANPA menyimpan hasil, agar akun staf tidak dianggap pelanggan.
      const s = await getDocUlang(doc(db, 'staff', u.uid));
      const role = s.exists() ? (s.data().role || 'staf') : null;
      const kode = s.exists() && Array.isArray(s.data().kode) ? s.data().kode : [];
      STAF = { uid: u.uid, role, kode };
      SERIAL = null; // indeks serial tergantung cakupan akun
    }
    return STAF.role;
  }),
  kodeSaya: async () => { await window.STS.staf(); return (STAF.kode || []).slice(); },
  // Cari di salinan penjualan staf (hargaJual): ID customer, serial, invoice, No PO, atau awal nama customer
  cariPenjualan: (teks) => run(async () => {
    const t = String(teks || '').trim();
    if (!t) return [];
    const U = t.toUpperCase(), sn = U.replace(/[^A-Z0-9]/g, ''), kode = await kodeCakupan();
    const cols = kode ? kode.map((k) => collection(db, 'jualSales', k, 'baris')) : [collection(db, 'hargaJual')];
    const qs = [];
    for (const col of cols) qs.push(
      query(col, where('customerId', '==', U.replace(/\s+/g, '').replace(/\//g, '_')), limit(BATAS_CARI)),
      query(col, where('invoice', '==', U), limit(BATAS_CARI)),
      query(col, where('noPo', '==', t), limit(BATAS_CARI)),
      query(col, where('tipe', '==', t), limit(BATAS_CARI)),
      query(col, where('namaCustomer', '>=', U), where('namaCustomer', '<=', U + '\uf8ff'), limit(BATAS_CARI)),
      ...(sn ? [query(col, where('serials', 'array-contains', sn), limit(BATAS_CARI))] : []),
    );
    const hasil = {};
    for (const snap of await Promise.all(qs.map((q) => getDocs(q)))) snap.docs.forEach((d) => { hasil[d.id] = plain(d); });
    return Object.values(hasil);
  }),
  ringkasanCustomer: () => run(async () => {
    const kode = await kodeCakupan();
    if (!kode) return bacaDaftar('customer');
    const ls = await Promise.all(kode.map((k) => bacaDaftar('customer_' + k).catch(() => null)));
    return gabungRingkasan(ls.filter(Boolean));
  }),
  // Staf: indeks serial [{sn, tipe, cid}] untuk saran ketik (1 dokumen, disimpan selama sesi)
  indeksSerial: () => run(async () => {
    if (!SERIAL) {
      const kode = await kodeCakupan();
      const ls = kode ? await Promise.all(kode.map((k) => bacaDaftar('serial_' + k).catch(() => null))) : [await bacaDaftar('serial')];
      SERIAL = ls.filter(Boolean).flat().map((r) => {
        const [sn, tipe, cid] = String(r).split('\t');
        return { sn, tipe, cid };
      });
    }
    return SERIAL;
  }),
  penjualanCustomer: (cid) => run(async () => {
    const kode = await kodeCakupan();
    const cols = kode ? kode.map((k) => collection(db, 'jualSales', k, 'baris')) : [collection(db, 'hargaJual')];
    const snaps = await Promise.all(cols.map((c) => getDocs(query(c, where('customerId', '==', cid)))));
    return snaps.flatMap((sn) => sn.docs.map(plain));
  }),

  // ----- token notifikasi (Firebase Cloud Messaging) -----
  simpanToken: (token) => run(() => setDoc(doc(db, 'users', auth.currentUser.uid), { fcmTokens: arrayUnion(token) }, { merge: true })),
  hapusToken: (token) => run(() => updateDoc(doc(db, 'users', auth.currentUser.uid), { fcmTokens: arrayRemove(token) })),

  // ----- riwayat kunjungan teknisi -----
  kunjungan: (cid) => run(async () => (await getDocs(collection(db, 'customers', cid, 'kunjungan'))).docs.map(plain)),
  ringkasanKunjungan: () => run(async () => {
    const s = await getDoc(doc(db, 'ringkasan', 'kunjungan'));
    return s.exists() ? s.data() : null;
  }),
  kunjunganCustomer: (cid) => run(async () =>
    (await getDocs(query(collection(db, 'kunjunganSemua'), where('customerId', '==', cid)))).docs.map(plain)),
  cariKunjungan: (teks) => run(async () => {
    const t = String(teks || '').trim(), U = t.toUpperCase(), col = collection(db, 'kunjunganSemua');
    if (!t) return [];
    const qs = [where('woNo', '==', U), where('sjr', '==', t), where('customerId', '==', U.replace(/\s+/g, ''))]
      .map((w) => getDocs(query(col, w, limit(300))));
    const hasil = {};
    (await Promise.all(qs)).forEach((sn) => sn.docs.forEach((d) => { hasil[d.id] = plain(d); }));
    return Object.values(hasil);
  }),

  // ----- request kunjungan (calon pelanggan) -----
  buatRequestKunjungan: (data) => run(async () => {
    await setDoc(doc(db, 'requestKunjungan', data.no), {
      ...data, uid: auth.currentUser.uid, email: auth.currentUser.email, status: 'Diajukan',
      dibuat: serverTimestamp(), diubah: serverTimestamp(),
    });
    return data.no;
  }),
  requestKunjunganSaya: () => run(async () =>
    (await getDocs(query(collection(db, 'requestKunjungan'), where('uid', '==', auth.currentUser.uid)))).docs.map(plain).sort(byNewest)),
  semuaRequestKunjungan: () => run(async () => (await getDocs(collection(db, 'requestKunjungan'))).docs.map(plain).sort(byNewest)),
  statusRequestKunjungan: (no, status, catatan) => run(() => updateDoc(doc(db, 'requestKunjungan', no), {
    status, catatan: catatan || '', diubah: serverTimestamp(), oleh: auth.currentUser.email,
  })),
  hapusRequestKunjungan: (no) => run(() => deleteDoc(doc(db, 'requestKunjungan', no))),

  // ----- persetujuan ID customer (pemilik) -----
  aksesMenunggu: () => run(async () => {
    const xs = (await getDocs(query(collection(db, 'accessRequests'), where('status', '==', 'menunggu')))).docs.map(plain).sort(byNewest);
    for (const x of xs) {
      try { const c = await getDoc(doc(db, 'customers', x.customerId)); if (c.exists()) { x.namaCustomer = c.data().nama; x.ownerEmail = c.data().ownerEmail || ''; x.jumlahAnggota = (c.data().members || []).length; } } catch (e) {}
    }
    return xs;
  }),
  jumlahAksesMenunggu: () => run(async () => (await getDocs(query(collection(db, 'accessRequests'), where('status', '==', 'menunggu')))).size),
  putuskanAkses: (x, setuju) => run(async () => {
    if (setuju) {
      const ref = doc(db, 'customers', x.customerId), c = await getDoc(ref);
      const tanpaPemilik = !c.exists() || !c.data().ownerUid;
      await setDoc(ref, tanpaPemilik
        ? { ownerUid: x.uid, ownerEmail: x.email, members: arrayUnion(x.uid), diklaim: serverTimestamp() }
        : { members: arrayUnion(x.uid) }, { merge: true });
    }
    await updateDoc(doc(db, 'accessRequests', x.id), { status: setuju ? 'disetujui' : 'ditolak', diputus: serverTimestamp(), oleh: auth.currentUser.email });
  }),

  // ----- pengaturan staf (pemilik) -----
  daftarStaf: () => run(async () => {
    const xs = (await getDocs(collection(db, 'staff'))).docs.map(plain);
    for (const x of xs) {
      if (!x.email) { try { const u = await getDoc(doc(db, 'users', x.id)); if (u.exists()) { x.email = u.data().email; x.nama = x.nama || u.data().nama; } } catch (e) {} }
    }
    return xs;
  }),
  cariAkun: (email) => run(async () => {
    const e = String(email || '').trim();
    for (const v of [...new Set([e, e.toLowerCase()])]) {
      const r = await getDocs(query(collection(db, 'users'), where('email', '==', v), limit(1)));
      if (!r.empty) return { uid: r.docs[0].id, email: r.docs[0].data().email, nama: r.docs[0].data().nama || '' };
    }
    return null;
  }),
  simpanStaf: (uid, data) => run(() => setDoc(doc(db, 'staff', uid), { ...data, diubah: serverTimestamp() })),
  hapusStaf: (uid) => run(() => deleteDoc(doc(db, 'staff', uid))),
  kodeMarketing: () => run(async () => (await bacaDaftar('kode')) || []),
  pengaturan: () => run(async () => { const s = await getDoc(doc(db, 'settings', 'umum')); return s.exists() ? s.data() : {}; }),
  simpanPengaturan: (p) => run(() => setDoc(doc(db, 'settings', 'umum'), p, { merge: true })),

  // ----- penawaran: staf isi harga & stok; pelanggan ubah item sebelum dikonfirmasi -----
  kirimHargaPenawaran: (id, data) => run(() => updateDoc(doc(db, 'penawaran', id), { ...data, diubah: serverTimestamp() })),
  ubahPenawaran: (id, items, catatan) => run(() => updateDoc(doc(db, 'penawaran', id), { items, catatan, diubah: serverTimestamp() })),
  // Staf: ubah status/catatan/biaya perbaikan + tambah 1 riwayat
  updatePerbaikan: (no, patch, riwayat) => run(() => updateDoc(doc(db, 'perbaikan', no), {
    ...patch, riwayat, diubah: serverTimestamp(),
  })),
  simpanLampiran: (no, dataUrl) => run(() => setDoc(doc(db, 'perbaikan', no, 'lampiran', 'penawaran'), {
    data: dataUrl, dibuat: serverTimestamp(), oleh: auth.currentUser.email,
  })),
  lampiran: (no) => run(async () => {
    const s = await getDoc(doc(db, 'perbaikan', no, 'lampiran', 'penawaran'));
    return s.exists() ? s.data().data : null;
  }),
  // pemilik: hapus tiket perbaikan beserta lampirannya
  hapusPerbaikan: (no) => run(async () => {
    await deleteDoc(doc(db, 'perbaikan', no, 'lampiran', 'penawaran'));
    await deleteDoc(doc(db, 'perbaikan', no));
  }),
  semuaPerbaikan: () => run(async () => (await getDocs(collection(db, 'perbaikan'))).docs.map(plain).sort(byNewest)),
  semuaPenawaran: () => run(async () => (await getDocs(collection(db, 'penawaran'))).docs.map(plain).sort(byNewest)),

  hapusAkun: (pass) => run(async () => {
    const u = auth.currentUser;
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, pass));
    await deleteDoc(doc(db, 'users', u.uid));
    await deleteUser(u);
  }),
};
window.dispatchEvent(new Event('sts-backend'));
