<?php
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
session_set_cookie_params(['lifetime'=>0,'path'=>'/','httponly'=>true,'samesite'=>'Lax','secure'=>(!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS']!=='off')]);
session_start();
require_once __DIR__ . '/config.php';
$error=''; $notice='';
try { db()->exec("CREATE TABLE IF NOT EXISTS admin_settings (setting_key VARCHAR(40) PRIMARY KEY, setting_value TEXT NOT NULL) ENGINE=InnoDB"); } catch(Throwable $e) {}
function adminCredentials(){ try{$r=db()->query("SELECT setting_key,setting_value FROM admin_settings WHERE setting_key IN ('username','password_hash')")->fetchAll();$v=[];foreach($r as $x)$v[$x['setting_key']]=$x['setting_value'];return [$v['username']??ADMIN_USERNAME,$v['password_hash']??ADMIN_PASSWORD_HASH];}catch(Throwable $e){return [ADMIN_USERNAME,ADMIN_PASSWORD_HASH];}}

if (empty($_SESSION['admin_csrf'])) $_SESSION['admin_csrf']=bin2hex(random_bytes(32));
if (isset($_GET['logout'])) { unset($_SESSION['admin_authenticated']); header('Location: admin.php'); exit; }
if ($_SERVER['REQUEST_METHOD']==='POST' && isset($_POST['admin_password'])) {
  $username=trim((string)($_POST['admin_username']??'')); $password=(string)($_POST['admin_password']??'');
  [$currentAdminUser,$currentAdminHash]=adminCredentials();
  if (hash_equals($currentAdminUser,$username) && password_verify($password,$currentAdminHash)) { session_regenerate_id(true); $_SESSION['admin_authenticated']=true; $_SESSION['admin_csrf']=bin2hex(random_bytes(32)); header('Location: admin.php'); exit; }
  $error='Username atau password pengelola tidak sesuai.';
}
if (!empty($_SESSION['admin_authenticated']) && $_SERVER['REQUEST_METHOD']==='POST' && isset($_POST['save_admin_account'])) {
  try {
    if (!hash_equals($_SESSION['admin_csrf'],(string)($_POST['csrf']??''))) throw new RuntimeException('Sesi formulir tidak valid.');
    $newUser=trim((string)($_POST['new_username']??'')); $newPass=(string)($_POST['new_password']??''); $confirm=(string)($_POST['confirm_password']??'');
    if (!preg_match('/^[A-Za-z0-9_.-]{4,40}$/',$newUser)) throw new RuntimeException('Username harus 4–40 karakter (huruf, angka, titik, garis bawah, atau tanda hubung).');
    if ($newPass!=='' && strlen($newPass)<10) throw new RuntimeException('Password baru minimal 10 karakter.');
    if ($newPass!==$confirm) throw new RuntimeException('Konfirmasi password tidak sama.');
    $pdo=db(); $q=$pdo->prepare('INSERT INTO admin_settings(setting_key,setting_value) VALUES (?,?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)');
    $q->execute(['username',$newUser]); if($newPass!=='')$q->execute(['password_hash',password_hash($newPass,PASSWORD_DEFAULT)]);
    $notice='Username dan pengaturan akun pengelola berhasil diperbarui.';
  } catch(Throwable $e){$error=$e->getMessage();}
}
function h($v){return htmlspecialchars((string)$v,ENT_QUOTES,'UTF-8');}
function adminDatabaseIdentity(){
  $meta=db()->query('SELECT DATABASE() AS database_name, @@hostname AS server_host, @@port AS server_port')->fetch();
  $database=(string)($meta['database_name']??DB_NAME); $host=(string)($meta['server_host']??DB_HOST); $port=(string)($meta['server_port']??'');
  return strtoupper(substr(hash('sha256',$host.'|'.$port.'|'.$database.'|'.DB_USER),0,10));
}
function adminHasMeaningfulProgress($value){
  if(is_array($value)){foreach($value as $item)if(adminHasMeaningfulProgress($item))return true;return false;}
  if(is_string($value))return trim($value)!=='';
  if(is_bool($value))return $value;
  if(is_int($value)||is_float($value))return true;
  return false;
}
function adminHasTeacherInput(array $progress){
  foreach(['scores','activities','projectForms','unitReflections','finalReflections'] as $key){
    if(isset($progress[$key]) && adminHasMeaningfulProgress($progress[$key])) return true;
  }
  return false;
}
$reflectionQuestions = [
  'unit1' => [
    'Apa pemahaman baru yang saya peroleh tentang literasi digital?',
    'Area kompetensi DigCompEdu apa yang paling relevan dengan kebutuhan saya sebagai guru Seni Tari?',
    'Bagaimana saya akan menerapkan pemahaman ini dalam pembelajaran berikutnya?'
  ],
  'unit2' => [
    'Jenis media digital apa yang paling sesuai untuk materi Seni Tari yang saya ajarkan?',
    'Apa pertimbangan utama saya saat memilih media digital?',
    'Keterampilan apa yang perlu saya tingkatkan untuk membuat media digital?'
  ],
  'unit3' => ['Bagaimana pengalaman saya mengikuti kegiatan proyek pada KB 3?']
];
$projectFieldLabels = [
  'nama' => 'Nama guru',
  'judul' => 'Judul proyek',
  'tujuan' => 'Tujuan',
  'permasalahan' => 'Permasalahan',
  'rancangan' => 'Rancangan',
  'alat' => 'Alat dan bahan',
  'langkah' => 'Langkah kerja',
  'evaluasi' => 'Evaluasi',
  'refleksi' => 'Refleksi'
];
$rubric=[['Kesesuaian produk dengan tujuan',20],['Ketepatan dan kualitas informasi',20],['Desain dan kreativitas',20],['Pemanfaatan teknologi digital',20],['Etika digital dan penggunaan sumber',10],['Kelayakan dan kemudahan penggunaan',10]];
$activePage = (($_GET['page'] ?? 'rekap') === 'account') ? 'account' : 'rekap';
$teacherFilterValue = ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['save_rubric']))
  ? ($_POST['selected_teacher'] ?? $_POST['teacher_code'] ?? 'ALL')
  : ($_GET['guru'] ?? 'ALL');
$selectedTeacher = strtoupper(trim((string)$teacherFilterValue));
if ($selectedTeacher !== 'ALL' && !preg_match('/^G([1-9]|10)$/', $selectedTeacher)) {
  $selectedTeacher = 'ALL';
}
if (!empty($_SESSION['admin_authenticated']) && $_SERVER['REQUEST_METHOD']==='POST' && isset($_POST['save_rubric'])) {
  try {
    if (!hash_equals($_SESSION['admin_csrf'],(string)($_POST['csrf']??''))) throw new RuntimeException('Sesi formulir tidak valid. Muat ulang halaman.');
    $code=strtoupper(trim((string)($_POST['teacher_code']??'')));
    if (!preg_match('/^G([1-9]|10)$/',$code)) throw new RuntimeException('Kode guru tidak valid.');
    $allowed=['proyek1','proyek2','proyek3']; $submitted=$_POST['scores']??[];
    $pdo=db(); $pdo->beginTransaction();
    $q=$pdo->prepare('SELECT progress_json FROM teacher_progress WHERE teacher_code=? FOR UPDATE'); $q->execute([$code]); $row=$q->fetch();
    $progress=$row ? (json_decode($row['progress_json'],true) ?: []) : [];
    $progress['projectScores']=$progress['projectScores']??[];
    $activeProject=(string)($_POST['active_project']??'');
    foreach($allowed as $project){
      if($activeProject!==$project) continue;
      $scores=[]; $total=0; $complete=true;
      foreach($rubric as $i=>$criterion){
        $v=isset($submitted[$project][$i])?(int)$submitted[$project][$i]:0;
        if($v<1 || $v>4){$complete=false;$scores[$i]=null;} else {$scores[$i]=$v;$total+=($v/4)*$criterion[1];}
      }
      $note=trim((string)($_POST['notes'][$project]??''));
      if($complete){$progress['projectScores'][$project]=['scores'=>$scores,'total'=>(int)round($total),'note'=>$note,'assessed_at'=>date('Y-m-d H:i:s')];}
      elseif($note!=='' || array_filter($scores,fn($v)=>$v!==null)){$progress['projectScores'][$project]=['scores'=>$scores,'total'=>null,'note'=>$note,'assessed_at'=>null];}
    }
    $json=json_encode($progress,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);
    $up=$pdo->prepare('INSERT INTO teacher_progress (teacher_code,progress_json) VALUES (?,?) ON DUPLICATE KEY UPDATE progress_json=VALUES(progress_json),updated_at=CURRENT_TIMESTAMP');
    $up->execute([$code,$json]); $pdo->commit();
    $notice='Penilaian untuk '.$code.' berhasil disimpan. Guru dapat melihat nilai pada bagian Rubrik Penilaian Proyek di menu Petunjuk Penggunaan.';
  } catch(Throwable $e){ if(isset($pdo) && $pdo->inTransaction())$pdo->rollBack(); $error=$e->getMessage(); }
}
?><!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Panel Rekap Guru · E-Modul Seni Tari</title>
<link rel="icon" type="image/png" href="assets/logo.png">
<link rel="apple-touch-icon" href="assets/logo.png">
<link rel="stylesheet" href="css/style.css?v=15">
<style>
:root{--admin-ink:#2b2926;--admin-muted:#625c55;--admin-line:#e8e1d8;--admin-paper:#fff;--admin-warm:#f7f3ee;--admin-accent:#9a5b35;}
body.admin-page{min-height:100vh;background:#f5f2ed;color:var(--admin-ink);font-size:14px;}
.admin-shell{display:grid;grid-template-columns:250px minmax(0,1fr);min-height:100vh;}
.admin-sidebar{position:sticky;top:0;align-self:start;display:flex;flex-direction:column;width:250px;height:100vh;min-width:0;overflow-y:auto;padding:22px 15px;background:#302923;color:#fff;z-index:20;}
.admin-brand{display:flex;align-items:center;gap:11px;min-width:0;padding:5px 5px 20px;border-bottom:1px solid rgba(255,255,255,.14);}
.admin-brand img{display:block;width:44px;height:44px;flex:0 0 44px;object-fit:contain;background:#fff;border-radius:10px;padding:2px;}
.admin-brand div{min-width:0;}.admin-brand strong{display:block;font-size:15px;line-height:1.25;}.admin-brand small{display:block;margin-top:3px;color:#ded2c8;font-size:11px;line-height:1.4;}
.admin-sidebar nav{display:grid;grid-template-columns:1fr;gap:7px;width:100%;margin-top:20px;padding:0;}
.admin-sidebar nav a{display:flex;align-items:center;gap:9px;min-width:0;padding:12px 11px;border-radius:10px;color:#f7eee7;text-decoration:none;font-size:12px;line-height:1.45;}
.admin-sidebar nav a span{min-width:0;}.admin-sidebar nav a.active,.admin-sidebar nav a:hover{background:rgba(255,255,255,.14);color:#fff;}
.admin-main{min-width:0;width:100%;padding:30px clamp(16px,3vw,42px) 48px;}
.admin-main>.admin-head{max-width:1500px;margin:0 0 22px;}
.admin-head{display:flex;justify-content:space-between;align-items:flex-start;gap:18px;}
.admin-head h1{margin:5px 0 8px;font:700 31px/1.2 "Playfair Display",Georgia,serif;}
.admin-head .muted{max-width:760px;margin:0;color:var(--admin-muted);font-size:13px;line-height:1.6;}
.admin-main>.panel,.admin-main>section.panel{max-width:1500px;margin:0 0 20px;padding:20px;background:var(--admin-paper);border:1px solid var(--admin-line);border-radius:16px;box-shadow:0 8px 24px rgba(55,40,25,.04);}
.admin-main .panel h2{font-size:22px;}.admin-main .muted{color:var(--admin-muted);font-size:13px;line-height:1.6;}
.admin-main .error,.login-admin .error{padding:11px 13px;border-radius:9px;background:#fff0ef;color:#8e2925;font-size:13px;}
.admin-main .notice{padding:12px 14px;border:1px solid #cfe5d5;border-radius:10px;background:#f0f8f2;color:#205b39;font-size:13px;line-height:1.55;}
.admin-overview{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:18px;padding:16px 18px!important;}
.admin-overview strong{display:block;font-size:14px;}.admin-overview .overview-note{margin-top:3px;color:var(--admin-muted);font-size:12px;}
.admin-overview-count{display:flex;align-items:baseline;gap:7px;white-space:nowrap;}.admin-overview-count b{font-size:26px;color:#75452c;}
.teacher-list{display:grid;gap:18px;max-width:1500px;}
.teacher-card{min-width:0;padding:20px;background:#fff;border:1px solid var(--admin-line);border-radius:16px;box-shadow:0 8px 24px rgba(55,40,25,.04);}
.teacher-card-head{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;padding-bottom:15px;border-bottom:1px solid #eee8e0;}
.teacher-identity{display:flex;align-items:center;gap:12px;min-width:0;}
.teacher-code{display:grid;place-items:center;flex:0 0 48px;width:48px;height:48px;border-radius:13px;background:#f1e6dc;color:#684127;font-size:15px;font-weight:800;}
.teacher-identity h2{margin:0 0 4px;font-size:19px;line-height:1.3;color:#2f2b27;}.teacher-identity p{margin:0;color:var(--admin-muted);font-size:12px;line-height:1.5;}
.teacher-state{flex:0 0 auto;max-width:220px;padding:7px 10px;border-radius:999px;background:#f1f0ed;color:#5e5851;font-size:11px;font-weight:700;line-height:1.4;text-align:center;}
.teacher-state.has-data{background:#eaf4ed;color:#255e3d;}.teacher-state.admin-only{background:#fbf1df;color:#80551b;}.teacher-state.empty{background:#f8e9e7;color:#8e302c;}
.teacher-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:15px 0;}
.metric-card{min-width:0;padding:11px 13px;border:1px solid #eee7df;border-radius:11px;background:#fcfaf7;}
.metric-card span{display:block;color:var(--admin-muted);font-size:11px;line-height:1.45;}.metric-card strong{display:block;margin-top:3px;color:#37312b;font-size:18px;line-height:1.3;}
.quiz-score-panel{margin:0 0 15px;padding:13px 14px;border:1px solid #eee7df;border-radius:12px;background:#fff;}
.quiz-score-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:10px;}.quiz-score-head h3{margin:0;color:#39332d;font-size:14px;line-height:1.4;}.quiz-score-head span{color:var(--admin-muted);font-size:11px;line-height:1.45;}
.quiz-score-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;}
.quiz-score-item{min-width:0;padding:10px 11px;border:1px solid #eee8e0;border-radius:9px;background:#fcfaf8;}
.quiz-score-item-top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:7px;color:#603d28;font-size:12px;font-weight:800;}
.quiz-score-status{color:#6c6258;font-size:10px;font-weight:700;white-space:nowrap;}.quiz-score-status.passed{color:#286143;}
.quiz-score-values{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;}
.quiz-score-values div{min-width:0;color:var(--admin-muted);font-size:10px;line-height:1.4;}.quiz-score-values strong{display:block;margin-top:2px;color:#37312b;font-size:16px;line-height:1.3;}
.quiz-score-empty{margin:0;color:#82796f;font-size:11px;font-style:italic;line-height:1.5;}
.teacher-info-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:12px;}
.admin-info-card{min-width:0;padding:14px;border:1px solid #eee7df;border-radius:12px;background:#fff;}
.admin-info-card h3{margin:0 0 9px;color:#39332d;font-size:14px;line-height:1.4;}
.admin-info-card details{min-width:0;margin:7px 0 0;border:1px solid #eee8e0;border-radius:9px;background:#fcfaf8;}
.admin-info-card details>summary{cursor:pointer;padding:10px 12px;color:#70452d;font-size:13px;font-weight:750;line-height:1.45;}
.admin-info-card details[open]>summary{border-bottom:1px solid #eee8e0;}
.detail-body{padding:4px 11px 10px;min-width:0;}
.response-item{margin:9px 0;padding:10px 11px;border:1px solid #eee8e0;border-radius:8px;background:#fff;}
.response-item strong{display:block;color:#39342e;font-size:13px;line-height:1.5;}
.response-item p{margin:6px 0 0;color:#34302c;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;line-height:1.65;}
.response-empty{color:#82796f!important;font-style:italic;}
.project-link-row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid #f0ebe5;font-size:13px;line-height:1.5;}
.project-link-row:last-child{border-bottom:0;}.project-link-row a{color:#804b2b;font-weight:750;}
.project-link-row span{color:var(--admin-muted);}
.assessment-area{margin-top:17px;padding:16px;border:1px solid #e8dfd5;border-radius:13px;background:#fcfaf7;}
.assessment-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:9px;}.assessment-head h3{margin:0;color:#352f29;font-size:16px;}.assessment-head p{margin:3px 0 0;max-width:650px;color:var(--admin-muted);font-size:12px;line-height:1.5;}
.score-project-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:11px;align-items:start;}
.score-project{min-width:0;border:1px solid #e6ddd2;border-radius:11px;background:#fff;overflow:hidden;}
.score-project>summary{cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:12px 13px;color:#603d28;font-size:13px;font-weight:800;line-height:1.45;background:#f7f1eb;}
.score-project>summary span{color:#685e54;font-size:11px;font-weight:650;}
.score-project[open]>summary{border-bottom:1px solid #e9e1d8;}
.score-editor{width:100%;min-width:0;margin:0;padding:13px;}
.score-editor h4{margin:0 0 10px;font-size:14px;color:#38322c;}
.score-grid{display:grid;grid-template-columns:minmax(0,1fr) 92px;gap:9px 10px;align-items:center;}
.score-grid label{color:#403a34;font-size:12px;line-height:1.45;}
.score-grid select,.score-editor textarea{width:100%;min-width:0;padding:9px 10px;border:1px solid #d8cec2;border-radius:8px;background:#fff;color:#292520;font:inherit;font-size:13px;}
.score-editor textarea{margin-top:6px;min-height:75px;resize:vertical;line-height:1.55;}
.score-editor .field-label{display:block;margin:14px 0 5px;color:#403a34;font-size:12px;font-weight:750;}
.score-current{margin:10px 0 0;color:#514940;font-size:12px;line-height:1.5;}
.score-editor button{width:100%;margin-top:10px;justify-content:center;}
.account-panel{max-width:740px!important;margin:0!important;padding:25px!important;}.account-panel form{max-width:560px;width:100%;}
.account-panel .field-label{display:block;margin:16px 0 6px;font-size:13px;font-weight:700;}.account-panel .form-control,.login-admin .form-control{width:100%;}.account-panel .btn{margin-top:14px;}
.admin-login-card .field-label{display:block;margin:14px 0 6px;color:#494139;font-size:12px;font-weight:700;line-height:1.6;}
.admin-login-card .form-control{display:block;width:100%;border:1px solid #dcd2c7;border-radius:10px;padding:11px 12px;background:#fff;color:#24221f;font:12px/1.6 Inter,system-ui,sans-serif;outline:none;}
.admin-login-card .form-control:focus{border-color:#9a5b35;box-shadow:0 0 0 3px rgba(154,91,53,.12);}
.admin-login-card .admin-login-error{padding:10px 12px;border-radius:9px;background:#fff0ef;color:#8e2925!important;font-size:12px!important;text-align:left!important;}
.admin-login-card .login-submit{width:100%;justify-content:center;margin-top:14px;}
.teacher-filter-panel{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:15px;padding:15px 18px;}
.teacher-filter-copy{min-width:0;}.teacher-filter-copy strong{display:block;color:#39332d;font-size:14px;}.teacher-filter-copy p{margin:4px 0 0;color:var(--admin-muted);font-size:12px;line-height:1.5;}
.teacher-filter-form{display:flex;align-items:center;justify-content:flex-end;gap:9px;min-width:min(100%,340px);margin-left:auto;}.teacher-filter-form label{flex:0 0 auto;color:#494139;font-size:12px;font-weight:750;}
.teacher-filter-form select{width:145px;min-width:0;padding:9px 11px;border:1px solid #d8cec2;border-radius:9px;background:#fff;color:#292520;font:inherit;font-size:13px;}
.login-access-teacher{display:inline-flex;align-items:center;justify-content:center;gap:4px;width:auto;margin:9px 0 0 auto;padding:4px 2px;border:0;background:transparent;color:#806047;text-decoration:none;font-size:10px;font-weight:650;line-height:1.3;transition:color .15s ease;}
.login-access-teacher:hover{color:#57351f;text-decoration:underline;}
.admin-login-card form{display:flex;flex-direction:column;align-items:stretch;}
.admin-login-card form .login-access-teacher{align-self:flex-end;}
@media(max-width:640px){.teacher-filter-panel{align-items:stretch;flex-direction:column;}.teacher-filter-form{width:100%;min-width:0;justify-content:flex-end;}.teacher-filter-form select{flex:1;width:auto;max-width:220px;}}
@media(max-width:1100px){.score-project-grid{grid-template-columns:repeat(2,minmax(0,1fr));}}
@media(max-width:900px){.admin-shell{grid-template-columns:215px minmax(0,1fr);}.admin-sidebar{width:215px;padding:20px 12px;}.admin-main{padding:25px 16px 38px;}.admin-head h1{font-size:27px;}}
@media(max-width:700px){.teacher-metrics{grid-template-columns:repeat(2,minmax(0,1fr));}.teacher-info-grid{grid-template-columns:minmax(0,1fr);}.score-project-grid{grid-template-columns:minmax(0,1fr);}.quiz-score-grid{grid-template-columns:minmax(0,1fr);}.quiz-score-head{align-items:flex-start;flex-direction:column;gap:3px;}}
@media(max-width:640px){.admin-shell{grid-template-columns:minmax(0,1fr);}.admin-sidebar{position:relative;top:auto;width:100%;height:auto;min-height:0;padding:14px 14px 12px;}.admin-brand{padding-bottom:12px;}.admin-sidebar nav{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:12px;}.admin-sidebar nav a{padding:10px 9px;font-size:11px;}.admin-main{padding:20px 12px 32px;}.admin-head{flex-direction:column;align-items:flex-start;gap:12px;}.admin-head h1{font-size:25px;}.admin-main>.panel,.admin-main>section.panel{padding:14px;}.account-panel{padding:18px!important;}.teacher-card{padding:14px;}.teacher-card-head{flex-direction:column;align-items:flex-start;}.teacher-state{max-width:none;}.admin-overview{padding:14px!important;}}
@media(max-width:390px){.teacher-metrics{gap:7px;}.metric-card{padding:9px;}.teacher-identity h2{font-size:17px;}}

/* Kontrol sidebar responsif dan panel ringkasan-filter yang digabung. */
.admin-head-title{display:flex;align-items:flex-start;gap:12px;min-width:0;}
.admin-head-title>div{min-width:0;}
.admin-menu-btn{display:none;flex:0 0 auto;align-items:center;justify-content:center;width:38px;height:38px;margin-top:3px;border:0;border-radius:9px;background:#f1e5d8;color:#4b3829;font-size:20px;line-height:1;cursor:pointer;}
.admin-sidebar-overlay{display:none;}
.teacher-filter-panel{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:18px;margin-bottom:15px;padding:15px 18px;}
.teacher-filter-summary{display:flex;align-items:center;justify-content:space-between;gap:20px;min-width:0;}
.teacher-filter-copy{min-width:0;}
.teacher-filter-copy strong{display:block;color:#39332d;font-size:14px;}
.teacher-filter-copy p{margin:4px 0 0;color:var(--admin-muted);font-size:12px;line-height:1.5;}
.admin-overview-count{display:flex;align-items:baseline;gap:7px;flex:0 0 auto;white-space:nowrap;}
.admin-overview-count b{font-size:26px;color:#75452c;}
.teacher-filter-form{display:flex;align-items:center;justify-content:flex-end;gap:9px;min-width:0;margin:0;}
.teacher-filter-form label{flex:0 0 auto;color:#494139;font-size:12px;font-weight:750;}
.teacher-filter-form select{width:145px;min-width:0;padding:9px 11px;border:1px solid #d8cec2;border-radius:9px;background:#fff;color:#292520;font:inherit;font-size:13px;}
@media(max-width:900px){
  .teacher-filter-panel{grid-template-columns:minmax(0,1fr);}
  .teacher-filter-form{justify-content:flex-end;}
}
@media(max-width:640px){
  .teacher-filter-panel{gap:14px;}
  .teacher-filter-summary{align-items:flex-start;flex-direction:column;gap:8px;}
  .teacher-filter-form{width:100%;justify-content:space-between;}
  .teacher-filter-form select{flex:1;width:auto;max-width:220px;}
}
/* Sidebar responsif mengikuti pola buka-tutup pada index.php. */
@media(max-width:760px){
  .admin-shell{display:block;min-height:100vh;}
  .admin-sidebar{position:fixed;top:0;left:0;bottom:0;align-self:stretch;width:min(290px,86vw);height:100vh;min-height:0;padding:20px 14px;transform:translateX(-105%);transition:transform .25s ease;box-shadow:10px 0 30px rgba(0,0,0,.2);z-index:30;}
  .admin-sidebar.open{transform:translateX(0);}
  .admin-sidebar nav{grid-template-columns:1fr;gap:7px;margin-top:18px;padding:0;overflow-y:auto;min-height:0;}
  .admin-sidebar nav a{padding:12px 11px;font-size:12px;}
  .admin-main{width:100%;margin-left:0;padding:20px 15px 32px;}
  .admin-menu-btn{display:inline-flex;}
  .admin-sidebar-overlay.show{display:block;position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:25;}
  .admin-head{flex-direction:column;align-items:flex-start;gap:12px;}
  .admin-head-title{align-items:flex-start;}
  .admin-head h1{font-size:25px;}
}

</style>
</head>
<body class="admin-page">
<?php if(empty($_SESSION['admin_authenticated'])): ?>
<section class="login-screen" aria-label="Login pengelola">
  <div class="login-card admin-login-card">
    <img class="login-logo" src="https://upgrisba.ac.id/assets/images/logo-upgrisba.png" alt="Logo Universitas PGRI Sumatera Barat" onerror="this.src='assets/logo.png'">
    <div class="eyebrow">PENGELOLA E-MODUL</div>
    <h1>Selamat Datang</h1>
    <p>Masuk menggunakan akun pengelola untuk memantau hasil belajar dan memberikan penilaian proyek guru.</p>
    <?php if($error):?><p class="error admin-login-error" role="alert"><?=h($error)?></p><?php endif;?>
    <form method="post" autocomplete="on">
      <label class="field-label" for="adminUsernameInput">Username</label>
      <input id="adminUsernameInput" class="form-control" name="admin_username" type="text" autocomplete="username" autocapitalize="none" required>
      <label class="field-label" for="adminPasswordInput">Password</label>
      <input id="adminPasswordInput" class="form-control" name="admin_password" type="password" autocomplete="current-password" required>
      <button class="btn btn-primary login-submit" type="submit">Masuk ke Panel Pengelola →</button>
      <a class="login-access-teacher" href="index.php" aria-label="Akses Guru, buka halaman login guru">↗ <span>Akses Guru</span></a>
    </form>
    <small class="login-footnote">Gunakan akun pengelola yang telah ditetapkan.</small>
  </div>
</section>
<?php else: ?>
<div class="admin-shell">
  <aside class="admin-sidebar" id="adminSidebar" aria-label="Navigasi panel pengelola">
    <div class="admin-brand"><img class="brand-logo" src="assets/logo.png" alt="Logo E-Modul"><div><strong>E-Modul</strong><small>Panel Pengelola</small></div></div>
    <nav>
      <a class="<?= $activePage==='rekap' ? 'active' : '' ?>" href="admin.php?page=rekap">▦ <span>Rekap Hasil Guru</span></a>
      <a class="<?= $activePage==='account' ? 'active' : '' ?>" href="admin.php?page=account">⚙ <span>Ubah Username & Password</span></a>
    </nav>
  </aside>
  <div class="admin-sidebar-overlay" id="adminSidebarOverlay" aria-hidden="true"></div>
  <main class="admin-main">
    <div class="admin-head">
      <div class="admin-head-title">
        <button class="admin-menu-btn" id="adminMenuBtn" type="button" aria-label="Buka menu" aria-controls="adminSidebar" aria-expanded="false">☰</button>
        <div>
          <div class="eyebrow">PANEL PENGELOLA</div>
          <h1><?= $activePage==='account' ? 'Pengaturan Akun Pengelola' : 'Rekap Hasil Guru' ?></h1>
          <p class="muted"><?= $activePage==='account' ? 'Ubah username dan password untuk menjaga akses panel pengelola.' : 'Lihat jawaban guru dan berikan penilaian proyek dalam tampilan yang lebih sederhana.' ?></p>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">
        <?php if($activePage!=='account'):?><a class="btn btn-outline" href="admin.php?page=rekap&guru=<?=rawurlencode($selectedTeacher)?>&refresh=<?=time()?>">Muat ulang data</a><?php endif;?>
        <a class="btn btn-outline" href="admin.php?logout=1">Keluar</a>
      </div>
    </div>
    <?php if($error):?><p class="error"><?=h($error)?></p><?php endif;?>
    <?php if($notice):?><p class="notice"><?=h($notice)?></p><?php endif;?>
    <?php if($activePage==='account'): ?>
      <section class="panel admin-section account-panel" id="akun-pengelola">
        <h2>Ubah Username dan Password Pengelola</h2>
        <p class="muted">Isi username baru. Password baru dapat dikosongkan jika hanya ingin mengganti username.</p>
        <form method="post">
          <input type="hidden" name="csrf" value="<?=h($_SESSION['admin_csrf'])?>"><input type="hidden" name="save_admin_account" value="1">
          <label class="field-label">Username baru</label><input class="form-control" name="new_username" minlength="4" maxlength="40" value="<?=h(adminCredentials()[0])?>" required>
          <label class="field-label">Password baru (opsional)</label><input class="form-control" name="new_password" type="password" minlength="10" autocomplete="new-password">
          <label class="field-label">Konfirmasi password baru</label><input class="form-control" name="confirm_password" type="password" autocomplete="new-password">
          <button class="btn btn-primary" type="submit">Simpan Perubahan Akun</button>
        </form>
      </section>
    <?php else: ?>
      <?php try {
        $pdo=db();
        $rows=$pdo->query('SELECT t.teacher_code,t.display_name,t.is_active,p.teacher_code AS progress_teacher_code,p.progress_json,p.updated_at FROM teacher_accounts t LEFT JOIN teacher_progress p ON p.teacher_code=t.teacher_code ORDER BY t.teacher_code')->fetchAll();
        $progressCount=0; $latestSaved='';
        foreach($rows as $scan){
          $scanData=json_decode($scan['progress_json']??'{}',true)?:[];
          if(adminHasTeacherInput($scanData)){$progressCount++;if(!empty($scan['updated_at'])&&$scan['updated_at']>$latestSaved)$latestSaved=$scan['updated_at'];}
        }
      ?>
      <section class="panel teacher-filter-panel" aria-label="Ringkasan dan pemilihan guru">
        <div class="teacher-filter-summary">
          <div class="teacher-filter-copy">
            <strong>Ringkasan pengisian guru</strong>
            <p>Pembaruan terakhir: <?=h($latestSaved?:'Belum ada data')?></p>
          </div>
          <div class="admin-overview-count"><b><?=h($progressCount)?></b><span class="muted">dari <?=h(count($rows))?> akun guru sudah mengisi</span></div>
        </div>
        <form class="teacher-filter-form" method="get" action="admin.php">
          <input type="hidden" name="page" value="rekap">
          <label for="teacherFilter">Pilih guru</label>
          <select id="teacherFilter" name="guru" onchange="this.form.submit()">
            <option value="ALL" <?=$selectedTeacher==='ALL'?'selected':''?>>Semua Guru</option>
            <?php for($i=1;$i<=10;$i++):$teacherOption='G'.$i;?>
              <option value="<?=h($teacherOption)?>" <?=$selectedTeacher===$teacherOption?'selected':''?>><?=h($teacherOption)?></option>
            <?php endfor;?>
          </select>
        </form>
      </section>
      <div class="teacher-list">
      <?php foreach($rows as $row):
        if($selectedTeacher !== 'ALL' && strtoupper((string)$row['teacher_code']) !== $selectedTeacher) continue;
        $d=json_decode($row['progress_json']??'{}',true)?:[];
        $rowHasData=adminHasTeacherInput($d);
        $rowHasAdminAssessment=adminHasMeaningfulProgress($d['projectScores']??[]);
        $scores=$d['scores']??[]; $projects=$d['projectForms']??[]; $activities=$d['activities']??[];
        $reflections=$d['unitReflections']??[]; $final=$d['finalReflections']??[]; $projectScores=$d['projectScores']??[];
        $debugProjects=0;
        foreach(['proyek1','proyek2','proyek3'] as $projectKey){
          $form=$projects[$projectKey]??[]; $hasProject=false;
          if(is_array($form)){foreach($form as $value){if(is_scalar($value)&&trim((string)$value)!==''){$hasProject=true;break;}}}
          if($hasProject)$debugProjects++;
        }
        $debugReflections=0;
        foreach($reflections as $reflectionGroup){if(is_array($reflectionGroup))foreach($reflectionGroup as $answer){if(is_scalar($answer)&&trim((string)$answer)!=='')$debugReflections++;}}
        foreach($final as $answer){if(is_scalar($answer)&&trim((string)$answer)!=='')$debugReflections++;}
        $quizCount=0; foreach($scores as $scoreItem){if(is_array($scoreItem)&&isset($scoreItem['best']))$quizCount++;}
        $activityCount=0; foreach($activities as $activity){if(!empty($activity))$activityCount++;}
        $assessedCount=0; foreach(['proyek1','proyek2','proyek3'] as $projectKey){if(isset($projectScores[$projectKey]['total'])&&$projectScores[$projectKey]['total']!==null)$assessedCount++;}
        if($rowHasData){$stateClass='has-data';$stateLabel='Ada jawaban guru';}
        elseif($rowHasAdminAssessment){$stateClass='admin-only';$stateLabel='Penilaian admin tersedia';}
        elseif(!empty($row['progress_teacher_code'])){$stateClass='empty';$stateLabel='Belum ada isian guru';}
        else{$stateClass='empty';$stateLabel='Belum ada data';}
      ?>
        <article class="teacher-card" id="teacher-card-<?=h($row['teacher_code'])?>">
          <header class="teacher-card-head">
            <div class="teacher-identity">
              <div class="teacher-code"><?=h($row['teacher_code'])?></div>
              <div><h2><?=h($row['display_name']?:'Nama belum tersedia')?></h2><p>Terakhir disimpan: <?=h($row['updated_at']?:'Belum ada data')?></p></div>
            </div>
            <span class="teacher-state <?=$stateClass?>"><?=h($stateLabel)?></span>
          </header>
          <div class="teacher-metrics">
            <div class="metric-card"><span>Proyek dengan isian</span><strong><?=h($debugProjects)?> / 3</strong></div>
            <div class="metric-card"><span>Jawaban refleksi</span><strong><?=h($debugReflections)?></strong></div>
            <div class="metric-card"><span>Kuis dengan nilai</span><strong><?=h($quizCount)?> / 3</strong></div>
            <div class="metric-card"><span>Proyek sudah dinilai</span><strong><?=h($assessedCount)?> / 3</strong></div>
          </div>
          <section class="quiz-score-panel" aria-label="Nilai kuis guru">
            <div class="quiz-score-head"><h3>Nilai Kuis KB 1–3</h3><span>Menampilkan nilai terakhir dan nilai terbaik yang tersimpan.</span></div>
            <div class="quiz-score-grid">
              <?php foreach(['unit1'=>'KB 1','unit2'=>'KB 2','unit3'=>'KB 3'] as $unitId=>$unitLabel):
                $quizData=is_array($scores[$unitId]??null)?$scores[$unitId]:[];
                $latestQuiz=$quizData['latest']??null;
                $bestQuiz=$quizData['best']??null;
                $hasQuizScore=($latestQuiz!==null && $latestQuiz!=='') || ($bestQuiz!==null && $bestQuiz!=='');
                $quizPassed=!empty($quizData['passed']) || ($bestQuiz!==null && is_numeric($bestQuiz) && (float)$bestQuiz>=80);
              ?>
                <div class="quiz-score-item">
                  <div class="quiz-score-item-top"><span><?=h($unitLabel)?></span><span class="quiz-score-status <?=$quizPassed?'passed':''?>"><?= $hasQuizScore ? ($quizPassed?'Tuntas':'Belum tuntas') : 'Belum dikerjakan' ?></span></div>
                  <?php if($hasQuizScore): ?>
                    <div class="quiz-score-values">
                      <div>Nilai terakhir<strong><?=($latestQuiz!==null && $latestQuiz!==''?h($latestQuiz).'/100':'—')?></strong></div>
                      <div>Nilai terbaik<strong><?=($bestQuiz!==null && $bestQuiz!==''?h($bestQuiz).'/100':'—')?></strong></div>
                    </div>
                  <?php else: ?>
                    <p class="quiz-score-empty">Belum ada nilai kuis.</p>
                  <?php endif; ?>
                </div>
              <?php endforeach; ?>
            </div>
          </section>
          <div class="teacher-info-grid">
            <section class="admin-info-card">
              <h3>Refleksi KB 1–3</h3>
              <?php foreach(['unit1','unit2','unit3'] as $u):
                $reflectionData=$reflections[$u]??[]; $answered=0;
                foreach(array_keys($reflectionQuestions[$u]) as $ri){if(trim((string)($reflectionData['r'.$ri]??''))!=='')$answered++;}
                if($u==='unit3' && !empty($reflectionData['mood']))$answered++;
              ?>
                <details>
                  <summary>KB <?=substr($u,-1)?> · <?=h($answered)?> jawaban terisi</summary>
                  <div class="detail-body">
                    <?php if($u==='unit3'): ?>
                      <div class="response-item"><strong>Pengalaman KB 3</strong><p><?=h($reflectionData['mood']??'Belum memilih emoji')?></p><?php if(!empty($reflectionData['reason'])):?><p><strong>Alasan:</strong><br><?=h($reflectionData['reason'])?></p><?php endif;?></div>
                    <?php else: foreach($reflectionQuestions[$u] as $ri=>$question):$answer=$reflectionData['r'.$ri]??''; ?>
                      <div class="response-item"><strong><?=h($ri+1)?>. <?=h($question)?></strong><p class="<?=trim((string)$answer)===''?'response-empty':''?>"><?=h(trim((string)$answer)!==''?$answer:'Belum dijawab')?></p></div>
                    <?php endforeach; endif;?>
                  </div>
                </details>
              <?php endforeach;?>
            </section>
            <section class="admin-info-card">
              <h3>Refleksi Akhir Pembelajaran</h3>
              <details>
                <summary>Lihat jawaban refleksi akhir</summary>
                <div class="detail-body">
                  <?php $finalQuestions=['Bagaimana perubahan pemahaman dan keterampilan digital saya setelah mengikuti e-modul ini?','Produk digital apa yang paling bermanfaat untuk kegiatan pembelajaran Seni Tari saya?','Bagaimana saya akan menerapkan kompetensi digital yang telah dikembangkan?','Apa rencana pengembangan kompetensi digital saya selanjutnya?'];
                  foreach($finalQuestions as $fi=>$question):$answer=trim((string)($final['r'.$fi]??''));?>
                    <div class="response-item"><strong><?=h($fi+1)?>. <?=h($question)?></strong><p class="<?=$answer===''?'response-empty':''?>"><?=h($answer!==''?$answer:'Belum dijawab')?></p></div>
                  <?php endforeach;?>
                </div>
              </details>
            </section>
            <section class="admin-info-card">
              <h3>Tautan Hasil Proyek</h3>
              <?php foreach(['proyek1','proyek2','proyek3'] as $i=>$pr):
                $url=$projects[$pr]['hasil']??''; $hasValidProjectUrl=(bool)filter_var($url,FILTER_VALIDATE_URL);
              ?>
                <div class="project-link-row"><div><strong>Proyek <?=($i+1)?></strong><br><?php if($hasValidProjectUrl):?><a target="_blank" rel="noopener" href="<?=h($url)?>">Buka tautan hasil</a><?php else:?><span>Belum ada tautan</span><?php endif;?></div><span><?=$hasValidProjectUrl?'Tautan tersedia':'Belum tersedia'?></span></div>
              <?php endforeach;?>
            </section>
            <section class="admin-info-card">
              <h3>Isi LK Proyek 1–3</h3>
              <?php foreach(['proyek1'=>'Proyek 1','proyek2'=>'Proyek 2','proyek3'=>'Proyek 3'] as $pr=>$label):
                $formData=$projects[$pr]??[]; $filled=0;
                foreach($projectFieldLabels as $fieldKey=>$fieldLabel){if(trim((string)($formData[$fieldKey]??''))!=='')$filled++;}
              ?>
                <details>
                  <summary><?=h($label)?> · <?=h($filled)?>/<?=count($projectFieldLabels)?> isian</summary>
                  <div class="detail-body">
                    <?php foreach($projectFieldLabels as $fieldKey=>$fieldLabel):$fieldValue=trim((string)($formData[$fieldKey]??''));?>
                      <div class="response-item"><strong><?=h($fieldLabel)?></strong><p class="<?=$fieldValue===''?'response-empty':''?>"><?=h($fieldValue!==''?$fieldValue:'Belum diisi')?></p></div>
                    <?php endforeach;?>
                  </div>
                </details>
              <?php endforeach;?>
            </section>
          </div>
          <section class="assessment-area">
            <div class="assessment-head"><div><h3>Penilaian Proyek</h3><p>Pilih proyek yang akan dinilai. Formulir tampil di dalam kartu ini, tidak perlu menggeser layar ke samping.</p></div></div>
            <div class="score-project-grid">
              <?php foreach(['proyek1'=>'Proyek 1','proyek2'=>'Proyek 2','proyek3'=>'Proyek 3'] as $pr=>$label):
                $currentTotal=$projectScores[$pr]['total']??null;
              ?>
                <details class="score-project">
                  <summary><?=h($label)?><span><?=($currentTotal!==null?'Nilai '.h($currentTotal).'/100':'Belum dinilai')?></span></summary>
                  <form class="score-editor" method="post">
                    <input type="hidden" name="csrf" value="<?=h($_SESSION['admin_csrf'])?>">
                    <input type="hidden" name="teacher_code" value="<?=h($row['teacher_code'])?>">
                    <input type="hidden" name="selected_teacher" value="<?=h($selectedTeacher)?>">
                    <input type="hidden" name="save_rubric" value="1">
                    <input type="hidden" name="active_project" value="<?=h($pr)?>">
                    <h4>Rubrik <?=h($label)?></h4>
                    <div class="score-grid">
                      <?php foreach($rubric as $i=>$criterion):$selected=$projectScores[$pr]['scores'][$i]??'';?>
                        <label for="score-<?=h($row['teacher_code'])?>-<?=h($pr)?>-<?=$i?>"><?=h($criterion[0])?> <span>(<?=h($criterion[1])?>%)</span></label>
                        <select id="score-<?=h($row['teacher_code'])?>-<?=h($pr)?>-<?=$i?>" name="scores[<?=h($pr)?>][<?=$i?>]" required>
                          <option value="">Pilih skor</option>
                          <?php for($n=1;$n<=4;$n++):?><option value="<?=$n?>" <?=((string)$selected===(string)$n)?'selected':''?>><?=$n?> · <?=['','Perlu bimbingan','Cukup','Baik','Sangat baik'][$n]?></option><?php endfor;?>
                        </select>
                      <?php endforeach;?>
                    </div>
                    <label class="field-label" for="note-<?=h($row['teacher_code'])?>-<?=h($pr)?>">Catatan untuk guru</label>
                    <textarea id="note-<?=h($row['teacher_code'])?>-<?=h($pr)?>" name="notes[<?=h($pr)?>]" rows="3" placeholder="Tuliskan catatan penilaian (opsional)"><?=h($projectScores[$pr]['note']??'')?></textarea>
                    <button class="btn btn-primary" type="submit">Simpan Nilai <?=h($label)?></button>
                  </form>
                </details>
              <?php endforeach;?>
            </div>
          </section>
        </article>
      <?php endforeach;?>
      </div>
      <p class="muted" style="max-width:1500px;margin:14px 2px 0;">Skala penilaian setiap aspek adalah 1–4. Nilai akhir dihitung berdasarkan bobot masing-masing aspek. Setelah disimpan, nilai dan catatan dapat dilihat guru pada bagian Rubrik Penilaian Proyek di menu Petunjuk Penggunaan.</p>
      <?php } catch(Throwable $e) { echo '<section class="panel"><p class="error">Database belum tersedia. Impor database.sql dan periksa config.php.</p></section>'; } ?>
    <?php endif; ?>
  </main>
</div>
<?php endif; ?>
<script>
(() => {
  const sidebar = document.getElementById('adminSidebar');
  const menuButton = document.getElementById('adminMenuBtn');
  const overlay = document.getElementById('adminSidebarOverlay');
  if (!sidebar || !menuButton || !overlay) return;

  const closeSidebar = () => {
    sidebar.classList.remove('open');
    overlay.classList.remove('show');
    overlay.setAttribute('aria-hidden', 'true');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Buka menu');
  };

  const openSidebar = () => {
    sidebar.classList.add('open');
    overlay.classList.add('show');
    overlay.setAttribute('aria-hidden', 'false');
    menuButton.setAttribute('aria-expanded', 'true');
    menuButton.setAttribute('aria-label', 'Tutup menu');
  };

  menuButton.addEventListener('click', () => {
    if (sidebar.classList.contains('open')) closeSidebar();
    else openSidebar();
  });
  overlay.addEventListener('click', closeSidebar);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeSidebar();
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 760) closeSidebar();
  });
})();
</script>
</body>
</html>
