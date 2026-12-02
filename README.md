<div align="center">
  <h1><img src="./public/favicon.svg" alt="PARDALANI" width="36" height="36" align="absmiddle" />  PARDALANI</h1>

---

## Arsitektur Ekosistem

```mermaid
flowchart LR
    Coord["Koordinator Hub"] --> Admin["Pardalani Web Admin\nReact 19 + Leaflet\nPort 8444"]
    Courier["Kurir Lapangan"] --> Mobile["Pardalani Mobile\nReact 19 + Capacitor\nPort 8443 / APK"]

    Admin --> Map["OpenStreetMap + OSRM\nPeta & Jalur Jalan Asli"]
    Admin --> API["Backend API\nGo Fiber\nPort 8080"]
    Mobile --> API

    API --> Mongo["MongoDB\nPort 27017"]
    API --> Redis["Redis\nPort 6379"]
```

---

## Visual Armada Operasional

Tiga kategori armada utama yang dikelola secara otomatis oleh sistem berdasarkan kapasitas berat, dimensi barang, dan jam kerja shift:

<table>
  <tr>
    <td align="center" width="33%">
      <img src="./admin-web/public/vehicles/motor-bebek.jpg" alt="Motor Bebek" width="240" /><br />
      <strong>Motor Bebek</strong><br />
      <sub>Maks. 30 kg · 8 jam/shift · Paket Reguler & Prioritas</sub>
    </td>
    <td align="center" width="33%">
      <img src="./admin-web/public/vehicles/motor-matik.jpg" alt="Motor Matik" width="240" /><br />
      <strong>Motor Matik</strong><br />
      <sub>Maks. 25 kg · 8 jam/shift · Pengantaran Cepat & Gang Sempit</sub>
    </td>
    <td align="center" width="33%">
      <img src="./admin-web/public/vehicles/mobil-box.jpg" alt="Mobil Box" width="240" /><br />
      <strong>Mobil Box</strong><br />
      <sub>Maks. 150 kg · 8 jam/shift · Barang Besar & Kargo Hub</sub>
    </td>
  </tr>
</table>

---

## Struktur Monorepo

| Proyek                        | Direktori                   | Port Lokal                | Fungsi Utama                                                                             |
| :---------------------------- | :-------------------------- | :------------------------ | :--------------------------------------------------------------------------------------- |
| **Pardalani Web Admin** | `admin-web/`              | `http://localhost:8444` | Pusat kontrol hub, peta rute real-time, pembagian tugas, armada, SOP, dan manajemen akun |
| **Pardalani Mobile**    | `src/` &amp; `android/` | `http://localhost:8443` | Aplikasi asisten kurir harian (browser preview &amp; build native Android APK)           |
| **Backend API**         | `backend/`                | `http://localhost:8080` | Layanan API Go Fiber dengan penyimpanan MongoDB &amp; Redis                              |

```text
PARDALANI/
├── src/                # Source aplikasi Pardalani Mobile (Kurir)
├── android/            # Proyek native Android (Capacitor)
├── public/             # Aset statis Mobile (termasuk favicon)
├── admin-web/          # Proyek terisolasi Pardalani Web Admin
│   ├── public/         # Favicon & aset render studio armada
│   └── src/            # Halaman Overview, Dispatch, Fleet, SOP, Login, Account
└── backend/            # Server Go Fiber & Docker Compose (MongoDB + Redis)
```

---

## Alur Kerja Operasional

```mermaid
flowchart LR
    S1["1. Manifest Paket\nImport CSV / Input Manual\nSkenario 15 · 30 · 50"] --> S2["2. Pembagian Armada\nValidasi Kapasitas &\nShift 8 Jam Otomatis"]
    S2 --> S3["3. Pemetaan Rute\nJalur Jalan OSRM\nPorsea · Laguboti · Balige"]
    S3 --> S4["4. Kirim ke Kurir\nSinkron Tugas & Panduan\nSOP di Pardalani Mobile"]
```

---

## Ringkasan Fitur

| Pardalani Web Admin (`admin-web/`)                                                                                                                                        | Pardalani Mobile (`src/`)                                                                                                              |
| :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------- |
| **Ringkasan (Map Command Center):** Peta OSM + OSRM interaktif, filter zona/skenario, inspektor armada mengambang, grafik sparkline, dan kartu tiket pengiriman.      | **Asisten Kurir:** Navigasi cepat rute harian, draf pesan pelanggan, cek resi, dan bantuan operasional langsung dari layar ponsel. |
| **Pembagian Tugas (Editorial Bento):** Showcase kendaraan studio, timeline rute bertitik dengan ETA, peta fokus kurir, dan kartu manifest dengan pindah armada cepat. | **Audit Beban & Tugas:** Pemantauan paket, kapasitas bawaan, dan urutan pemberhentian koridor Toba secara ringkas.                 |
| **Armada &amp; Panduan SOP:** Pengaturan kapasitas/status kurir (Siap, Di Jalan, Istirahat) serta pencarian cepat SOP operasional.                                    | **Panduan SOP Lapangan:** Akses cepat aturan COD, barang rentan, dan prosedur pengiriman langsung saat bertugas.                   |
| **Autentikasi &amp; Profil:** Halaman login, status armada dinamis di topbar, unggah foto profil, dan manajemen akun pengelola depot.                                 | **Tema &amp; Native Android:** Mode Terang &amp; Gelap selaras Web Admin, siap di-build ke APK melalui Capacitor.                  |

---

## Cara Menjalankan

### 1. Pardalani Web Admin

```bash
npm --prefix admin-web install
npm --prefix admin-web run dev
```

Akses di `http://localhost:8444`.

**Akun Demo Login:**

| Peran           | Email                  | Kata Sandi   |
| :-------------- | :--------------------- | :----------- |
| Koordinator Hub | `admin@pardalani.id` | `admin123` |
| Supervisor Rute | `rahel@pardalani.id` | `rahel123` |
| Admin Gudang    | `arya@pardalani.id`  | `arya123`  |

### 2. Pardalani Mobile

**Mode Browser:**

```bash
npm install
npm run dev
```

Akses di `http://localhost:8443` (gunakan *Device Toolbar* browser untuk rasio layar ponsel).

**Build Native Android (Capacitor):**

```bash
npm run build:mobile
npm run open:android
```

### 3. Backend API (Opsional)

```bash
cd backend
docker compose up -d
go run main.go
```

Server API berjalan di `http://localhost:8080`.
