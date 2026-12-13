# E-Modul Literasi Digital Guru Seni Tari — GitHub Pages Demo

Paket ini adalah versi **pratinjau statis** dari `v.5.0.0` agar tampilan website dapat dibuka secara online melalui GitHub Pages tanpa PHP dan tanpa database.

## Cara memasang di GitHub Pages

1. Buat repository baru di GitHub (misalnya `emodul-seni-tari-demo`).
2. Ekstrak ZIP ini di komputer.
3. Unggah **seluruh isi folder** hasil ekstrak ke root repository. Pastikan `index.html` berada langsung di root, bukan di dalam folder bertingkat.
4. Buka **Settings → Pages** pada repository.
5. Pada **Build and deployment**, pilih **Deploy from a branch**.
6. Pilih branch `main` dan folder `/ (root)`, lalu klik **Save**.
7. Setelah proses publikasi selesai, buka alamat GitHub Pages yang ditampilkan pada menu Pages.

## Halaman yang tersedia

- `index.html` — pratinjau e-modul untuk guru.
- `pengelola.html` — pratinjau panel pengelola dengan data contoh.

## Fitur pratinjau yang dapat dicoba

Navigasi halaman, materi KB 1–3, kuis dan penghitungan nilai, pembukaan KB berdasarkan nilai, aktivitas pembelajaran, refleksi, formulir Lembar Kerja dan tautan proyek, halaman Evaluasi Akhir, Referensi, Glosarium, filter guru contoh di panel pengelola, serta kalkulasi nilai contoh menggunakan bobot rubrik.

## Batasan versi statis

- Login guru dan autentikasi pengelola **tidak aktif**. Halaman dibuka langsung untuk keperluan melihat tampilan.
- Data yang diisi pada halaman guru disimpan hanya di `localStorage` browser/perangkat masing-masing. Data tidak masuk ke server, tidak dibagikan antar pengunjung, dan dapat hilang saat data browser dibersihkan.
- Panel pengelola menggunakan data contoh. Filter, form akun, dan penilaian rubrik hanya simulasi; tidak membaca data dari halaman guru dan tidak menyimpan perubahan.
- Tidak ada MySQL, PHP, `api.php`, atau `admin.php` pada paket ini.
- Video/tautan dan logo institusi dari situs eksternal memerlukan koneksi internet.

## Untuk penggunaan sebenarnya

Saat e-modul siap digunakan oleh guru, pindahkan kembali ke hosting yang mendukung PHP dan database (atau bangun backend pengganti). Jangan gunakan versi demo statis ini untuk mengumpulkan jawaban penelitian atau menyimpan identitas dan hasil guru.
