<?php
session_set_cookie_params([
    'lifetime' => 0, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax',
    'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
]);
session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
require_once __DIR__ . '/config.php';

function respond(bool $success, array $extra = [], int $status = 200): void {
    http_response_code($status);
    echo json_encode(['success' => $success] + $extra, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function inputJson(): array {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw ?: '{}', true);
    return is_array($data) ? $data : [];
}
function databaseIdentity(PDO $pdo): array {
    $meta = $pdo->query('SELECT DATABASE() AS database_name, @@hostname AS server_host, @@port AS server_port')->fetch();
    $database = (string)($meta['database_name'] ?? DB_NAME);
    $host = (string)($meta['server_host'] ?? DB_HOST);
    $port = (string)($meta['server_port'] ?? '');
    return [
        'database' => $database,
        // Fingerprint memakai identitas server yang benar-benar menjawab query, bukan hanya isi config.php.
        'database_id' => strtoupper(substr(hash('sha256', $host . '|' . $port . '|' . $database . '|' . DB_USER), 0, 10))
    ];
}
function hasMeaningfulProgressData($value): bool {
    if (is_array($value)) {
        foreach ($value as $item) if (hasMeaningfulProgressData($item)) return true;
        return false;
    }
    if (is_string($value)) return trim($value) !== '';
    if (is_bool($value)) return $value;
    if (is_int($value) || is_float($value)) return true;
    return false;
}
function hasTeacherInputData(array $progress): bool {
    foreach (['scores', 'activities', 'projectForms', 'unitReflections', 'finalReflections'] as $key) {
        if (isset($progress[$key]) && hasMeaningfulProgressData($progress[$key])) return true;
    }
    return false;
}
function progressSummary(array $progress): array {
    $projectCount = 0;
    foreach (($progress['projectForms'] ?? []) as $form) {
        if (is_array($form) && count(array_filter($form, static fn($v) => trim((string)$v) !== '')) > 0) $projectCount++;
    }
    $reflectionCount = 0;
    foreach (($progress['unitReflections'] ?? []) as $reflection) {
        if (!is_array($reflection)) continue;
        foreach ($reflection as $value) if (trim((string)$value) !== '') $reflectionCount++;
    }
    foreach (($progress['finalReflections'] ?? []) as $value) if (trim((string)$value) !== '') $reflectionCount++;
    return [
        'has_data' => hasTeacherInputData($progress),
        'has_teacher_data' => hasTeacherInputData($progress),
        'has_admin_assessment' => hasMeaningfulProgressData($progress['projectScores'] ?? []),
        'projects_with_data' => $projectCount,
        'reflection_answers' => $reflectionCount,
        'quiz_units_with_score' => count($progress['scores'] ?? []),
        'activities_completed' => count(array_filter($progress['activities'] ?? [], static fn($v) => (bool)$v))
    ];
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') respond(false, ['message' => 'Metode permintaan tidak diizinkan.'], 405);
$input = inputJson();
$action = $input['action'] ?? '';
try {
    $pdo = db();
    $identity = databaseIdentity($pdo);

    if ($action === 'login') {
        $code = strtoupper(trim((string)($input['code'] ?? '')));
        if (!preg_match('/^G(?:[1-9]|10)$/', $code)) respond(false, ['message' => 'Kode tidak valid. Gunakan kode G1 sampai G10.'], 422);
        $stmt = $pdo->prepare('SELECT teacher_code, display_name, is_active FROM teacher_accounts WHERE teacher_code = ? LIMIT 1');
        $stmt->execute([$code]);
        $teacher = $stmt->fetch();
        if (!$teacher || (int)$teacher['is_active'] !== 1) respond(false, ['message' => 'Kode guru belum terdaftar atau sedang dinonaktifkan.'], 403);
        session_regenerate_id(true);
        $_SESSION['teacher_code'] = $teacher['teacher_code'];
        $_SESSION['teacher_name'] = $teacher['display_name'];
        respond(true, ['teacher' => ['code' => $teacher['teacher_code'], 'name' => $teacher['display_name']], 'database_info' => $identity]);
    }
    if ($action === 'logout') {
        unset($_SESSION['teacher_code'], $_SESSION['teacher_name']);
        session_regenerate_id(true);
        respond(true);
    }
    if (empty($_SESSION['teacher_code'])) respond(false, ['message' => 'Sesi guru berakhir. Silakan masuk kembali.'], 401);
    $code = $_SESSION['teacher_code'];

    if ($action === 'load') {
        $stmt = $pdo->prepare('SELECT teacher_code, progress_json, updated_at FROM teacher_progress WHERE teacher_code = ? LIMIT 1');
        $stmt->execute([$code]);
        $row = $stmt->fetch();
        $progress = $row ? json_decode($row['progress_json'], true) : null;
        respond(true, [
            'teacher_code' => $code,
            'progress' => is_array($progress) ? $progress : null,
            'has_progress_row' => (bool)$row,
            'updated_at' => $row['updated_at'] ?? null,
            'database_info' => $identity,
            'summary' => is_array($progress) ? progressSummary($progress) : null
        ]);
    }

    if ($action === 'save') {
        $progress = $input['progress'] ?? null;
        if (!is_array($progress)) respond(false, ['message' => 'Data progres tidak valid.'], 422);

        $pdo->beginTransaction();
        try {
            // Kunci baris akun agar penyimpanan index tidak berlomba menimpa penilaian admin.
            $existingStmt = $pdo->prepare('SELECT progress_json FROM teacher_progress WHERE teacher_code = ? FOR UPDATE');
            $existingStmt->execute([$code]);
            $existingRow = $existingStmt->fetch();
            $existingProgress = $existingRow ? (json_decode($existingRow['progress_json'], true) ?: []) : [];

            // Data penilaian dan catatan admin hanya berasal dari baris database yang sedang dikunci.
            if (isset($existingProgress['projectScores'])) $progress['projectScores'] = $existingProgress['projectScores'];
            else unset($progress['projectScores']);

            $json = json_encode($progress, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
            if ($json === false || strlen($json) > 2000000) {
                $pdo->rollBack();
                respond(false, ['message' => 'Ukuran data terlalu besar atau tidak dapat diproses.'], 413);
            }

            $upsert = $pdo->prepare('INSERT INTO teacher_progress (teacher_code, progress_json) VALUES (?, ?) ON DUPLICATE KEY UPDATE progress_json = VALUES(progress_json), updated_at = CURRENT_TIMESTAMP');
            $upsert->execute([$code, $json]);

            // Baca ulang sebelum commit dan periksa isi kunci-kunci data guru, bukan hanya HTTP 200.
            $verifyStmt = $pdo->prepare('SELECT teacher_code, progress_json, updated_at FROM teacher_progress WHERE teacher_code = ? LIMIT 1');
            $verifyStmt->execute([$code]);
            $savedRow = $verifyStmt->fetch();
            if (!$savedRow || !hash_equals(hash('sha256', $json), hash('sha256', (string)$savedRow['progress_json']))) {
                throw new RuntimeException('Verifikasi baca-ulang database tidak cocok.');
            }
            $savedProgress = json_decode($savedRow['progress_json'], true);
            if (!is_array($savedProgress)) throw new RuntimeException('Data yang dibaca kembali bukan JSON yang valid.');
            $summary = progressSummary($savedProgress);
            $pdo->commit();
        } catch (Throwable $saveError) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $saveError;
        }

        respond(true, [
            'teacher_code' => $savedRow['teacher_code'],
            'saved_at' => $savedRow['updated_at'],
            'verified' => true,
            'database_info' => $identity,
            'summary' => $summary
        ]);
    }

    respond(false, ['message' => 'Aksi tidak dikenal.'], 400);
} catch (Throwable $error) {
    error_log('E-Modul API: ' . $error->getMessage());
    respond(false, ['message' => 'Database belum siap atau terjadi gangguan server. Periksa konfigurasi dan impor database.sql.'], 500);
}
