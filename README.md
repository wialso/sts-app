# STS Surabaya – Aplikasi

Simulator keypad inverter LS Electric (M100, SV-iS7) dari STS Surabaya, dibungkus menjadi aplikasi Android dengan Capacitor.
Simulator ini bukan perangkat lunak resmi LS Electric.

## Isi repo

| Folder / file | Isi |
|---|---|
| `web/` | Sumber halaman: `index.html` (menu aplikasi), `simulasi.html` (daftar simulator), `is7/`, `m100/`, `app/` (menu pelanggan), `3d/`, `img/` |
| `web/app/backend.js` | Backend UJI lokal (data di browser). Saat build diganti backend Firebase |
| `src/backend-firebase.js` | Backend Firebase (login, Firestore), dibundel esbuild ke `www/app/backend.js` |
| `firebase/firestore.rules` | Aturan keamanan Firestore, ditempel di Firebase Console |
| `scripts/build-www.mjs` | Menyalin `web/` ke `www/` untuk aplikasi: font lokal, tanpa Cloudflare, tombol Kembali Android |
| `resources/android/res/` | Ikon aplikasi dan layar pembuka |
| `capacitor.config.json` | ID dan nama aplikasi |
| `.github/workflows/android.yml` | Build APK otomatis setiap push ke `main` |

`www/`, `android/` dan `node_modules/` dibuat saat build dan tidak disimpan di repo.

## Mengambil APK

1. Buka tab **Actions** di GitHub, pilih run **Build Android** teratas yang bercentang hijau.
2. Di bagian **Artifacts**, unduh `sts-app-debug-<nomor>` (file zip berisi `app-debug.apk`).
3. Kirim `app-debug.apk` ke HP Android, buka, izinkan pemasangan dari sumber ini.

APK debug hanya untuk uji coba. Untuk Play Store dibutuhkan build rilis bertanda tangan (`.aab`).

## Menambah seri simulator

1. Taruh simulator di `web/<seri>/index.html` beserta asetnya.
2. Tautan kembali ke halaman utama: `href="../index.html"`.
3. Tautan kembali: `href="../simulasi.html"`.
4. Tambah kartu di `web/simulasi.html` dengan tautan `<seri>/index.html`.

## Firebase

Proyek: `sts-app-695b6` (paket Spark, Firestore `asia-southeast2`).

### Memasang aturan keamanan
Firebase Console > Firestore Database > tab **Rules** > hapus isi lama > tempel isi `firebase/firestore.rules` > **Publish**.
Ulangi setiap kali file ini berubah.

### Membuat akun pemilik pertama
1. Daftar di aplikasi dengan email pemilik dan verifikasi email.
2. Firebase Console > Authentication > Users: salin **User UID** email tersebut.
3. Firestore Database > **Start collection** `staff` > Document ID = UID tadi > field `role` (string) = `pemilik` > Save.

Staf lain (`sales`, `repair`) nanti ditambahkan dari halaman admin.

### Susunan data
| Koleksi | Isi | Ditulis oleh |
|---|---|---|
| `users/{uid}` | Profil pelanggan | Pelanggan |
| `customers/{idCustomer}` | `nama`, `ownerUid`, `ownerEmail`, `members[]` | Pemilik; pelanggan hanya klaim pertama |
| `customers/{id}/penjualan/{x}` | `tipe`, `serial`, `tanggal` (YYYY-MM-DD), `invoice`, `garansiBulan` | Pemilik (impor CSV) |
| `accessRequests/{id}_{uid}` | Permintaan email tambahan ke ID customer | Pelanggan; disetujui pemilik |
| `perbaikan/{SRV-…}` | Request perbaikan, `status`, `catatan`, `riwayat[]` | Pelanggan buat; repair/pemilik ubah |
| `penawaran/{RFQ-…}` | `items[{tipe,qty,lainnya,harga,ket}]`, `ppnPersen`, `berlaku`, `syarat`, `status` | Pelanggan buat; sales/pemilik isi harga |
| `produk/{x}` | `tipe`, `aktif` (dropdown penawaran) | Pemilik |
| `staff/{uid}` | `role`: `pemilik` / `sales` / `repair` | Pemilik |

