<?php
// Konfigurasi koneksi database untuk XAMPP. Sesuaikan jika hosting menggunakan kredensial berbeda.
define('DB_HOST', '127.0.0.1');
define('DB_NAME', 'emodul_seni_tari');
define('DB_USER', 'root');
define('DB_PASS', '');

// Ganti username dan password admin sebelum website dipasang di hosting publik.
define('ADMIN_USERNAME', 'admin');
// Password awal: gantiadmin!2026 (WAJIB diganti sebelum dipublikasikan).
define('ADMIN_PASSWORD_HASH', '$2y$12$rRsVynO2yndAmMPbV8lmF.YP2I4TlKrIV16jjJDBgJ6NupnT8bCSC');

function db(): PDO {
    static $pdo = null;
    if ($pdo instanceof PDO) return $pdo;
    $dsn = 'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4';
    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    return $pdo;
}
