# E-Modul Literasi Digital Guru Seni Tari – ZIP Revisi

## 1. Isi paket

ZIP ini merupakan revisi dari website `e-modul-interaktif-seni-tari.zip` dengan isi mengikuti PDF `Dokumen dari TARAKHAN20(2).pdf` (34 halaman).

Fitur dan halaman yang tersedia:
- Beranda, Petunjuk Penggunaan, dan Capaian Pembelajaran.
- Unit 1: Konsep Literasi Digital dan Media Digital.
- Unit 2: Jenis Media dan Prosedur Pembuatan Media Digital.
- Unit 3: Merancang dan Memproduksi Media Digital.
- 10 soal kuis pada setiap unit (30 soal seluruhnya), perhitungan nilai otomatis, batas lulus 80, pengulangan kuis, dan pembukaan unit berurutan.
- Proyek 1: Pembuatan Materi Ajar Digital.
- Proyek 2: Perancangan Media Presentasi Interaktif.
- Proyek 3: Produksi Konten Media Sosial Edukatif Bertema Budaya dan Tari.
- Lembar Kerja (LK) pada setiap proyek, kolom tautan hasil karya, penyimpanan lokal, dan cetak/simpan sebagai PDF.
- Rubrik Penilaian Proyek, Evaluasi Akhir, Ketentuan Kuis dan Kelulusan, Referensi dan Profil Pengembang, serta Glosarium tambahan.
- Navigasi sidebar, penanda nilai kuis, dan dukungan tampilan ponsel.

## 2. Cara menjalankan di komputer (disarankan)

### Langkah 1 – Ekstrak ZIP
1. Unduh file ZIP revisi.
2. Klik kanan file ZIP.
3. Pilih **Extract All / Ekstrak Semua**.
4. Simpan folder hasil ekstraksi di lokasi yang mudah ditemukan, misalnya Desktop atau Documents.
5. Buka folder hasil ekstraksi. Pastikan terlihat file `index.html` dan folder `assets`, `css`, serta `js`.

### Langkah 2 – Jalankan website di Windows

**Cara A – jalankan otomatis (disarankan)**
1. Buka folder hasil ekstraksi. Pastikan file `JALANKAN-LOKAL.bat` berada sejajar dengan `index.html`.
2. Klik dua kali `JALANKAN-LOKAL.bat`.
3. Sebuah jendela Command Prompt akan terbuka dan menampilkan bahwa server berjalan. **Jangan tutup jendela ini** selama website digunakan.
4. Buka Chrome dan ketik `http://localhost:8000` pada bilah alamat.
5. Untuk menghentikan server, kembali ke jendela Command Prompt dan tekan `Ctrl + C`.

Jika Windows menampilkan peringatan keamanan, pastikan file berasal dari ZIP yang Anda unduh, lalu pilih opsi untuk tetap menjalankannya. Jika muncul pesan bahwa Python tidak ditemukan, pasang Python untuk Windows dari `https://www.python.org/downloads/windows/` dan centang **Add Python to PATH** saat instalasi. Setelah itu, jalankan ulang file BAT.

**Cara B – jalankan melalui Command Prompt**
1. Buka folder hasil ekstraksi.
2. Klik kolom alamat/path di File Explorer, ketik `cmd`, lalu tekan Enter.
3. Ketik `py -m http.server 8000` lalu tekan Enter. Jika `py` tidak dikenali, coba `python -m http.server 8000`.
4. Pastikan muncul pesan `Serving HTTP on ... port 8000`. Biarkan jendela ini tetap terbuka.
5. Buka `http://localhost:8000` di browser.

**Jika port 8000 sedang digunakan:** jalankan `py -m http.server 8001` (atau `python -m http.server 8001`), kemudian buka `http://localhost:8001`.

**Cara C – jika menggunakan XAMPP**
1. Salin folder hasil ekstraksi ke `C:\xampp\htdocs\e-modul-literasi-digital-guru-seni-tari`.
2. Buka XAMPP Control Panel dan tekan **Start** pada Apache.
3. Buka `http://localhost/e-modul-literasi-digital-guru-seni-tari/`.

**Penting:** membuka `index.html` dengan klik dua kali akan menggunakan alamat `file:///...`, bukan `localhost`. Jangan membuka `http://localhost:8000` kecuali server lokal sudah dijalankan terlebih dahulu.

### Langkah 3 – Mulai menggunakan e-modul
1. Buka menu **Petunjuk Penggunaan**.
2. Baca alur belajar.
3. Buka **Capaian Pembelajaran**.
4. Mulai dari **Unit 1** dan pelajari materi sesuai urutan.
5. Kerjakan aktivitas belajar dan isi refleksi.
6. Jawab seluruh 10 soal kuis Unit 1, lalu tekan **Periksa dan Hitung Nilai**.
7. Jika nilai minimal 80, Unit 2 terbuka. Jika belum, pelajari kembali materi lalu ulangi kuis.
8. Ulangi langkah yang sama untuk Unit 2 dan Unit 3.
9. Setelah ketiga kuis mencapai nilai minimal 80, menu Proyek 1, Proyek 2, dan Proyek 3 dapat digunakan.
10. Isi Lembar Kerja setiap proyek. Masukkan tautan berbagi produk di bagian **Hasil proyek (tautan atau unggahan)**, lalu tekan **Simpan Lembar Kerja**.
11. Buka **Rubrik Penilaian** sebagai acuan penilaian proyek.
12. Buka **Evaluasi Akhir** untuk melihat rekap nilai/status dan mengisi empat refleksi akhir.

## 3. Cara membuka tautan hasil karya Canva atau Google Drive

1. Di Canva atau Google Drive, gunakan fitur **Bagikan / Share**.
2. Atur izin tautan sesuai kebutuhan penerima, misalnya dapat dilihat oleh siapa saja yang memiliki tautan.
3. Salin tautan berbagi.
4. Tempel tautan pada kolom hasil proyek di website.
5. Tekan **Simpan Lembar Kerja**.
6. Gunakan tautan **Buka tautan hasil proyek** untuk menguji apakah produk dapat dibuka.

Jangan memasukkan tautan yang membutuhkan izin akses yang tidak dimiliki penilai. Periksa kembali akses berbagi sebelum mengumpulkan.

## 4. Cara mengunggah ke GitHub Pages

1. Masuk ke GitHub dan buat repository baru.
2. Ekstrak ZIP di komputer terlebih dahulu.
3. Buka folder hasil ekstraksi.
4. Unggah **seluruh isi folder** ke root repository. Jangan hanya mengunggah ZIP atau folder pembungkusnya.
5. Pastikan `index.html` berada langsung di root repository, sejajar dengan folder `assets`, `css`, dan `js`.
6. Buka **Settings → Pages**.
7. Pada bagian **Build and deployment**, pilih **Deploy from a branch**.
8. Pilih branch `main` dan folder `/ (root)`, lalu simpan.
9. Setelah deployment selesai, buka alamat GitHub Pages yang ditampilkan GitHub.

File `index.html` adalah halaman pembuka GitHub Pages. File `e-modul.html` juga disediakan sebagai alternatif halaman yang sama.

## 5. Hal penting mengenai penyimpanan

Versi ZIP ini adalah website statis tanpa backend/database online. Karena itu:
- Nilai kuis, refleksi, dan isi Lembar Kerja tersimpan pada `localStorage` browser/perangkat yang sedang digunakan.
- Data tetap tersedia ketika halaman dibuka kembali pada browser dan perangkat yang sama, selama data situs/browser tidak dihapus.
- Data tidak otomatis terkirim ke pengelola, Google Drive, atau Google Sheets.
- Tautan hasil karya yang dimasukkan hanya disimpan di browser lokal. Guru lain atau pengelola tidak otomatis dapat melihat rekap dari perangkat masing-masing.
- Membuka website melalui GitHub Pages tidak mengubah penyimpanan lokal menjadi penyimpanan bersama.

**Untuk pengumpulan online yang benar-benar terpusat**, website perlu dihubungkan ke backend atau layanan seperti Google Apps Script + Google Sheets. Tahap itu memerlukan konfigurasi layanan dan izin akses tersendiri; fitur tersebut belum diaktifkan dalam ZIP ini.

## 6. Catatan mengenai kunci jawaban kuis

Kunci jawaban tidak ditampilkan pada tampilan halaman peserta. Namun, karena kuis dalam paket ini berjalan sepenuhnya di JavaScript sisi browser tanpa server, pengguna yang memeriksa kode sumber dapat menemukan data jawaban. Untuk asesmen yang memerlukan perlindungan kunci jawaban, pemeriksaan kuis perlu dipindahkan ke backend/server.

## 7. Jika terjadi masalah

- **Halaman kosong:** pastikan folder `js` dan file `js/data.js` serta `js/script.js` ikut diekstrak; kemudian muat ulang halaman.
- **Gambar/video tidak muncul:** jangan memindahkan file dari folder `assets`; pertahankan struktur folder sebagaimana di dalam ZIP.
- **Nilai/refleksi tidak tersimpan:** pastikan browser mengizinkan penyimpanan situs. Coba jalankan melalui `http://localhost:8000`.
- **Unit 2/3 terkunci:** unit dibuka secara berurutan setelah nilai terbaik kuis unit sebelumnya minimal 80.
- **Proyek terkunci:** selesaikan ketiga kuis unit dengan nilai minimal 80 terlebih dahulu.
- **Tautan tidak bisa dibuka:** periksa apakah alamat menggunakan `https://` atau `http://` dan izin berbagi sudah benar.

## 8. Struktur folder

```text
E-Modul-Literasi-Digital-Guru-Seni-Tari/
├── index.html
├── e-modul.html
├── manifest.webmanifest
├── README-PANDUAN.md
├── css/
│   └── style.css
├── js/
│   ├── data.js
│   └── script.js
└── assets/
    ├── logo.jpg
    ├── penari.png
    ├── gerakan-tari.jpg
    ├── pola-lantai.jpg
    └── file video demonstrasi
```

Jangan mengubah nama folder `assets`, `css`, atau `js` jika tidak sekaligus menyesuaikan jalur file di kode.

## Perbaikan tampilan dan cara menjalankan melalui XAMPP

Paket revisi ini sudah menyertakan CSS utama dari website Seni Tari sebelumnya serta aturan tambahan untuk komponen revisi. Jangan menghapus atau memindahkan folder `css`, `js`, maupun `assets` karena halaman memanggil file-file tersebut menggunakan jalur relatif.

1. Ekstrak ZIP.
2. Salin folder `e-modul-literasi-digital-guru-seni-tari-revisi` ke `C:\xampp\htdocs\`.
3. Buka XAMPP Control Panel, lalu klik **Start** pada modul **Apache**. MySQL tidak diperlukan untuk menjalankan versi statis ini.
4. Pastikan Apache berstatus **Running**.
5. Buka `http://localhost/e-modul-literasi-digital-guru-seni-tari-revisi/`.
6. Jika halaman lama masih terlihat, tekan `Ctrl + F5` untuk memuat ulang CSS terbaru.

Pastikan `index.html` berada langsung di dalam folder proyek tersebut (bukan berada satu tingkat lebih dalam). Jika Apache menggunakan port selain 80, tambahkan portnya pada alamat, misalnya `http://localhost:8080/e-modul-literasi-digital-guru-seni-tari-revisi/`.
