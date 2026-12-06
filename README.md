# STS Surabaya – Aplikasi

Simulator keypad inverter LS Electric (M100, SV-iS7) dari STS Surabaya, dibungkus menjadi aplikasi Android dengan Capacitor.
Simulator ini bukan perangkat lunak resmi LS Electric.

## Isi repo

| Folder / file | Isi |
|---|---|
| `web/` | Sumber halaman: `index.html` (halaman utama), `is7/`, `m100/`, `3d/`, `img/` |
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
3. Tambah kartu di `web/index.html` dengan tautan `<seri>/index.html`.
