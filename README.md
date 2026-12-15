# Camera Stamp

Aplikasi kamera berbasis **Expo (React Native)** yang menempelkan **jam, lokasi, koordinat, temperatur, dan cuaca** langsung ke hasil foto, lalu menyimpannya sebagai satu gambar utuh ke galeri. Cocok untuk dokumentasi lapangan, laporan kerja, dan bukti kehadiran.

**Nama:** Jaffna Naufal Safaraz  
**NIM/NIS:** (41155050240003)

> Cuaca diambil dari [Open-Meteo](https://open-meteo.com/) secara gratis, **tanpa API key**.

## Unduh APK

[![Unduh APK](https://img.shields.io/badge/Unduh-APK_Android-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://github.com/USERNAME/CameraStamp/releases/latest)

Unduh versi terbaru di halaman **[Releases](https://github.com/USERNAME/CameraStamp/releases/latest)**, lalu pilih file `CameraStamp-v1.0.0.apk` di bagian **Assets**.

**Cara pasang:**
1. Unduh file APK di HP Android Anda.
2. Buka file tersebut. Jika diminta, izinkan **Instal dari sumber tidak dikenal** untuk browser atau file manager yang dipakai.
3. Jika muncul peringatan Google Play Protect, pilih **Tetap instal**. Peringatan ini muncul karena aplikasi tidak dipasang lewat Play Store.
4. Buka **Camera Stamp**, lalu berikan izin kamera, lokasi, dan foto.

Persyaratan: Android 7.0 (API 24) atau lebih baru.

## Fitur

- Foto dengan stempel otomatis: tanggal & jam, alamat (jalan, kecamatan, kota), koordinat GPS, temperatur, dan kondisi cuaca
- Stempel digabung permanen ke gambar (bukan overlay terpisah)
- Catatan teks opsional yang ikut tercetak di foto
- Flash (Off / On / Auto)
- Zoom preset 1x, 2x, 3x
- Ganti kamera depan/belakang
- Refresh info lokasi & cuaca manual
- Simpan langsung ke galeri (khusus izin foto, tanpa izin audio/video)
- Riwayat foto di dalam aplikasi (grid, detail, bagikan, hapus), tersimpan walau aplikasi ditutup
- Menu Bagikan sebagai cadangan jika izin galeri tidak tersedia (misalnya di Expo Go)

## Teknologi

| Kebutuhan | Package |
|---|---|
| Framework | Expo (SDK 58), React Native, TypeScript |
| Kamera | `expo-camera` |
| Lokasi & alamat | `expo-location` |
| Simpan ke galeri | `expo-media-library` |
| Gabung foto + stempel | `react-native-view-shot` |
| Bagikan file | `expo-sharing` |
| Riwayat | `@react-native-async-storage/async-storage`, `expo-file-system` |
| Area aman layar | `react-native-safe-area-context` |
| Cuaca | Open-Meteo API (tanpa API key) |

## Prasyarat

- [Node.js](https://nodejs.org/) (disarankan versi LTS)
- HP Android dengan aplikasi **Expo Go** (untuk uji cepat), atau APK hasil build
- Akun [Expo](https://expo.dev/signup) (hanya diperlukan untuk build APK)

## Menjalankan di Lokal

```bash
# 1. Clone repo
git clone <url-repo-anda>
cd CameraStamp

# 2. Install dependensi
npm install

# 3. Jalankan
npx expo start
```

Scan QR yang muncul dengan Expo Go. Pastikan HP dan laptop berada di jaringan Wi-Fi yang sama. Jika tidak bisa terhubung, gunakan `npx expo start --tunnel`.

> **Catatan Expo Go (Android):** Expo Go membatasi akses Media Library, sehingga simpan langsung ke galeri bisa gagal. Dalam kasus ini aplikasi otomatis membuka menu Bagikan. Untuk simpan langsung ke galeri, gunakan APK (lihat bagian berikut) atau development build (`npx expo run:android`).

## Build APK

Build dijalankan di server Expo (EAS Build).

```bash
# 1. Install EAS CLI dan login
npm install -g eas-cli
eas login

# 2. Konfigurasi (sekali saja)
eas build:configure

# 3. Build APK
eas build -p android --profile preview
```

Pastikan `eas.json` memiliki profil `preview` yang menghasilkan APK:

```json
{
  "build": {
    "preview": {
      "distribution": "internal",
      "android": { "buildType": "apk" }
    }
  }
}
```

Setelah build selesai, unduh APK lewat link/QR yang ditampilkan, lalu pasang di HP (aktifkan **Instal dari sumber tidak dikenal** jika diminta).

## Hasil Uji APK

Pengujian dilakukan pada APK hasil build `preview` (bukan Expo Go).

### Lingkungan Uji

| Item | Keterangan |
|---|---|
| Perangkat | _isi, mis. Xiaomi Redmi Note 12_ |
| Versi Android | _isi, mis. Android 14_ |
| Versi aplikasi | 1.0.0 |
| Jenis build | APK (profil `preview`, EAS Build) |
| Tanggal uji | _isi, mis. 15 Desember 2026_ |

### Skenario Pengujian

Ganti ⬜ dengan ✅ (lulus) atau ❌ (gagal) sesuai hasil uji.

| No | Skenario | Hasil yang Diharapkan | Status |
|---|---|---|---|
| 1 | Buka aplikasi pertama kali | Meminta izin kamera dan lokasi saja (tanpa mikrofon/audio) | ⬜ |
| 2 | Lihat pratinjau kamera | Stempel jam, alamat, koordinat, dan cuaca tampil | ⬜ |
| 3 | Ambil foto dan tambah catatan | Catatan muncul di stempel pada foto | ⬜ |
| 4 | Simpan ke galeri | Foto tersimpan langsung ke galeri beserta stempelnya | ⬜ |
| 5 | Flash dan zoom | Mode flash berganti dan zoom 1x/2x/3x berfungsi | ⬜ |
| 6 | Ganti kamera depan/belakang | Kamera berpindah dengan benar | ⬜ |
| 7 | Riwayat foto | Foto tampil di riwayat dan masih ada setelah aplikasi dibuka ulang | ⬜ |
| 8 | Internet dimatikan | Aplikasi tidak crash, cuaca menampilkan "tidak tersedia" | ⬜ |

**Ringkasan:** 8 skenario, _isi_ lulus, _isi_ gagal.

### Screenshot

| Kamera + stempel | Preview + catatan | Hasil di galeri | Riwayat |
|---|---|---|---|
| <img src="docs/screenshots/01-kamera.png" width="170"> | <img src="docs/screenshots/02-catatan.png" width="170"> | <img src="docs/screenshots/03-galeri.png" width="170"> | <img src="docs/screenshots/04-riwayat.png" width="170"> |

Simpan 4 screenshot di folder `docs/screenshots/` dengan nama seperti di atas, lalu commit dan push agar tampil di sini.

## Izin yang Digunakan

| Izin | Kegunaan |
|---|---|
| Kamera | Mengambil foto |
| Lokasi (saat aplikasi digunakan) | Koordinat, alamat, dan cuaca |
| Foto/Galeri (hanya simpan foto) | Menyimpan hasil foto bersetempel |

Izin audio dan video **tidak digunakan** dan diblokir di `app.json`.

## Struktur Proyek

```
CameraStamp/
├── App.tsx        # Seluruh logika dan tampilan aplikasi
├── app.json       # Konfigurasi Expo, izin, dan plugin
├── eas.json       # Konfigurasi EAS Build
├── assets/        # Ikon dan gambar aplikasi
└── package.json
```

## Cara Kerja Singkat

1. `CameraView` menampilkan pratinjau kamera dengan kartu stempel di atasnya.
2. Koordinat diambil dengan `expo-location`, lalu diubah menjadi alamat lewat reverse geocoding.
3. Temperatur dan kode cuaca diambil dari Open-Meteo, lalu dipetakan ke label bahasa Indonesia.
4. Setelah foto diambil, foto dan kartu stempel dibungkus dalam satu `<View>`.
5. `react-native-view-shot` menangkap `<View>` itu menjadi satu gambar JPG.
6. Gambar disimpan ke galeri dengan `expo-media-library`, dan dicatat ke riwayat.

## Pemecahan Masalah

| Masalah | Solusi |
|---|---|
| Error `AUDIO permission not declared` | Jangan pakai `MediaLibrary.usePermissions()` tanpa opsi. Pakai `requestPermissionsAsync(true, ["photo"])` seperti di kode ini |
| Layar kamera hitam | `CameraView` tidak mendukung children. Taruh overlay sebagai elemen terpisah di atas kamera |
| Cuaca selalu "tidak tersedia" | Pastikan URL `https://api.open-meteo.com/...` (pakai tanda hubung) dan internet aktif |
| Build gagal `ENOENT ... assets/icon.png` | Pastikan semua gambar di `app.json` ada di folder `assets/` dan nama filenya sama persis (huruf besar/kecil berpengaruh) |
| Error "gagal mengambil foto" saat tap cepat | Tombol shutter sudah dikunci selama foto diproses |
| Simpan ke galeri gagal di Expo Go | Batasan Expo Go di Android. Gunakan APK atau development build |

## Privasi

- Koordinat lokasi dikirim hanya ke Open-Meteo untuk mengambil data cuaca.
- Foto dan riwayat disimpan di perangkat. Tidak ada data yang diunggah ke server lain.

## Pengembangan Lanjutan (Ide)

- Album khusus "CameraStamp" di galeri
- Koreksi tampilan kamera depan (mirror)
- Tema dan posisi stempel yang bisa diatur
- Nama proyek/petugas tetap yang otomatis muncul di semua foto

## Lisensi

Tambahkan lisensi sesuai kebutuhan (misalnya MIT) dengan membuat file `LICENSE` di root repo.
