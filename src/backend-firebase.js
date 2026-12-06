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
  initializeFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where,
  serverTimestamp, limit,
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
let STAF = { uid: null, role: null };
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
      dibuat: serverTimestamp(),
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
    const s = await getDoc(doc(db, 'users', auth.currentUser.uid));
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
      let role = null;
      try { const s = await getDoc(doc(db, 'staff', u.uid)); role = s.exists() ? (s.data().role || 'staf') : null; } catch (e) { role = null; }
      STAF = { uid: u.uid, role };
    }
    return STAF.role;
  }),
  // Cari di salinan penjualan staf (hargaJual): ID customer, serial, invoice, No PO, atau awal nama customer
  cariPenjualan: (teks) => run(async () => {
    const t = String(teks || '').trim();
    if (!t) return [];
    const U = t.toUpperCase(), col = collection(db, 'hargaJual'), sn = U.replace(/[^A-Z0-9]/g, '');
    const qs = [
      query(col, where('customerId', '==', U.replace(/\s+/g, '').replace(/\//g, '_')), limit(BATAS_CARI)),
      query(col, where('invoice', '==', U), limit(BATAS_CARI)),
      query(col, where('noPo', '==', t), limit(BATAS_CARI)),
      query(col, where('tipe', '==', t), limit(BATAS_CARI)),
      query(col, where('namaCustomer', '>=', U), where('namaCustomer', '<=', U + '\uf8ff'), limit(BATAS_CARI)),
    ];
    if (sn) qs.push(query(col, where('serials', 'array-contains', sn), limit(BATAS_CARI)));
    const hasil = {};
    for (const snap of await Promise.all(qs.map((q) => getDocs(q)))) snap.docs.forEach((d) => { hasil[d.id] = plain(d); });
    return Object.values(hasil);
  }),
  ringkasanCustomer: () => run(async () => {
    const s = await getDoc(doc(db, 'ringkasan', 'customer'));
    return s.exists() && Array.isArray(s.data().daftar) ? s.data().daftar : null;
  }),
  // Staf: indeks serial [{sn, tipe, cid}] untuk saran ketik (1 dokumen, disimpan selama sesi)
  indeksSerial: () => run(async () => {
    if (!SERIAL) {
      const s = await getDoc(doc(db, 'ringkasan', 'serial'));
      SERIAL = (s.exists() && Array.isArray(s.data().daftar) ? s.data().daftar : []).map((r) => {
        const [sn, tipe, cid] = String(r).split('\t');
        return { sn, tipe, cid };
      });
    }
    return SERIAL;
  }),
  penjualanCustomer: (cid) => run(async () =>
    (await getDocs(query(collection(db, 'hargaJual'), where('customerId', '==', cid)))).docs.map(plain)),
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
