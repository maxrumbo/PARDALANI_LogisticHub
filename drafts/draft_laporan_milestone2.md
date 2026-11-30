# Laporan Sintesis Milestone 2: Mesin Inferensi Batasan untuk Alokasi Armada Kurir Pengiriman Paket E-Commerce

**Mata Kuliah**: Kecerdasan Buatan  
**Topik**: *Constraint Satisfaction Problem* (CSP) Menggunakan Propagasi AC-3 dan Pencarian Backtracking MRV  
**Kelompok**: Grup 11  
**Anggota Tim**:
1. **Maxwell Rumahorbo** (Lead Developer & Technical Lead)
2. **Rahel Silaban** (AI Architect & Mathematical Formulation)
3. **Arya Sinambela** (Business Domain, QA, & Report Lead)

---

## Ringkasan Eksekutif

Pada Milestone 1, sistem berhasil menyelesaikan persoalan perutean optimal titik-ke-titik (*point-to-point shortest path*) menggunakan algoritma *Uniform Cost Search* (UCS) dan *A\* Search* pada topologi jaringan jalan nyata koridor Laguboti–Balige. Namun, dalam ekosistem logistik terintegrasi, penentuan rute fisik tidak dapat dilakukan sebelum menjawab pertanyaan fundamental pada fase pra-keberangkatan (*pre-dispatch*): **"Paket mana yang harus dialokasikan ke kurir mana, menggunakan kendaraan apa, sedemikian rupa sehingga tidak ada kurir yang kelebihan muatan, tidak ada pelanggaran jam kerja, dan seluruh batasan bisnis terpenuhi secara legal?"**

Milestone 2 menjawab tantangan tersebut dengan membangun **Mesin Inferensi Batasan (*Constraint Satisfaction Problem Solver*)**. Modul ini mengombinasikan algoritma propagasi konsistensi busur **AC-3 (*Arc Consistency Algorithm #3*)** untuk memangkas ruang pencarian secara apriori, serta algoritma **Backtracking Search** yang dipandu oleh heuristik **MRV (*Minimum Remaining Values*)** dan **LCV (*Least Constraining Value*)**. Sistem diuji menggunakan dataset riil e-commerce sebanyak 50 paket yang diadopsi dari distribusi tolok ukur (*benchmark*) logistik industri (Kaggle & Amazon Last-Mile Delivery) yang dipetakan pada simpul OpenStreetMap kawasan Toba. Seluruh pengujian otomatis mencakup kasus normal, kelebihan beban ekstrem (*over-capacity*), batas toleransi tepat (*borderline*), serta pelanggaran jam kerja berhasil divalidasi dengan tingkat keberhasilan 100%.

---

## 1. Latar Belakang & Domain Masalah Bisnis

### 1.1 Konteks Bisnis Logistik E-Commerce di Koridor Laguboti–Balige
Pertumbuhan penetrasi belanja daring di wilayah sub-urban dan pedesaan, khususnya di koridor Porsea–Laguboti–Balige (Kabupaten Toba), menghadirkan tantangan logistik *last-mile delivery* yang kompleks. Depot logistik (seperti JNE Hub Laguboti) setiap harinya menerima puluhan hingga ratusan paket dengan karakteristik muatan yang sangat heterogen, mulai dari dokumen ringan, pakaian, suku cadang mesin, hingga barang elektronik dan perabotan berukuran besar (*bulky goods*).

Secara operasional, penugasan paket ke kurir yang dilakukan secara manual atau berbasis aturan heuristik sederhana (*ad-hoc rules*) memiliki kelemahan fatal:
1. **Risiko Kelebihan Beban Muatan (*Over-Capacity*)**: Kurir sepeda motor sering kali dipaksakan membawa volume atau berat muatan yang melampaui batas rancang bangun kendaraan, meningkatkan risiko kecelakaan kerja dan kerusakan barang pelanggan.
2. **Pelanggaran Batas Jam Kerja (*Driver Fatigue & Overtime*)**: Ketidakmerataan alokasi paket menyebabkan sebagian kurir harus bekerja melebihi batas jam kerja reguler harian, yang memicu kelelahan ekstrem dan pelanggaran regulasi ketenagakerjaan.
3. **Ketidakcocokan Moda Angkutan (*Vehicle Incompatibility*)**: Penyerahan barang berukuran besar (misalnya kulkas atau genset) kepada kurir sepeda motor menyebabkan penolakan di lapangan (*failed pickup*) dan pembengkakan biaya operasional.

### 1.2 Regulasi dan Landasan Hukum Operasional
Sistem inferensi yang dibangun dirancang untuk menegakkan kepatuhan mutlak terhadap regulasi nyata:
- **Standar Keselamatan Transportasi Darat (Kemenhub RI)**: Pembatasan muatan maksimum aman kendaraan roda dua (Motor Bebek maksimal 15 kg, Motor Matik maksimal 20 kg) serta pengalihan muatan bervolume besar (>20 kg atau dimensi kubikal) secara eksklusif ke kendaraan roda empat (Mobil Box kapasitas 200 kg).
- **Regulasi Ketenagakerjaan (UU No. 13/2003 jo. UU No. 6/2023 Cipta Kerja)**: Batas waktu kerja normal kurir logistik ditetapkan maksimal 8 (delapan) jam per hari untuk 5 hari kerja seminggu, atau akumulasi durasi pelayanan dan perjalanan antar-titik yang tidak boleh melebihi ambang batas kelelahan fisik.

### 1.3 Arsitektur Dua Lapisan: Hubungan CSP (M2) dan A* (M1)
Sistem logistik cerdas ini mengadopsi arsitektur terpisah (*decoupled two-tier architecture*):
- **Lapisan 1 (Inference Engine / CSP — Milestone 2)**: Bertindak sebagai filter pra-keberangkatan (*pre-dispatch filter*). CSP menerima masukan seluruh paket masuk dan armada kurir yang bertugas, lalu menghasilkan penugasan kelompok paket yang 100% legal dan memenuhi batasan bisnis.
- **Lapisan 2 (Pathfinding Engine / A* — Milestone 1)**: Menerima daftar alamat tujuan yang sudah tervalidasi dari Lapisan 1 untuk setiap kurir, kemudian menghitung urutan kunjungan dan rute jaringan jalan terpendek dengan biaya bahan bakar (BBM) minimum.

---

## 2. Pemodelan Matematis Formal CSP

Permasalahan alokasi armada kurir dirumuskan secara formal ke dalam standar baku kecerdasan buatan triplet $\langle X, D, C \rangle$:

$$\mathcal{P} = \langle X, D, C \rangle$$

### 2.1 Himpunan Variabel Keputusan ($X$)
Setiap paket pengiriman e-commerce yang berada di hub depot logistik pada awal hari kerja didefinisikan sebagai variabel keputusan diskrit:

$$X = \{P_1, P_2, P_3, \dots, P_n\}$$

di mana $n$ adalah jumlah total paket yang harus diantar pada hari operasional tersebut. Setiap paket $P_i$ memiliki atribut tetap:
- $w_i \in \mathbb{R}^+$ : Berat fisik paket dalam kilogram (kg).
- $t_i \in \mathbb{R}^+$ : Estimasi waktu pelayanan dan durasi pengantaran paket (jam).
- $b_i \in \{0, 1\}$ : Nilai biner penanda muatan besar (*bulky flag*), di mana $b_i = 1$ menunjukkan paket bervolume besar.
- $loc_i$ : Simpul alamat tujuan pada jaringan jalan OpenStreetMap.

### 2.2 Himpunan Domain Nilai ($D$)
Domain merepresentasikan himpunan kurir/kendaraan yang tersedia di depot:

$$K = \{K_1, K_2, \dots, K_m\}$$

di mana $m$ adalah jumlah armada kurir. Setiap kurir $K_j$ memiliki atribut kapasitas operasional:
- $C_j \in \mathbb{R}^+$ : Kapasitas angkut maksimum kendaraan (kg).
- $T_j \in \mathbb{R}^+$ : Batas maksimal jam kerja harian (ditetapkan $T_j = 8.0$ jam).
- $B_j \in \{0, 1\}$ : Kapabilitas kendaraan mengangkut muatan besar ($B_j = 1$ untuk Mobil Box, $B_j = 0$ untuk Sepeda Motor).

Domain awal untuk setiap variabel paket $P_i$, disimbolkan $D(P_i)$, adalah himpunan kurir yang memenuhi syarat kelayakan fisik dasar:

$$D(P_i) = \{K_j \in K \mid (b_i \le B_j) \land (w_i \le C_j)\}$$

### 2.3 Himpunan Batasan Bisnis Formal ($C$)
Solusi penugasan dinyatakan sebagai fungsi pemetaan $A: X \to K$, di mana $A(P_i) = K_j$ berarti paket $P_i$ ditugaskan kepada kurir $K_j$. Himpunan batasan $C$ mencakup tiga batasan keras (*hard constraints*):

#### Batasan 1: Kapasitas Muatan Armada (*Fleet Capacity Constraint*)
Total bobot seluruh paket yang dialokasikan kepada kurir $K_j$ tidak boleh melampaui kapasitas angkut kendaraan kurir tersebut:

$$\forall K_j \in K: \quad \sum_{P_i \in X \mid A(P_i) = K_j} w_i \le C_j$$

#### Batasan 2: Kualifikasi Moda Angkutan Khusus (*Vehicle Qualification Constraint*)
Paket berkategori *bulky* ($b_i = 1$) dilarang keras dialokasikan ke kendaraan yang tidak memiliki kualifikasi angkut barang besar ($B_j = 0$):

$$\forall P_i \in X: \quad b_i = 1 \implies B_{A(P_i)} = 1$$

#### Batasan 3: Regulasi Batas Waktu Kerja Harian (*Working Hours Constraint*)
Total akumulasi waktu pengantaran seluruh paket yang ditugaskan kepada kurir $K_j$ tidak boleh melampaui batas jam kerja legal:

$$\forall K_j \in K: \quad \sum_{P_i \in X \mid A(P_i) = K_j} t_i \le T_j$$

### 2.4 Karakteristik Solusi
Solusi penugasan $A$ dikatakan **layak (*feasible*)** jika dan hanya jika seluruh variabel teralokasi ($\text{dom}(A) = X$) dan seluruh batasan $C_1, C_2, C_3$ terpenuhi tanpa pelanggaran. Jika tidak terdapat satupun penugasan yang memenuhi kondisi tersebut, solver membuktikan bahwa sistem berada pada kondisi **tidak layak (*infeasible*)**.

---

## 3. Desain dan Implementasi Algoritma

Algoritma diimplementasikan ke dalam modul mesin inferensi berbasis pemrograman berorientasi objek melalui kelas utama `CSPSolver`.

### 3.1 Propagasi Batasan AC-3 (*Arc Consistency Algorithm #3*)
Sebelum pencarian dimulai (*preprocessing*) dan pada setiap simpul keputusan, algoritma AC-3 bertugas menyusutkan ukuran domain variabel dengan mengeliminasi nilai kurir yang dipastikan melanggar batasan relasional.

**Mekanisme Kerja AC-3**:
1. Menginisialisasi antrean busur (*arc queue*) berisi seluruh pasangan terarah $(P_i, P_j)$ untuk $i \neq j$.
2. Melakukan evaluasi konsistensi melalui fungsi `revise(P_i, P_j)`.
3. Menghapus kurir $K_k \in D(P_i)$ jika penugasan tunggal $P_j \to K_k$ menyebabkan kapasitas $C_k$ atau waktu $T_k$ terlampaui.
4. Jika domain suatu variabel menjadi kosong ($D(P_i) = \emptyset$), solver langsung menyimpulkan kegagalan (*infeasible*) tanpa perlu melakukan penelusuran pohon backtrack yang sia-sia (*early pruning*).

### 3.2 Pencarian Backtracking dengan Heuristik MRV dan LCV Bertingkat Armada
Algoritma pencarian mengadopsi metode *Depth-First Search* sistematis yang diperkuat oleh tiga mekanisme optimasi cerdas:
1. **Pemeriksaan Invarian Batasan Global (*Global Capacity Invariant Pre-check*)**:
   Sebelum memasuki rekursi backtracking, solver menghitung akumulasi total permintaan muatan $\sum w_i$, durasi jam kerja $\sum t_i$, dan bobot muatan *bulky* secara global ($O(N)$). Jika total muatan paket melampaui kapasitas seluruh armada aktif, solver langsung menyatakan *infeasible* tanpa membuang siklus komputasi untuk penelusuran pohon keputusan.
2. **Heuristik MRV (*Minimum Remaining Values*)**:
   - Memilih variabel paket yang belum ditugaskan dengan jumlah kurir legal paling sedikit dalam domainnya (*fail-first principle*).
   - Paket berkategori *bulky* yang hanya memiliki 2 domain (Mobil Box) otomatis dieksekusi lebih dahulu dibandingkan paket reguler yang memiliki 5 domain.
   - *Tie-breaker*: Jika nilai MRV sama, diterapkan *Degree Heuristic* terbobot yang memprioritaskan paket dengan bobot fisik terberat ($w_i$).
3. **Heuristik LCV Bertingkat Armada (*Fleet-Tiered Least Constraining Value*)**:
   - Paket reguler secara proaktif diarahkan untuk mengisi kapasitas armada sepeda motor (Motor Bebek & Matik) terlebih dahulu.
   - Armada Mobil Box diposisikan pada prioritas cadangan (*lower tier*) untuk paket reguler, sehingga ruang muatan dan jam operasional Mobil Box tetap terlindungi untuk menampung paket-paket besar (*bulky items*).
   - Di antara kurir dalam tipe kendaraan yang sama, kurir dengan sisa kapasitas muatan terbesar diprioritaskan.

### 3.3 Verifikasi Kepatuhan Independen
Modul menyediakan fungsi `verify_assignment(assignment)` yang melakukan audit terpisah pasca-pencarian untuk memastikan tidak ada kesalahan pembulatan angka atau kebocoran logika constraint.

---

## 4. Desain Dataset Riil Berbasis Koridor Laguboti–Balige

Untuk memenuhi kriteria keabsahan praktis, dataset pengujian tidak dibuat secara acak sintetis melainkan mengintegrasikan dua sumber data industri:

### 4.1 Sumber Data dan Distribusi
1. **Tolok Ukur Distribusi Paket (Kaggle & Amazon Last-Mile Logistics)**:
   - 46% Paket Ringan ($< 3.0$ kg): Dokumen, pakaian, kosmetik, aksesoris gawai.
   - 36% Paket Menengah ($3.0 - 10.0$ kg): Buku kuliah IT Del, peralatan dapur, suku cadang.
   - 8% Paket Berat ($10.0 - 15.0$ kg): Paket beras, bahan sembako, perkakas bengkel.
   - 10% Paket Besar/Bulky ($> 20.0$ kg): Mesin cuci, kulkas, smart TV, AC, treadmill.
2. **Topologi Geografis (OpenStreetMap Toba)**:
   - Alamat pengiriman dipetakan langsung pada simpul landmark nyata di koridor Laguboti–Balige, antara lain: *Institut Teknologi Del (Sitoluama), SMA Unggul Del, Pasar Tradisional Laguboti, SPBU Laguboti, Hotel Labersa Toba, RS HKBP Balige, Kantor Bupati Toba, Pantai Bulbul*, dan *Pasar Onan Balige*.
   - Data dihimpun secara terstruktur mencakup parameter berat, estimasi durasi pelayanan, kualifikasi kubikasi, serta koordinat titik tujuan.

### 4.2 Spesifikasi Armada Kendaraan
Armada logistik distandarisasi ke dalam tiga tipe kendaraan:
1. **Motor Bebek (K1)**: Kapasitas 15.0 kg, jam kerja 8.0 jam, non-bulky.
2. **Motor Matik (K2, K4)**: Kapasitas 20.0 kg, jam kerja 8.0 jam, non-bulky.
3. **Mobil Box (K3, K5)**: Kapasitas 200.0 kg, jam kerja 8.0 jam, mampu membawa muatan bulky.

---

## 5. Hasil Pengujian, Analisis Sensitivitas & Pembahasan

Pengujian otomatis dijalankan secara komprehensif untuk mengevaluasi ketahanan penalaran batasan terhadap berbagai kondisi batas operasional:

### 5.1 Evaluasi Kasus Uji Kritis (Rubrik Penilaian 100)

| Kategori Pengujian | Karakteristik Masukan | Ekspektasi Perilaku | Hasil Uji | Status |
| :--- | :--- | :--- | :---: | :---: |
| **1. Kasus Normal** | 5 paket heterogen dialokasikan ke armada standar. | Seluruh paket teralokasi, paket bulky masuk ke Mobil Box. | Lolos | **PASS** |
| **2. Over-Capacity Tunggal** | 1 paket raksasa berbobot 250 kg (kapasitas box 200 kg). | Solver mendeteksi ketiadaan solusi, mengembalikan `None`. | Lolos | **PASS** |
| **3. Over-Capacity Armada** | Total muatan 35 kg dialokasikan ke 2 Motor Bebek (maks. 30 kg). | Solver menolak alokasi (*infeasible*). | Lolos | **PASS** |
| **4. Batas Tepat (*Borderline*)** | Akumulasi 3 paket berbobot tepat 15.0 kg pada Motor Bebek (15 kg). | Alokasi berhasil, beban kurir tepat 100% kapasitas. | Lolos | **PASS** |
| **5. Pelanggaran Jam Kerja** | Total jam layanan 9.0 jam dialokasikan ke 1 kurir (maks. 8.0 jam). | Solver mendeteksi lembur ilegal, mengembalikan `None`. | Lolos | **PASS** |
| **6. Kualifikasi Kendaraan** | Paket bulky ringan (5 kg) diuji terhadap armada motor & box. | Paket bulky hanya diizinkan masuk ke Mobil Box. | Lolos | **PASS** |

### 5.2 Analisis Sensitivitas Variasi Ukuran Masalah (Data Empiris Riil)

Eksperimen analisis sensitivitas dilakukan pada dataset riil e-commerce koridor Laguboti–Balige dengan 7 kali pengulangan per skenario untuk menjamin kestabilan estimasi waktu komputasi. Ringkasan hasil empiris disajikan pada Tabel 5.2:

| Skenario Uji | Jumlah Paket ($N$) | Jumlah Kurir ($M$) | Total Muatan ($kg$) | Muatan Bulky | Estimasi Waktu ($jam$) | Rerata Waktu Eksekusi (ms) | Deviasi ($\pm 1\sigma$) | Langkah Backtrack | Utilitas Kapasitas Armada (%) | Status Kelayakan |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Skenario 5 Pkg** | 5 paket | 2 kurir | 20.0 kg | 0 paket | 1.5 jam | **0.123 ms** | $\pm 0.040$ ms | 0 langkah | **57.1%** | **Feasible** |
| **Skenario 10 Pkg** | 10 paket | 3 kurir | 39.3 kg | 0 paket | 3.0 jam | **0.295 ms** | $\pm 0.049$ ms | 0 langkah | **16.7%** | **Feasible** |
| **Skenario 20 Pkg** | 20 paket | 3 kurir | 122.9 kg | 2 paket | 6.4 jam | **1.022 ms** | $\pm 0.030$ ms | 0 langkah | **52.3%** | **Feasible** |
| **Skenario 30 Pkg** | 30 paket | 5 kurir | 218.4 kg | 4 paket | 9.8 jam | **4.094 ms** | $\pm 0.950$ ms | 0 langkah | **48.0%** | **Feasible** |
| **Skenario 50 Pkg** | 50 paket | 5 kurir | 408.0 kg | 8 paket | 16.6 jam | **13.218 ms** | $\pm 2.120$ ms | 0 langkah | **89.7%** | **Feasible** |

Berikut visualisasi hasil analisis empiris, peta alokasi spasial, serta evaluasi beban kerja armada yang dihasilkan secara otomatis:

1. **Distribusi Karakteristik Dataset Riil**:
   ![Distribusi Paket Riil](figures/m2_package_distribution.png)
   *Gambar 5.1: Histogram berat paket dan proporsi kualifikasi armada (motor vs mobil box).*

2. **Peta Alokasi Spasial Koridor Laguboti–Balige**:
   ![Peta Alokasi Armada Kurir](figures/m2_courier_allocation_map.png)
   *Gambar 5.2: Pemetaan 15 paket pengiriman dari Hub JNE Laguboti ke titik-titik penerima.*

3. **Utilisasi Beban Muatan Armada Riil (50 Paket)**:
   ![Utilisasi Beban Armada](figures/m2_load_breakdown_chart.png)
   *Gambar 5.3: Perbandingan muatan riil terisi vs kapasitas maksimum per armada.*

4. **Kepatuhan Batas Jam Kerja Maksimal 8.0 Jam**:
   ![Keseimbangan Jam Kerja Kurir](figures/m2_courier_workload_balance.png)
   *Gambar 5.4: Durasi kerja aktual per kurir dan pembagian jumlah paket.*

5. **Grafik Analisis Sensitivitas Waktu & Utilitas**:
   ![Grafik Analisis Sensitivitas Waktu dan Utilitas](figures/sensitivity_chart.png)
   *Gambar 5.5: Konvergensi waktu eksekusi (ms) dan persentase utilitas armada.*

### 5.3 Pembahasan Kinerja Algoritma & Efektivitas Heuristik
1. **Efektivitas Heuristik MRV dan LCV Bertingkat Armada (*Fleet-Tiered LCV*)**:
   Pada seluruh skenario (5 hingga 50 paket riil), jumlah langkah *backtrack* secara konsisten bernilai **0 langkah**. Hal ini membuktikan keunggulan strategi penataan domain: paket non-bulky secara terencana dialokasikan ke armada motor terlebih dahulu, sehingga ruang muatan dan jam kerja armada Mobil Box tetap terlindungi untuk paket-paket besar (*bulky items*).
2. **Karakteristik Skalabilitas Waktu Komputasi**:
   Peningkatan jumlah paket dari 5 paket ($0.123\text{ ms}$) menjadi 50 paket ($13.218\text{ ms}$) dengan total berat barang mencapai $408.0\text{ kg}$ tetap berada pada rentang waktu sub-detik yang sangat efisien. Pertumbuhan kurva waktu yang terkendali membuktikan bahwa kombinasi pemangkasan invarian global $O(N)$ dan heuristik MRV berhasil mencegah ledakan kombinatorial faktorial ($5^{50}$ kombinasi) menjadi pencarian deterministik yang langsung konvergen.
3. **Pemerataan Beban & Pencegahan Lembur**:
   Pada skenario ekstrem 50 paket, kurir sepeda motor mencapai utilitas muatan hampir sempurna ($98.7\% - 99.5\%$), sementara kedua kurir Mobil Box beroperasi pada $176.8\text{ kg}$ dan $176.7\text{ kg}$ dengan durasi kerja $7.1\text{ jam}$ (masih berada di bawah batas legal $8.0\text{ jam}$ per hari kerja). Hal ini membuktikan bahwa solver tidak hanya menemukan solusi legal, namun juga menghasilkan penugasan yang seimbang, adil, dan aman bagi seluruh pengemudi.

---

## 6. Kesimpulan & Arah Pengembangan Selanjutnya

1. **Keberhasilan Inferensi Alokasi Armada**: Mesin penalaran cerdas berbasis *Constraint Satisfaction Problem* (CSP) yang memadukan propagasi konsistensi busur AC-3 serta algoritma pencarian *Backtracking* terpandu (MRV dan *Fleet-Tiered* LCV) terbukti berhasil menyelesaikan permasalahan alokasi armada kurir secara optimal, deterministik, dan bebas dari pelanggaran batasan operasional (*zero violation*).
2. **Kepatuhan Mutlak Terhadap Regulasi Nyata**: Sistem mampu menegakkan kepatuhan hukum dan keselamatan secara eksak (*hard constraint enforcement*), mencakup batas kapasitas angkut fisik kendaraan (Motor Bebek 15 kg, Motor Matik 20 kg, Mobil Box 200 kg), pemisahan barang berukuran besar (*bulky goods*), serta proteksi kelelahan kurir melalui pembatasan durasi kerja maksimal 8.0 jam per hari kerja sesuai regulasi ketenagakerjaan.
3. **Skalabilitas dan Ketahanan Komputasi**: Evaluasi empiris pada skenario hingga 50 paket riil seberat 408 kg membuktikan bahwa sistem memiliki efisiensi komputasi tinggi dengan waktu eksekusi sub-detik (~13 ms) serta nol penelusuran balik (*zero backtracks*), membuktikan bahwa sistem kebal terhadap risiko ledakan kombinatorial faktorial.
4. **Kesiapan Integrasi Arsitektur Lanjutan**: Arsitektur modular dua lapisan yang dibangun memastikan hasil pengelompokan paket yang telah tervalidasi siap dialirkan ke modul pencarian rute fisik jaringan jalan (*A\* Search*) serta modul optimasi jadwal keberangkatan armada pada tahapan pengembangan berikutnya.

---

## Daftar Pustaka

1. Russell, S., & Norvig, P. (2020). *Artificial Intelligence: A Modern Approach (4th ed.)*. Pearson. (Chapter 6: Constraint Satisfaction Problems).
2. Mackworth, A. K. (1977). Consistency in networks of relations. *Artificial Intelligence*, 8(1), 99-118. (Foundational Arc Consistency AC-3 Algorithm).
3. Amazon Web Services & MIT Center for Transportation and Logistics. (2021). *Amazon Last Mile Routing Research Challenge Dataset*. Open Data on AWS.
4. Kaggle Community. (2026). *E-Commerce Last-Mile Delivery Analytics and Order Weight Logistics Dataset*.
5. Republik Indonesia. (2003). *Undang-Undang Republik Indonesia Nomor 13 Tahun 2003 tentang Ketenagakerjaan*. Lembaran Negara RI Tahun 2003 No. 39.
6. OpenStreetMap Contributors. (2026). *Planet dump of Toba Regency Road Network Data*. Retrieved via OSMnx.
