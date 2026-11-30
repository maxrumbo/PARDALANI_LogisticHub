# Tugas 3 (Milestone 3 - W07): Pembangunan Basis Pengetahuan Korpus & Vector Semantic Search

## Informasi Akademik & Identitas Tugas
* **Institusi:** Institut Teknologi Del
* **Fakultas:** Fakultas Informatika dan Teknik Elektro (FITE)
* **Program Studi:** Sarjana Sistem Informasi
* **Alamat:** Sitoluama, Laguboti, Kabupaten Toba, Sumatera Utara 22381
* **Mata Kuliah:** 1053001 - Kecerdasan Buatan (+P) / 1053001 - Artificial Intelligence (+P)
* **Semester / Tahun Ajaran:** Gasal 2026/2027
* **Tanggal Sesi:** 14 Oktober 2026
* **Kode Tugas:** Tugas 3 (Milestone 3 - W07) (Milestone Proyek Terpadu)
* **Bobot Nilai:** 9.0% dari Nilai Komponen Proyek (Kontribusi Nilai Akhir Semester: 2.7%)
* **Sifat Pengerjaan:** Kelompok (3-4 Mahasiswa Sarjana Sistem Informasi)
* **Bentuk Serahan:** Dokumen Laporan PDF (`Grup{KodeKelompok}-Tugas03.pdf` / `Grup{ID}-Tugas{XX}.pdf`) & Tautan Repositori GitHub
* **Lokasi Pengumpulan:** https://ecourse.del.ac.id/
* **Dosen Pengampu:** Samuel Indra Gunawan Situmeang

---

## 1. Petunjuk Umum Pengerjaan
1. **Persiapan Korpus:** Siapkan korpus dokumen domain enterprise (minimal 10–15 dokumen SOP, manual kebijakan, atau regulasi bisnis dalam format teks/PDF).
2. **Pembangunan Pipeline:** Bangun pipeline pemrosesan dokumen yang mencakup:
   * *Word-aware chunking* terstruktur dengan *overlap*.
   * Ekstraksi *dense vector embeddings*.
   * *Persistent indexing* pada ChromaDB.
3. **Benchmark & Pengujian:** Lakukan tolok ukur (*benchmark*) temu balik semantik menggunakan minimal 5 kueri uji bisnis (mencakup perbandingan antara kueri sinonim vs. kueri *out-of-domain*).
4. **Konteks Proyek:** Penugasan ini menjadi fondasi memori semantik korpus yang krusial bagi sistem *Retrieval-Augmented Generation* (RAG) pada tahap berikutnya.
5. **Pengumpulan:** Kumpulkan laporan teknis dalam format PDF (`Grup{KodeKelompok}-Tugas03.pdf`) dan perbarui (*update*) repositori GitHub kelompok.

---

## 2. Latar Belakang & Domain Masalah Bisnis
Informasi enterprise umumnya tersebar dalam ribuan lembar dokumen SOP dan kebijakan yang sulit diakses secara cepat oleh karyawan. Sistem pencarian teks konvensional (berbasis kata kunci eksak) sering kali gagal menangani variasi bahasa dan kueri non-literal.

Pada Milestone 3 ini, tim bertugas membangun memori semantik perusahaan (*Enterprise Knowledge Base*) menggunakan basis data vektor **ChromaDB** yang siap dihubungkan ke *Large Language Model* (LLM) pada tahap pengembangan selanjutnya.

---

## 3. Rincian Tugas & Luaran (Deliverables)
1. **Korpus Dokumen Enterprise:** Koleksi dokumen teks/PDF domain bisnis yang telah dibersihkan (*preprocessed/cleaned*) dan siap diindeks.
2. **Pipeline Ingestion & Chunking:** Skrip Python yang membagi dokumen secara rekursif (*recursive chunking*) dengan strategi *overlap* yang optimal.
3. **Indeks Basis Data Vektor:** Database persisten ChromaDB yang menyimpan vektor semantik hasil *encoding* dari model *Sentence-Transformers*.
4. **Laporan Benchmark Temu Balik:** Analisis skor *Cosine Similarity* pada kueri relevan, kueri ambigu, serta evaluasi presisi penolakan terhadap kueri *out-of-domain*.

---

## 4. Rubrik Penilaian Analitik
**Ringkasan Bobot Komponen:**
1. **Kualitas Data Korpus & Prapemrosesan:** 25%
2. **Pipeline Embedding & Vector Store ChromaDB:** 45%
3. **Akurasi & Analisis Temu Balik Semantik:** 30%

### Detail Kriteria Penilaian (Skala 100, 80, 60, 40, 20, 0)

#### 1. Kualitas Data Korpus & Prapemrosesan (Bobot: 25%)
* **100 (Sangat Baik):** Korpus dokumen sangat representatif bagi domain enterprise, pembersihan teks bersih, dan parameter *chunking* (*size* & *overlap*) dijustifikasi secara ilmiah.
* **80 (Baik):** Korpus memadai, teks bersih, dan strategi pemotongan dokumen terstruktur.
* **60 (Cukup):** Korpus dokumen cukup namun ukuran potongan dokumen kurang optimal.
* **40 (Kurang):** Dokumen berantakan dan pemotongan teks memutus makna kalimat.
* **20 (Sangat Kurang):** Korpus tidak relevan atau teks rusak.
* **0 (Nol):** Tidak mengumpulkan atau plagiat mutlak.

#### 2. Pipeline Embedding & Vector Store ChromaDB (Bobot: 45%)
* **100 (Sangat Baik):** Pemilihan model *embedding* tepat, penyimpanan ChromaDB persisten dan modular, serta metadata tersimpan lengkap untuk mendukung *hybrid search*.
* **80 (Baik):** Integrasi ChromaDB berjalan lancar, pengindeksan persisten berhasil, dan metadata tersimpan.
* **60 (Cukup):** ChromaDB bekerja namun penyimpanan masih non-persisten (*in-memory* saja).
* **40 (Kurang):** Terjadi galat (*error*) saat pembuatan *embedding* atau penyimpanan database.
* **20 (Sangat Kurang):** Kode pipeline *embedding* gagal berfungsi.
* **0 (Nol):** Tidak mengumpulkan atau plagiat mutlak.

#### 3. Akurasi & Analisis Temu Balik Semantik (Bobot: 30%)
* **100 (Sangat Baik):** Kueri semantik berhasil menarik dokumen target dengan *Cosine Similarity* tinggi, penanganan kueri *out-of-domain* teruji presisi, dan analisis mendalam.
* **80 (Baik):** Temu balik semantik berjalan dengan baik dan relevansi dokumen terbukti.
* **60 (Cukup):** Pencarian berhasil namun tidak ada evaluasi terhadap kueri di luar domain (*out-of-domain*).
* **40 (Kurang):** Hasil temu balik sering kali tidak relevan dengan kueri uji.
* **20 (Sangat Kurang):** Tidak ada pengujian temu balik semantik.
* **0 (Nol):** Tidak mengumpulkan atau plagiat mutlak.