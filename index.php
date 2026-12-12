<?php
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
session_set_cookie_params([
    'lifetime' => 0, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax',
    'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
]);
session_start();
$teacherCode = $_SESSION['teacher_code'] ?? '';
$isAuthenticated = preg_match('/^G([1-9]|10)$/', $teacherCode) === 1;
?>
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="description" content="E-Modul Literasi Digital Guru Seni Tari berbasis proyek">
  <meta name="theme-color" content="#9a5b35">
  <title>E-Modul Literasi Digital Guru Seni Tari</title>
  <link rel="icon" href="assets/logo.png">
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="stylesheet" href="css/style.css?v=13">
  <style>
    /* Tautan akses pengelola dibuat seragam dengan tautan Akses Guru pada admin.php. */
    .login-access-teacher {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      width: max-content;
      margin: 9px 0 0 auto;
      padding: 4px 2px;
      border: 0;
      background: transparent;
      color: #806047;
      text-decoration: none;
      font-size: 10px;
      font-weight: 650;
      line-height: 1.3;
      transition: color .15s ease;
    }
    .login-access-teacher:hover {
      color: #57351f;
      text-decoration: underline;
    }
  </style>
</head>
<body class="<?php echo $isAuthenticated ? 'is-authenticated' : 'needs-auth'; ?>" data-authenticated="<?php echo $isAuthenticated ? '1' : '0'; ?>" data-teacher-code="<?php echo htmlspecialchars($isAuthenticated ? $teacherCode : '', ENT_QUOTES, 'UTF-8'); ?>">
  <section id="loginScreen" class="login-screen" aria-labelledby="loginTitle" <?php echo $isAuthenticated ? 'hidden' : ''; ?>>
    <div class="login-card">
      <img class="login-logo" src="https://upgrisba.ac.id/assets/images/logo-upgrisba.png" alt="Logo Universitas PGRI Sumatera Barat" onerror="this.src='assets/logo.png'">
      <div class="eyebrow">AKSES GURU</div>
      <h1 id="loginTitle">Selamat Datang</h1>
      <p>Masuk menggunakan kode guru yang telah diberikan oleh pengelola e-modul.</p>
      <form id="teacherLoginForm" autocomplete="off">
        <label class="field-label" for="teacherCodeInput">Kode Guru</label>
        <input id="teacherCodeInput" class="form-control code-input" name="code" type="text" placeholder="Contoh: G..." minlength="2" maxlength="3" pattern="G([1-9]|10)" required>
        <button class="btn btn-primary login-submit" type="submit">Masuk ke E-Modul →</button>
        <a class="login-access-teacher" href="admin.php" aria-label="Akses Pengelola, buka halaman login pengelola">↗ <span>Akses Pengelola</span></a>
        <p id="loginError" class="login-error" role="alert"></p>
      </form>
      <small class="login-footnote">Progres dan hasil belajar akan tersimpan berdasarkan kode yang digunakan.</small>
    </div>
  </section>
  <div class="app">
    <aside class="sidebar" id="sidebar" aria-label="Navigasi utama">
      <div class="brand">
        <img class="brand-logo" src="assets/logo.png" alt="Logo E-Modul Seni Tari">
        <div class="brand-text"><strong>E-Modul</strong><span>Literasi Digital Guru Seni Tari</span></div><img class="brand-logo" src="https://upgrisba.ac.id/assets/images/logo-upgrisba.png" alt="Logo Universitas PGRI Sumatera Barat" loading="lazy" onerror="this.style.display='none'">
      </div>
      <nav id="sidebarNav">
        <button type="button" class="nav-item active" data-page="beranda">🏠 <span>Beranda</span></button>
        <button type="button" class="nav-item" data-page="petunjuk">🧭 <span>Petunjuk Penggunaan</span></button>
        <button type="button" class="nav-item" data-page="kompetensi">🎯 <span>Capaian Pembelajaran</span></button>
        <div class="nav-label">KEGIATAN BELAJAR</div>
        <button type="button" class="nav-item" data-page="unit1">📘 <span>KB 1 · Literasi Digital</span><small class="nav-status" id="status-unit1"></small></button>
        <button type="button" class="nav-item" data-page="unit2">📗 <span>KB 2 · Jenis Media</span><small class="nav-status" id="status-unit2"></small></button>
        <button type="button" class="nav-item" data-page="unit3">📙 <span>KB 3 · Proyek Pembelajaran</span><small class="nav-status" id="status-unit3"></small></button>
        <div class="nav-label">PENILAIAN & REFERENSI</div>
        <button type="button" class="nav-item" data-page="evaluasi">✅ <span>Evaluasi Akhir</span></button>
        <button type="button" class="nav-item" data-page="referensi">📚 <span>Referensi & Profil</span></button>
        <button type="button" class="nav-item" data-page="glosarium">📖 <span>Glosarium</span></button>
      </nav>
      <div class="sidebar-footer"><small>© 2026 · UPGRISBA</small></div>
    </aside>
    <div id="sidebarOverlay" class="sidebar-overlay" aria-hidden="true"></div>
    <main class="main">
      <header class="topbar">
        <button class="menu-btn" id="menuBtn" aria-label="Buka menu" aria-expanded="false">☰</button>
        <div class="top-heading">
          <div class="eyebrow">E-MODUL LITERASI DIGITAL</div>
          <div class="top-title">E-Modul Literasi Digital Guru Seni Tari</div>
        </div>
        <div class="account-bar"><span class="account-chip">Guru <strong><?php echo htmlspecialchars($isAuthenticated ? $teacherCode : '', ENT_QUOTES, 'UTF-8'); ?></strong></span><button id="logoutBtn" class="btn btn-outline btn-small" type="button">Keluar</button></div>
      </header>
      <section id="content" class="content" aria-live="polite"></section>
    </main>
  </div>
  <div id="toast" class="toast" role="status" aria-live="polite"></div>
  <script src="js/data.js?v=14"></script>
  <script src="js/script.js?v=15"></script>
  <script src="js/auth.js?v=14"></script>
</body>
</html>
