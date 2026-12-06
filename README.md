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

Staf lain ditambahkan pemilik lewat menu **Pengaturan staf** di aplikasi (akun harus sudah daftar). Sales diberi kode MARKETING (kolom MARKETING sheet PJ LS) dan hanya melihat riwayat pembelian dengan kode itu. Semua staf punya akses yang sama di aplikasi:
riwayat pembelian semua customer termasuk harga (cari per ID, nama, serial, invoice, No. PO), semua request perbaikan
dan permintaan penawaran beserta data pelanggan. Hanya `pemilik` yang boleh mengubah koleksi `staff`.

### Susunan data
| Koleksi | Isi | Ditulis oleh |
|---|---|---|
| `users/{uid}` | Profil pelanggan | Pelanggan |
| `customers/{idCustomer}` | `nama`, `ownerUid`, `ownerEmail`, `members[]` | `nama` dari Apps Script; pelanggan hanya klaim pertama |
| `customers/{id}/penjualan/{LABEL}` | `invoice`, `tanggal` (YYYY-MM-DD), `noPo`, `kodeBarang`, `tipe`, `deskripsi`, `qty`, `serials[]` (tanpa harga) | Apps Script dari sheet PJ LS |
| `hargaJual/{LABEL}` | Salinan lengkap penjualan untuk staf: semua field penjualan + `customerId`, `namaCustomer`, `hargaSatuan` (sebelum PPN). Hanya staf yang bisa membaca | Apps Script |
| `accessRequests/{id}_{uid}` | Permintaan email tambahan ke ID customer | Pelanggan; disetujui pemilik |
| `perbaikan/{SRV-…}` | `serial`, `tipe`, `keluhan`, `status`, `catatan`, `biaya`, `ketBiaya`, `adaGambar`, `riwayat[{status,waktu,catatan,oleh}]`. Status: Diajukan, Unit diterima, Pemeriksaan, Penawaran biaya, Penawaran disetujui/ditolak (oleh pelanggan), Dalam perbaikan, Selesai diperbaiki, Unit dikembalikan, Diserahkan, Dibatalkan. Gambar penawaran di subkoleksi `lampiran/penawaran` (data URL JPEG < 1 MB) | Pelanggan buat dan setujui/tolak biaya; staf ubah progres |
| `ringkasan/customer` | `daftar[{id,nama,n,akhir}]`: semua customer untuk staf (1 kali baca) | Apps Script |
| `ringkasan/serial` | `daftar[]` "SERIAL\tTIPE\tIDCUSTOMER": saran ketik serial untuk staf | Apps Script |
| `penawaran/{uid}_{slot}` | `no` (RFQ-…), `slot` 1–10, `items[{tipe,qty,lainnya,harga,stok(ready/jakarta/indent),stokQty,ket}]`, `ppnPersen`, `berlaku`, `syarat`, `status`. Maksimal 10 permintaan per akun, 1–10 item per permintaan; pelanggan boleh hapus permanen | Pelanggan buat; sales/pemilik isi harga |
| `produk/daftar` | `tipe[]`, `jumlah` (pencarian tipe di penawaran) | Apps Script dari sheet UNIT LS (STATUS_UNIT = Yes) |
| `katalog/{x}` | `judul`, `kategori` (mis. Inverter, Servo, PLC), `jenis` (Katalog / User manual), `deskripsi`, `link` (URL PDF atau Google Drive), `gambar` (URL, boleh kosong), `urut` (angka), `aktif` (boolean, false = disembunyikan) | Pemilik (sementara lewat Firebase Console) |
| `promo/{x}` | `judul`, `jenis` (Event / Promo), `isi`, `mulai` dan `sampai` (YYYY-MM-DD), `tempat`, `link`, `gambar`, `aktif`. Lewat tanggal `sampai` otomatis tidak tampil | Pemilik (sementara lewat Firebase Console) |
| `staff/{uid}` | `role`: `pemilik` / `sales` / `repair`, `kode[]` (kode MARKETING untuk sales), `email`, `nama` | Pemilik, lewat menu Pengaturan staf |
| `jualSales/{KODE}/baris/{LABEL}` | Salinan penjualan per kode MARKETING; sales hanya membaca kode miliknya | Apps Script |
| `ringkasan/customer_{KODE}`, `ringkasan/serial_{KODE}`, `ringkasan/kode` | Ringkasan per kode marketing dan daftar kode | Apps Script |
| `customers/{id}/kunjungan/{ID DETAIL}` | Kunjungan teknisi: `woNo`, `job`, `jobDetail`, `engineer`, `teknisi` (user_time), `waktu` (db_time), `sales`, `sjr`, `cp`, `phone`, `type`, `alamat` | Apps Script WORK ORDER |
| `kunjunganSemua/{ID DETAIL}`, `ringkasan/kunjungan` | Salinan semua kunjungan dan ringkasan untuk staf | Apps Script WORK ORDER |
| `requestKunjungan/{KJG-…}` | Request kunjungan calon pelanggan: `perusahaan`, `wa`, `cp`, `alamat`, `lat`, `lng`, `keperluan`, `status` (Diajukan, Dihubungi, Dijadwalkan, Selesai, Dibatalkan) | Pelanggan tanpa ID Customer buat; staf ubah status |
| `settings/umum` | `ppnPersen`, `syarat` (nilai awal form penawaran) | Staf |


## Sinkron penjualan dari Google Sheet

`apps-script/SinkronPenjualan.gs` dipasang di spreadsheet PENJUALAN (Ekstensi > Apps Script) dengan akun pemilik sheet,
yang harus menjadi anggota proyek Firebase (role Editor). Skrip membaca sheet `PJ LS` berdasarkan judul kolom,
melewati baris retur, membuang akhiran `_tanggal` di serial number, lalu menulis hanya baris yang berubah.
Kolom internal (marketing, komisi, poin, status bayar, subtotal, PPN) tidak dikirim.

Harga satuan (HS) ditulis terpisah ke `hargaJual` agar tidak bisa dibaca akun pelanggan.

Daftar unit untuk penawaran dibaca dari sheet `UNIT_LS` (kolom `TYPE_UNIT`, hanya `STATUS_UNIT` = Yes; `PL_UNIT` tidak dikirim)
dan disimpan sebagai satu dokumen `produk/daftar`, ikut terkirim saat `sinkronSekarang` bila berubah.

Email pemberitahuan: `cekPermintaanBaru` mengirim email ke `EMAIL_PEMILIK` (teamtigasts@gmail.com) bila ada permintaan ID customer,
request perbaikan, atau permintaan penawaran baru. `pasangJadwal` menjadwalkannya tiap 15 menit.

Fungsi: `cekData` (uji baca, tanpa menulis), `tesKoneksi`, `sinkronSekarang`, `sinkronProduk` (daftar unit saja), `pasangJadwal` (tiap jam), `hapusJadwal`, `resetStatus`.

## Mengisi katalog dan event/promo (sebelum ada halaman admin)
Firebase Console > Firestore Database > **Start collection** `katalog` (atau `promo`) > Document ID **Auto-ID** > isi field sesuai tabel
di atas (semua tipe string, kecuali `urut` number dan `aktif` boolean) > Save. Perubahan langsung tampil di aplikasi.

## Sinkron kunjungan teknisi (spreadsheet WORK ORDER)

`apps-script/kunjungan/SinkronKunjungan.gs` + `appsscript.json` dipasang di spreadsheet WORK ORDER (Ekstensi > Apps Script)
dengan akun yang menjadi anggota proyek Firebase (Editor). Membaca sheet `WO DETAIL` berdasarkan judul kolom.
Hanya kolom ID DETAIL, WO NO, ID CUSTOMER, CUSTOMER, ENGINEER, JOB DESCRIPTION, JOB DESCRIPTION DETAIL, SALES,
SJR REFERENCE, CP, PHONE, TYPE, ALAMAT, db_time, user_time yang dikirim. ID customer dijadikan huruf besar.

Fungsi: `cekData`, `sinkronKunjungan`, `pasangJadwal` (tiap jam), `hapusJadwal`, `resetStatus`.

## Notifikasi HP (Firebase Cloud Messaging)

- Aplikasi Android: plugin `@capacitor/push-notifications`, `resources/android/google-services.json` (disalin di CI),
  ikon `ic_stat_sts`, kanal `sts`. Setelah login dan izin notifikasi, token disimpan di `users/{uid}.fcmTokens` dan dihapus saat keluar.
- Pengirim: `kirimNotifikasi` di `SinkronPenjualan.gs`, tiap 5 menit (paket Spark, tanpa Cloud Functions). Membaca dokumen yang
  `diubah` sejak pengecekan terakhir, menandai `notif` = status yang sudah diberi tahu.
- Penerima: request perbaikan baru dan jawaban biaya -> repair + pemilik; perubahan status perbaikan dan harga penawaran dikirim -> pembuat + semua akun
  dalam ID Customer yang sama; status request kunjungan dan keputusan ID customer -> akun pembuat; permintaan penawaran baru -> sales dengan kode marketing customer
  + pemilik (tanpa ID Customer: semua staf); penawaran diterima/ditolak -> sales pengirim harga + sales kode + pemilik;
  request kunjungan baru -> semua staf; permintaan ID customer -> pemilik.
- Data baru dari sheet (ikut sinkron tiap 1 jam): penjualan baru PJ LS -> akun dalam ID Customer per invoice + ringkasan ke
  semua staf; kunjungan baru WO DETAIL -> akun dalam ID Customer per kunjungan + ringkasan ke semua staf. Sinkron pertama atau
  sinkron ulang (lebih dari 300/200 baris baru) tidak mengirim notifikasi.
