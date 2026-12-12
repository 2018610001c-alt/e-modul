(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const BUILD_ID = 'UJI-15';
  const DATA = window.EMODUL;
  console.info(`[E-Modul] JavaScript ${BUILD_ID} aktif`);
  const ROUTES = [
    'beranda', 'petunjuk', 'kompetensi', 'unit1', 'unit2', 'unit3',
    'evaluasi', 'referensi', 'glosarium'
  ];
  const TEACHER_CODE = document.body.dataset.teacherCode || 'guest';
  const STORAGE_KEY = `emodul-literasi-digital-seni-tari-${TEACHER_CODE}-v2`;
  let serverSaveTimer = null;
  let serverSaveQueue = Promise.resolve();
  let serverDatabaseInfo = null;
  let serverSyncComplete = document.body.dataset.authenticated !== '1';
  let stateChangedDuringSync = false;
  let serverSyncPromise = Promise.resolve();
  let state = loadState();
  let currentRoute = 'beranda';
  let toastTimer = null;

  function emptyState() {
    return { scores: {}, activities: {}, projectForms: {}, unitReflections: {}, finalReflections: {}, projectScores: {} };
  }

  // Pada data lama, sejumlah kelompok data tersimpan sebagai [] (array),
  // padahal kode formulir mengaksesnya dengan kunci teks seperti unit1/proyek1.
  // Properti bernama yang ditempelkan ke Array diabaikan oleh JSON.stringify,
  // sehingga jawaban tampak di kolom tetapi hilang dari localStorage/database.
  function normalizeStateBucket(value) {
    if (Array.isArray(value)) return Object.assign({}, value);
    if (value && typeof value === 'object') return { ...value };
    return {};
  }

  function normalizeProgressShape(value) {
    const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    const normalized = { ...emptyState(), ...source };
    ['scores', 'activities', 'projectForms', 'unitReflections', 'finalReflections', 'projectScores']
      .forEach(key => { normalized[key] = normalizeStateBucket(source[key]); });
    return normalized;
  }

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return normalizeProgressShape(saved);
    } catch (error) {
      console.warn('Penyimpanan lokal tidak dapat dibaca:', error);
      return emptyState();
    }
  }

  function sendServerProgress() {
    if (document.body.dataset.authenticated !== '1') return Promise.resolve(false);
    // Pastikan semua kelompok data berbentuk object sebelum JSON dikirim.
    state = normalizeProgressShape(state);
    // Snapshot dibuat ketika giliran request dijalankan agar request antrean tidak mengirim state yang sudah usang.
    serverSaveQueue = serverSaveQueue.catch(() => false).then(async () => {
      try {
        state = normalizeProgressShape(state);
        const payload = JSON.stringify({ action: 'save', progress: state });
        const response = await fetch('api.php', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
          cache: 'no-store',
          body: payload
        });
        const result = await response.json();
        if (!response.ok || !result.success || result.verified !== true) throw new Error(result.message || 'Verifikasi penyimpanan database gagal.');
        if (result.teacher_code && result.teacher_code !== TEACHER_CODE) throw new Error('Kode guru pada respons server tidak sesuai dengan akun yang sedang digunakan.');
        serverDatabaseInfo = result.database_info || serverDatabaseInfo;
        const summary = result.summary || {};
        const localHasTeacherData = hasTeacherInput(state);
        if (localHasTeacherData && summary.has_teacher_data !== true) {
          throw new Error('Server mengonfirmasi baris tersimpan, tetapi tidak menemukan isian guru di data yang dibaca ulang. Data belum dianggap tersinkron.');
        }
        document.documentElement.dataset.serverStatus = 'saved';
        const dbLabel = serverDatabaseInfo?.database_id ? ` · DB ${serverDatabaseInfo.database_id}` : '';
        const detail = formatServerSummary(summary);
        setServerStatus(`Tersimpan & diverifikasi · ${TEACHER_CODE}${detail ? ` · ${detail}` : ''}${dbLabel}`, 'saved');
        return true;
      } catch (error) {
        document.documentElement.dataset.serverStatus = 'error';
        console.warn('Penyimpanan server belum berhasil:', error.message);
        setServerStatus('Gagal diverifikasi di database', 'error');
        return false;
      }
    });
    return serverSaveQueue;
  }

  function setServerStatus(message, status = '') {
    const element = document.getElementById('serverSaveStatus');
    if (!element) return;
    element.textContent = `${message} · ${BUILD_ID}`;
    element.dataset.status = status;
  }

  function scheduleServerSave() {
    if (document.body.dataset.authenticated !== '1') return;
    if (!serverSyncComplete) { stateChangedDuringSync = true; return; }
    clearTimeout(serverSaveTimer);
    setServerStatus('Menunggu sinkronisasi…', 'pending');
    serverSaveTimer = setTimeout(async () => {
      await sendServerProgress();
    }, 500);
  }

  async function saveToServerNow(showMessage = false) {
    if (document.body.dataset.authenticated !== '1') return false;
    if (!serverSyncComplete) {
      stateChangedDuringSync = true;
      setServerStatus('Perubahan dicatat; menunggu pemeriksaan database awal…', 'pending');
      try { await serverSyncPromise; } catch (_) {}
    }
    if (!serverSyncComplete) return false;
    clearTimeout(serverSaveTimer);
    setServerStatus('Menyimpan ke database…', 'pending');
    const saved = await sendServerProgress();
    if (showMessage) {
      toast(saved
        ? 'Data berhasil disimpan dan diverifikasi di database.'
        : 'Data masih tersimpan di browser; pengiriman ke database gagal.');
    }
    return saved;
  }

  function saveState(showMessage = false) {
    try {
      state = normalizeProgressShape(state);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (!serverSyncComplete && document.body.dataset.authenticated === '1') stateChangedDuringSync = true;
      else scheduleServerSave();
      if (showMessage) toast('Perubahan berhasil disimpan.');
      updateNavStatuses();
      return true;
    } catch (error) {
      console.error(error);
      toast('Penyimpanan browser tidak tersedia atau ruang penyimpanan penuh.');
      return false;
    }
  }

  function hasMeaningfulProgress(value) {
    if (Array.isArray(value)) return value.some(hasMeaningfulProgress);
    if (value && typeof value === 'object') return Object.values(value).some(hasMeaningfulProgress);
    if (typeof value === 'string') return value.trim() !== '';
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return true;
    return false;
  }

  // projectScores adalah data milik pengelola, bukan bukti bahwa guru sudah mengisi e-modul.
  function hasTeacherInput(progress) {
    if (!progress || typeof progress !== 'object') return false;
    return ['scores', 'activities', 'projectForms', 'unitReflections', 'finalReflections']
      .some(key => hasMeaningfulProgress(progress[key]));
  }

  function isMeaningfulLeaf(value) {
    if (value === null || value === undefined) return false;
    if (typeof value === 'string') return value.trim() !== '';
    if (typeof value === 'boolean' || typeof value === 'number') return true;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === 'object') return Object.keys(value).length > 0;
    return false;
  }

  // Gabungkan isian lokal guru dengan data server. Nilai/catatan dari admin selalu diambil dari server.
  function mergeTeacherValue(serverValue, localValue) {
    if (localValue && typeof localValue === 'object' && !Array.isArray(localValue)) {
      const merged = serverValue && typeof serverValue === 'object' && !Array.isArray(serverValue)
        ? { ...serverValue }
        : {};
      Object.entries(localValue).forEach(([key, value]) => {
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          merged[key] = mergeTeacherValue(merged[key], value);
        } else if (isMeaningfulLeaf(value)) {
          merged[key] = value;
        }
      });
      return merged;
    }
    if (isMeaningfulLeaf(localValue)) return localValue;
    return serverValue;
  }

  function mergeTeacherProgress(serverProgress, localProgress) {
    const server = normalizeProgressShape(serverProgress);
    const local = normalizeProgressShape(localProgress);
    const merged = { ...emptyState(), ...server };
    ['scores', 'activities', 'projectForms', 'unitReflections', 'finalReflections'].forEach(key => {
      merged[key] = mergeTeacherValue(server[key] || {}, local[key] || {});
    });
    // Skor dan catatan penilaian hanya boleh berasal dari database/server admin.
    merged.projectScores = server.projectScores && typeof server.projectScores === 'object'
      ? server.projectScores
      : (local.projectScores && typeof local.projectScores === 'object' ? local.projectScores : {});
    return merged;
  }

  function teacherPayload(progress) {
    const value = normalizeProgressShape(progress);
    return {
      scores: value.scores || {},
      activities: value.activities || {},
      projectForms: value.projectForms || {},
      unitReflections: value.unitReflections || {},
      finalReflections: value.finalReflections || {}
    };
  }

  function formatServerSummary(summary = {}) {
    const parts = [];
    if (Number(summary.projects_with_data || 0) > 0) parts.push(`LK ${summary.projects_with_data}`);
    if (Number(summary.reflection_answers || 0) > 0) parts.push(`refleksi ${summary.reflection_answers}`);
    if (Number(summary.quiz_units_with_score || 0) > 0) parts.push(`kuis ${summary.quiz_units_with_score}`);
    if (Number(summary.activities_completed || 0) > 0) parts.push(`aktivitas ${summary.activities_completed}`);
    return parts.join(', ');
  }

  async function syncFromServer() {
    if (document.body.dataset.authenticated !== '1') {
      serverSyncComplete = true;
      return;
    }

    try {
      const response = await fetch('api.php', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ action: 'load' }), cache: 'no-store'
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Data guru tidak dapat dimuat.');
      if (result.teacher_code && result.teacher_code !== TEACHER_CODE) throw new Error('Kode guru pada respons server tidak sesuai.');
      serverDatabaseInfo = result.database_info || null;

      // Ambil snapshot SETELAH respons server tiba. Guru mungkin sudah mengetik saat fetch berlangsung.
      const localSnapshot = normalizeProgressShape(JSON.parse(JSON.stringify(state)));
      const localHadTeacherData = hasTeacherInput(localSnapshot);
      const editedDuringInitialLoad = stateChangedDuringSync;
      // Normalisasi data lama dari MySQL: [] harus menjadi {} untuk key teks.
      const serverProgress = normalizeProgressShape(result.progress);
      const serverHasTeacherData = hasTeacherInput(serverProgress);

      // Gabungkan data lokal dan server; penilaian rubrik admin tetap diambil dari server.
      state = mergeTeacherProgress(serverProgress, localSnapshot);
      const mergedTeacherData = hasTeacherInput(state);
      const mergedDiffersFromServer = JSON.stringify(teacherPayload(state)) !== JSON.stringify(teacherPayload(serverProgress));
      const mustUploadMergedData = editedDuringInitialLoad || (localHadTeacherData && mergedDiffersFromServer) || (mergedTeacherData && !serverHasTeacherData);

      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      serverSyncComplete = true;
      stateChangedDuringSync = false;

      if (mustUploadMergedData) {
        setServerStatus('Menggabungkan isian terbaru…', 'pending');
        const saved = await sendServerProgress();
        if (!saved) throw new Error('Isian terbaru belum berhasil disimpan dan diverifikasi di database.');
      } else if (serverHasTeacherData) {
        const dbLabel = serverDatabaseInfo?.database_id ? ` · DB ${serverDatabaseInfo.database_id}` : '';
        const detail = formatServerSummary(result.summary || {});
        setServerStatus(`Data guru dimuat dari database · ${TEACHER_CODE}${detail ? ` · ${detail}` : ''}${dbLabel}`, 'saved');
      } else {
        const dbLabel = serverDatabaseInfo?.database_id ? ` · DB ${serverDatabaseInfo.database_id}` : '';
        const adminScoreCount = Object.keys(serverProgress.projectScores || {}).length;
        setServerStatus(`Belum ada jawaban guru${adminScoreCount ? ' · Penilaian admin tetap dimuat' : ''} · ${TEACHER_CODE}${dbLabel}`, 'pending');
      }
      render(currentRoute, false);
    } catch (error) {
      serverSyncComplete = true;
      console.warn('Sinkronisasi database:', error.message);
      setServerStatus(`Sinkronisasi gagal: ${error.message}`, 'error');
    }
  }

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }

  function toast(message) {
    const element = $('#toast');
    element.textContent = `${message} · ${BUILD_ID}`;
    element.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove('show'), 2800);
  }

  function closeSidebar() {
    $('#sidebar').classList.remove('open');
    $('#sidebarOverlay').classList.remove('show');
    $('#menuBtn').setAttribute('aria-expanded', 'false');
  }

  function openSidebar() {
    $('#sidebar').classList.add('open');
    $('#sidebarOverlay').classList.add('show');
    $('#menuBtn').setAttribute('aria-expanded', 'true');
  }

  function pageHeader(kicker, title, description) {
    return `<div class="page-head"><div class="eyebrow">${esc(kicker || 'E-MODUL LITERASI DIGITAL')}</div><h1>${esc(title)}</h1><p>${esc(description)}</p></div>`;
  }

  function unitScore(unitId) {
    return Number(state.scores?.[unitId]?.best || 0);
  }

  function unitPassed(unitId) {
    return unitScore(unitId) >= 80;
  }

  function unitUnlocked(unitId) {
    if (unitId === 'unit1') return true;
    if (unitId === 'unit2') return unitPassed('unit1');
    if (unitId === 'unit3') return unitPassed('unit2');
    return false;
  }

  function projectsUnlocked() {
    return unitPassed('unit3');
  }

  function projectForm(projectId) {
    return state.projectForms?.[projectId] || {};
  }

  function hasProjectLink(projectId) {
    const value = projectForm(projectId).hasil || '';
    return isHttpUrl(value);
  }

  function isHttpUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' || url.protocol === 'http:';
    } catch {
      return false;
    }
  }

  function updateNavStatuses() {
    ['unit1', 'unit2', 'unit3'].forEach(unitId => {
      const status = $(`#status-${unitId}`);
      if (!status) return;
      if (unitPassed(unitId)) status.textContent = '✓';
      else if (!unitUnlocked(unitId)) status.textContent = '🔒';
      else status.textContent = '';
    });
  }

  function card(icon, title, description, route, meta = '') {
    return `<article class="card"><div class="icon">${icon}</div><h3>${esc(title)}</h3><p>${esc(description)}</p>${meta ? `<div class="card-meta">${esc(meta)}</div>` : ''}${route ? `<button class="btn btn-outline" data-route="${route}">Buka bagian →</button>` : ''}</article>`;
  }

  function numberedSteps(items) {
    return `<div class="steps-list">${items.map((item, index) => `
      <div class="step"><div class="num">${index + 1}</div><div><strong>${esc(item[0])}</strong><p>${esc(item[1])}</p></div></div>
    `).join('')}</div>`;
  }

  function bulletList(items) {
    return `<ul class="content-list">${items.map(item => {
      if (Array.isArray(item)) return `<li><strong>${esc(item[0])}</strong>${item[1] ? `: ${esc(item[1])}` : ''}</li>`;
      return `<li>${esc(item)}</li>`;
    }).join('')}</ul>`;
  }

  function numberedList(items) {
    return `<ol class="content-list">${items.map(item => `<li>${esc(item)}</li>`).join('')}</ol>`;
  }

  function dataTable(table) {
    if (!table) return '';
    return `<div class="table-wrap"><table><thead><tr>${table.headers.map(header => `<th>${esc(header)}</th>`).join('')}</tr></thead><tbody>
      ${table.rows.map(row => `<tr>${row.map(cell => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>`;
  }

  function topicBlock(topic) {
    return `<article class="panel topic-panel"><h2>${esc(topic.title)}</h2>
      ${(topic.paragraphs || []).map(paragraph => `<p>${esc(paragraph)}</p>`).join('')}
      ${topic.table ? dataTable(topic.table) : ''}
      ${topic.bullets ? bulletList(topic.bullets) : ''}
      ${topic.numbered ? numberedList(topic.numbered) : ''}
      ${(topic.paragraphsAfter || []).map(paragraph => `<p>${esc(paragraph)}</p>`).join('')}
    </article>`;
  }

  function reflectionForm(unitId, unit) {
    const saved = state.unitReflections?.[unitId] || {};
    if (unitId === 'unit3') {
      const choices = [
        ['🤩', 'Sangat bersemangat'], ['🙂', 'Senang'], ['😐', 'Biasa saja'], ['🤔', 'Masih perlu belajar'], ['😟', 'Mengalami kesulitan']
      ];
      return `<section class="panel reflection-panel pulse-panel">
        <div class="eyebrow">PULSE CHECK KB 3</div><h2>Bagaimana pengalaman Anda pada KB 3?</h2>
        <p>Pilih satu emoji yang paling menggambarkan pengalaman Anda. Alasan cukup satu kalimat dan bersifat opsional.</p>
        <div class="emoji-options">${choices.map(([emoji,label]) => `<label class="emoji-choice"><input type="radio" name="kb3-mood" value="${emoji}" data-kb3-mood ${saved.mood === emoji ? 'checked' : ''}><span class="emoji-face">${emoji}</span><span>${label}</span></label>`).join('')}</div>
        <label class="field-label" for="kb3-reason">Alasan (opsional)</label>
        <textarea id="kb3-reason" class="form-control" rows="2" maxlength="240" data-kb3-reason placeholder="Tuliskan satu kalimat alasan…">${esc(saved.reason || '')}</textarea>
        <button class="btn btn-primary" data-save-reflection="unit3">Simpan Pulse Check</button>
      </section>`;
    }
    return `<section class="panel reflection-panel">
      <div class="section-title-row"><div><div class="eyebrow">REFLEKSI PEMBELAJARAN</div><h2>Refleksi KB ${unitId.slice(-1)}</h2></div></div>
      <p>Jawab tiga pertanyaan berikut secara singkat.</p>
      ${unit.reflections.slice(0, 3).map((prompt, index) => `<label class="field-label" for="${unitId}-reflection-${index}">${index + 1}. ${esc(prompt)}</label>
        <textarea id="${unitId}-reflection-${index}" class="form-control" rows="3" data-unit-reflection="${unitId}" data-reflection-index="${index}" placeholder="Tuliskan refleksi Anda…">${esc(saved[`r${index}`] || '')}</textarea>`).join('')}
      <button class="btn btn-primary" data-save-reflection="${unitId}">Simpan Refleksi</button>
    </section>`;
  }

  function quizBlock(unitId, questions) {
    const score = state.scores?.[unitId];
    return `<section class="panel quiz-panel" id="kuis-${unitId}">
      <div class="section-title-row"><div><div class="eyebrow">KUIS KEGIATAN BELAJAR</div><h2>Kuis KB ${unitId.slice(-1)} – 10 Soal</h2></div><span class="score-pill">${score ? `Nilai terbaik: ${score.best}/100` : 'Belum dikerjakan'}</span></div>
      <p>Pilih satu jawaban yang paling tepat untuk setiap soal. Setiap jawaban benar bernilai 10.</p>
      <form data-quiz-form="${unitId}">
        ${questions.map((question, index) => `<fieldset class="question-card" data-question-index="${index}">
          <legend>${index + 1}. ${esc(question.q)}</legend>
          ${question.o.map((option, optionIndex) => `<label class="option"><input type="radio" name="${unitId}-q${index}" value="${optionIndex}"><span>${String.fromCharCode(65 + optionIndex)}. ${esc(option)}</span></label>`).join('')}
          <div class="question-result" aria-live="polite"></div>
        </fieldset>`).join('')}
        <div class="quiz-actions"><button class="btn btn-primary" type="submit">Periksa dan Hitung Nilai</button><button class="btn btn-outline" type="reset">Ulangi Pilihan</button></div>
        <div class="quiz-result" data-quiz-result="${unitId}" aria-live="polite"></div>
      </form>
    </section>`;
  }

  function lockedPanel(message, route) {
    return `<div class="panel locked-panel"><div class="locked-icon">🔒</div><h2>Bagian ini belum terbuka</h2><p>${esc(message)}</p><button class="btn btn-primary" data-route="${route}">Ke bagian sebelumnya</button></div>`;
  }

  function videoFrame(videoId, title, note = '') {
    return `<article class="video-card"><div class="video-frame"><iframe src="https://www.youtube-nocookie.com/embed/${videoId}" title="${esc(title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div><div class="video-caption"><strong>${esc(title)}</strong>${note ? `<p>${esc(note)}</p>` : ''}</div></article>`;
  }

  function tariContextBlock() {
    const imageUrl = 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/57/Tari_Piring_Bergelut_Kaca.jpg/960px-Tari_Piring_Bergelut_Kaca.jpg';
    return `<section class="panel culture-panel"><div class="section-head"><div><div class="eyebrow">KONTEKS SENI TARI</div><h2>Mengenal Tari Piring dari Sumatera Barat</h2><p>Gunakan contoh tari tradisional untuk menghubungkan literasi dan media digital dengan konteks pembelajaran Seni Tari.</p></div></div>
      <div class="culture-grid"><div class="culture-image"><img src="${imageUrl}" alt="Pertunjukan Tari Piring dari Sumatera Barat" loading="lazy"><small>Foto: Erisonjkambari / Wikimedia Commons. <a href="https://id.wikipedia.org/wiki/Berkas:Tari_Piring_Bergelut_Kaca.jpg" target="_blank" rel="noopener noreferrer">Lihat sumber dan lisensi gambar</a>.</small></div>
      <div class="culture-video">${videoFrame('kecXUYbAzWg','Tari Piring – Tari Kreasi Daerah Sumatera Barat','Video pertunjukan Tari Piring sebagai contoh media visual tari tradisional.')}</div></div>
      <div class="source-links"><a href="https://regional.kompas.com/read/2022/02/05/161733578/tari-piring-asal-sumatera-barat-sejarah-makna-dan-macam-gerakan" target="_blank" rel="noopener noreferrer">Baca sejarah, makna, dan macam gerakan Tari Piring di Kompas.com ↗</a><a href="https://id.wikipedia.org/wiki/Berkas:Tari_Piring_Bergelut_Kaca.jpg" target="_blank" rel="noopener noreferrer">Sumber foto Tari Piring di Wikimedia Commons ↗</a></div>
    </section>`;
  }

  function kbVideos(unitId) {
    if (unitId === 'unit1') return `<section class="panel videos-panel"><div class="eyebrow">VIDEO PEMBELAJARAN KB 1</div><h2>Literasi Digital dan DigCompEdu</h2><div class="video-grid">${videoFrame('lQI_eI0W4r8','Literasi Digital','Video pembelajaran Literasi Digital yang ditautkan dalam arahan revisi.')}${videoFrame('cIDOrZuJzVU','Digital Competence Framework for Educators (DigCompEdu)','Video pengenalan kerangka kompetensi digital pendidik dari Joint Research Centre (JRC), European Commission.')}</div></section>`;
    if (unitId === 'unit2') return `<section class="panel videos-panel"><div class="eyebrow">VIDEO PEMBELAJARAN KB 2</div><h2>Jenis Media dan Prosedur Pembuatan Media Digital</h2><div class="video-grid">${videoFrame('za-qCcUPy7k','Jenis Media','Video Jenis Media sesuai tautan pada arahan revisi.')}${videoFrame('SfQk6P9O21k','Tutorial Membuat Media Pembelajaran Interaktif di Canva','Video tambahan untuk memenuhi arahan PDF tentang prosedur pembuatan media digital berbahasa Indonesia yang relevan bagi guru.')}</div></section>`;
    return `<section class="panel videos-panel"><div class="eyebrow">PENGANTAR KB 3</div><h2>Perancangan dan Produksi Media Digital</h2><p>Pada KB 3, materi diterapkan melalui tiga proyek pembelajaran yang masing-masing dilengkapi video tutorial.</p></section>`;
  }

  function projectObjective(projectId) {
    return {
      proyek1: 'Guru mampu merancang dan menghasilkan materi ajar digital yang relevan dengan topik Seni Tari, memiliki informasi yang tepat, dan mencantumkan sumber.',
      proyek2: 'Guru mampu membuat PPT interaktif yang menyajikan materi Seni Tari secara runtut dengan navigasi atau unsur interaksi yang sesuai.',
      proyek3: 'Guru mampu menghasilkan media publikasi sekolah yang informatif, mudah dibaca, menarik, dan menggunakan informasi serta visual secara bertanggung jawab.'
    }[projectId];
  }

  function projectSection(projectId) {
    const project = DATA.projects[projectId];
    const videoIds = { proyek1: '9cqSLW3KxTQ', proyek2: '-g2iuIZjwZE', proyek3: 'zgG5IlbXMIU' };
    const objective = projectObjective(projectId);
    if (!unitPassed('unit3')) {
      return `<section class="panel project-locked" id="${projectId}"><div class="eyebrow">PROYEK ${projectId.slice(-1)}</div><h2>${esc(project.title)}</h2><h3>Tujuan Proyek</h3><p>${esc(objective)}</p><div class="locked-inline"><strong>🔒 Proyek belum terbuka</strong><p>Pelajari materi KB 3 dan capai nilai minimal 80 pada kuis KB 3 untuk membuka petunjuk lengkap, video tutorial, dan LK proyek ini.</p></div></section>`;
    }
    return `<section class="project-section" id="${projectId}"><div class="project-section-head"><div class="eyebrow">PROYEK ${projectId.slice(-1)} · KB 3</div><h2>${esc(project.title)}</h2><p>${esc(project.description)}</p></div>
      <div class="panel project-detail"><h3>Tujuan Proyek</h3><p>${esc(objective)}</p><h3>Produk yang Dihasilkan</h3><p>${esc(project.product)}</p><h3>Keterkaitan DigCompEdu</h3><p>${esc(project.digcompedu)}</p></div>
      <section class="panel"><div class="eyebrow">PETUNJUK PENGERJAAN</div><h3>Langkah Kerja</h3>${numberedSteps(project.steps)}</section>
      ${project.note ? `<div class="notice-box"><strong>Catatan:</strong> ${esc(project.note)}</div>` : ''}
      <section class="panel project-video-panel"><div class="eyebrow">VIDEO TUTORIAL PEMBUATAN</div><h3>Tutorial ${esc(project.shortTitle)}</h3>${videoFrame(videoIds[projectId],`Tutorial ${project.title}`,'Ikuti video tutorial sebagai panduan teknis, lalu sesuaikan isi produk dengan kebutuhan pembelajaran.')}</section>
      ${projectFormBlock(projectId, project)}
    </section>`;
  }

  function unitPage(unitId) {
    const unit = DATA.units[unitId];
    if (!unitUnlocked(unitId)) {
      const previous = unitId === 'unit2' ? 'unit1' : 'unit2';
      const previousName = previous === 'unit1' ? 'KB 1' : 'KB 2';
      return pageHeader(`KEGIATAN BELAJAR ${unitId.slice(-1)}`, unit.title, unit.description) + lockedPanel(`Selesaikan kuis ${previousName} dan capai nilai minimal 80 untuk membuka kegiatan belajar ini.`, previous);
    }

    const imageBlock = unitId === 'unit1'
      ? `<div class="unit-image"><img src="assets/literasi.png" alt="Ilustrasi literasi digital guru"></div>`
      : unitId === 'unit2'
        ? `<div class="unit-image"><img src="assets/jenismedia.png" alt="Ilustrasi jenis media digital"></div>`
        : `<div class="unit-image"><img src="assets/mediadigital.png" alt="Ilustrasi produksi media digital"></div>`;

    return pageHeader(`KEGIATAN BELAJAR ${unitId.slice(-1)}`, unit.title, unit.description) +
      `<div class="unit-intro-grid"><div class="panel"><h2>Tujuan Pembelajaran</h2>${bulletList(unit.objectives)}</div>${imageBlock}</div>` +
      `<div class="section-head"><h2>Materi Pembelajaran</h2><p>Pelajari materi berikut secara berurutan.</p></div>` +
      unit.topics.map(topicBlock).join('') +
      `<section class="panel summary-panel"><div class="eyebrow">RANGKUMAN MATERI</div><h2>Rangkuman KB ${unitId.slice(-1)}</h2><p>${esc(unit.summary)}</p></section>` +
      kbVideos(unitId) + tariContextBlock() +
      quizBlock(unitId, unit.quiz) +
      `<section class="panel activity-panel"><div class="eyebrow">AKTIVITAS PEMBELAJARAN</div><h2>${esc(unit.activity.title)}</h2><p>${esc(unit.activity.description)}</p>${unit.activity.bullets?.length ? bulletList(unit.activity.bullets) : ''}<label class="activity-check"><input type="checkbox" data-activity-complete="${unitId}" ${state.activities?.[unitId] ? 'checked' : ''}><span>Saya telah menyelesaikan aktivitas KB ${unitId.slice(-1)}.</span></label></section>` +
      reflectionForm(unitId, unit) +
      (unitId === 'unit3' ? `<div class="section-head project-index-head"><div><div class="eyebrow">PENERAPAN KOMPETENSI</div><h2>Proyek Pembelajaran pada KB 3</h2><p>Selesaikan kuis KB 3 dengan nilai minimal 80 untuk membuka tujuan, petunjuk pengerjaan, tutorial, dan LK masing-masing proyek.</p></div></div>${['proyek1','proyek2','proyek3'].map(projectSection).join('')}` : '');
  }

  function projectFormBlock(projectId, project) {
    const saved = projectForm(projectId);
    const fields = [
      ['nama', 'Nama guru', 'text', 'Masukkan nama guru'],
      ['judul', 'Judul proyek', 'text', 'Masukkan judul proyek'],
      ['tujuan', 'Tujuan', 'textarea', 'Tuliskan kompetensi atau tujuan yang ingin dicapai'],
      ['permasalahan', 'Permasalahan', 'textarea', 'Tuliskan kebutuhan atau masalah yang menjadi dasar proyek'],
      ['rancangan', 'Rancangan', 'textarea', 'Tuliskan ide, tema, sasaran, dan bentuk produk'],
      ['alat', 'Alat dan bahan', 'textarea', 'Tuliskan perangkat, aplikasi, dan sumber digital'],
      ['langkah', 'Langkah kerja', 'textarea', 'Tuliskan proses pengerjaan proyek'],
      ['evaluasi', 'Evaluasi', 'textarea', 'Tuliskan pemeriksaan dan perbaikan produk'],
      ['refleksi', 'Refleksi', 'textarea', 'Tuliskan pengalaman dan tindak lanjut']
    ];
    const fieldsHTML = fields.map(([name, label, type, placeholder]) => {
      const value = saved[name] || '';
      if (type === 'textarea') {
        return `<div class="form-field"><label class="field-label" for="${projectId}-${name}">${label}</label><textarea class="form-control" id="${projectId}-${name}" name="${name}" rows="3" placeholder="${esc(placeholder)}">${esc(value)}</textarea></div>`;
      }
      return `<div class="form-field"><label class="field-label" for="${projectId}-${name}">${label}</label><input class="form-control" id="${projectId}-${name}" name="${name}" type="text" value="${esc(value)}" placeholder="${esc(placeholder)}"></div>`;
    }).join('');

    const validLink = isHttpUrl(saved.hasil || '');
    return `<section class="panel worksheet-panel"><div class="section-title-row"><div><div class="eyebrow">LEMBAR KERJA</div><h2>LK ${projectId.slice(-1)} – Lembar Kerja ${esc(project.shortTitle)}</h2></div><span class="local-tag">${validLink ? 'Tautan tersimpan' : 'Belum ada tautan'}</span></div>
      <p>Isi lembar kerja berikut. Data tersimpan pada akun guru dan disinkronkan ke database setelah konfigurasi server berhasil.</p>
      <form data-project-form="${projectId}">
        ${fieldsHTML}
        <div class="form-field link-field"><label class="field-label" for="${projectId}-hasil">Hasil proyek (tautan)</label><input class="form-control" id="${projectId}-hasil" name="hasil" type="url" value="${esc(saved.hasil || '')}" placeholder="https://..." inputmode="url"><small>Masukkan tautan produk yang dapat dibuka, misalnya tautan berbagi Canva atau Google Drive. Pastikan izin akses tautan sudah sesuai.</small>
          <div class="saved-link" data-saved-link="${projectId}">${validLink ? `<a href="${esc(saved.hasil)}" target="_blank" rel="noopener noreferrer">Buka tautan hasil proyek ↗</a>` : '<span>Belum ada tautan hasil proyek yang disimpan.</span>'}</div>
        </div>
        <div class="form-actions"><button class="btn btn-primary" type="submit">Simpan Lembar Kerja</button><button class="btn btn-outline" type="button" data-print>Print / Simpan PDF</button></div>
      </form>
    </section>`;
  }


  const pages = {};

  
    pages.beranda = () => {
    const passCount = ['unit1', 'unit2', 'unit3'].filter(unitPassed).length;
    return `<div class="hero"><div class="hero-copy"><div class="kicker">E-MODUL BERBASIS PROYEK</div><h1>${esc(DATA.title)}</h1><p>${esc(DATA.subtitle)}</p><div class="hero-actions"><button class="btn btn-primary" data-route="petunjuk">Mulai dari Petunjuk →</button><button class="btn btn-secondary" data-route="kompetensi">Lihat Capaian</button></div></div><div class="hero-art"><img src="assets/logo.png" alt="Ilustrasi pembelajaran Seni Tari"><img class="hero-institution-logo" src="https://upgrisba.ac.id/assets/images/logo-upgrisba.png" alt="Logo Universitas PGRI Sumatera Barat" onerror="this.style.display='none'"></div></div>
      <div class="section-head"><h2>Rangkaian Kegiatan Belajar</h2><p>Tiga KB disusun berurutan. Ketiga proyek pembelajaran terintegrasi pada KB 3.</p></div>
      <div class="cards">${card('📘','KB 1 · Literasi Digital','Memahami konsep literasi digital, kompetensi digital guru, DigCompEdu, dan media digital dalam pembelajaran Seni Tari.','unit1',unitPassed('unit1') ? 'Nilai terbaik '+unitScore('unit1')+'/100' : '10 soal kuis · minimal 80')}${card('📗','KB 2 · Jenis Media','Mengenali jenis media digital, perangkat, sumber belajar, dan pemilihan media untuk pembelajaran Seni Tari.','unit2',unitPassed('unit2') ? 'Nilai terbaik '+unitScore('unit2')+'/100' : '10 soal kuis · minimal 80')}${card('📙','KB 3 · Produksi dan Proyek','Menerapkan pengetahuan melalui materi produksi media dan tiga proyek pembelajaran.','unit3',unitPassed('unit3') ? 'Kuis tuntas · proyek terbuka' : 'Proyek terbuka setelah kuis KB 3 tuntas')}</div>
      <div class="panel home-identity"><div><div class="eyebrow">IDENTITAS MODUL</div><h2>Literasi Digital Guru Seni Tari</h2><p><strong>Pengembang:</strong> ${esc(DATA.author)}<br><strong>Program Studi:</strong> Pendidikan Guru Vokasi, Fakultas Pascasarjana<br><strong>Institusi:</strong> Universitas PGRI Sumatera Barat<br><strong>Tahun:</strong> 2026</p></div><div class="home-counter"><strong>${passCount}/3</strong><span>KB tuntas</span><button class="btn btn-outline" data-route="evaluasi">Lihat Rekap</button></div></div>
      `;
  };
  pages.petunjuk = () => pageHeader('PANDUAN', 'Petunjuk Penggunaan', 'Panduan penggunaan, alur belajar, ketentuan kuis, dan penilaian proyek.') +
    `<section class="panel"><h2>Langkah Penggunaan E-Modul</h2>
<div class="arrow-flow">

  <div class="arrow-step">
    <strong>Masuk menggunakan kode guru</strong>
    <small>Masukkan kode pengguna yang telah diberikan pengelola untuk mengakses dan menyimpan progres pembelajaran.</small>
  </div>

  <div class="arrow-step">
    <strong>Pelajari kegiatan belajar</strong>
    <small>Ikuti KB 1, KB 2, dan KB 3 secara berurutan sesuai ketentuan penyelesaian pembelajaran.</small>
  </div>

  <div class="arrow-step">
    <strong>Pelajari materi</strong>
    <small>Baca materi pembelajaran serta amati gambar dan video yang tersedia pada setiap KB.</small>
  </div>

  <div class="arrow-step">
    <strong>Kerjakan kuis</strong>
    <small>Jawab soal kuis pada setiap KB. Nilai minimal 80 diperlukan untuk melanjutkan ke KB berikutnya.</small>
  </div>

  <div class="arrow-step">
    <strong>Lakukan aktivitas dan refleksi</strong>
    <small>Selesaikan aktivitas pembelajaran dan berikan refleksi sesuai kegiatan yang telah dilakukan.</small>
  </div>

  <div class="arrow-step">
    <strong>Kerjakan proyek pembelajaran</strong>
    <small>Pada KB 3, pilih proyek, pelajari tujuan, petunjuk pengerjaan, LK, dan video tutorial.</small>
  </div>

  <div class="arrow-step">
    <strong>Kumpulkan hasil karya</strong>
    <small>Masukkan tautan hasil proyek pada bagian pengumpulan dan simpan hasil pekerjaan Anda.</small>
  </div>

</div></section>


    <section class="panel"><h2>Alur Belajar</h2>
      <p>Setiap Kegiatan Belajar dilaksanakan dengan urutan kegiatan berikut.</p>
      
      <div class="flow-steps">
        <div><strong>Petunjuk dan Capaian Pembelajaran</strong><small>Pahami petunjuk penggunaan serta capaian pembelajaran yang akan dicapai.</small></div>
        <div><strong>KB 1 – Literasi Digital</strong><small>Materi Pembelajaran → Kuis → Aktivitas Pembelajaran → Refleksi.</small></div>
        <div><strong>KB 2 – Jenis Media</strong><small>Materi Pembelajaran → Kuis → Aktivitas Pembelajaran → Refleksi.</small></div>
        <div><strong>KB 3 – Produksi Media Digital</strong><small>Materi Pembelajaran → Kuis → Aktivitas Pembelajaran → Refleksi.</small></div>
        <div><strong>Proyek dan Pengumpulan Hasil</strong><small>Kerjakan Proyek 1, Proyek 2, dan Proyek 3 di KB 3. Lengkapi LK dan kumpulkan tautan hasil karya.</small></div>
        <div><strong>Evaluasi Akhir dan Pemeriksaan Rekap</strong><small>Periksa hasil kuis, status proyek, nilai proyek, dan lengkapi refleksi akhir pembelajaran.</small></div>
      </div>
      <p class="note">KB berikutnya terbuka setelah nilai kuis KB sebelumnya mencapai minimal 80. Ketiga proyek pada KB 3 terbuka setelah kuis KB 3 tuntas.</p>
    </section>

    
<section class="panel">
  <h2>Cara Mengisi dan Mengumpulkan Hasil Proyek</h2>

  <p>
    Ikuti tahapan berikut untuk menyelesaikan dan mengumpulkan
    hasil proyek pembelajaran.
  </p>

  <div class="project-collection-flow">

    <div class="project-collection-step">
      <strong>Buka proyek pada bagian KB 3</strong>
      <small>
        Pilih salah satu dari tiga proyek yang tersedia
        sesuai dengan kegiatan pembelajaran yang akan dikerjakan.
      </small>
    </div>

    <div class="project-collection-step">
      <strong>Pelajari tujuan, petunjuk, dan video tutorial</strong>
      <small>
        Pahami tujuan serta langkah pengerjaan proyek.
        Gunakan Lembar Kerja (LK) untuk mencatat rancangan
        dan proses pengerjaan.
      </small>
    </div>

    <div class="project-collection-step">
      <strong>Masukkan tautan hasil karya</strong>
      <small>
        Salin tautan hasil proyek dari Canva, Google Drive,
        atau layanan lainnya. Pastikan tautan dapat dibuka
        oleh pengelola.
      </small>
    </div>

    <div class="project-collection-step">
      <strong>Simpan dan periksa hasil pengumpulan</strong>
      <small>
        Simpan Lembar Kerja dan tautan hasil proyek.
        Pastikan penyimpanan berhasil pada akun guru
        sesuai kode login yang digunakan.
      </small>
    </div>

  </div>
</section>


    <section class="panel"><h2>Ketentuan Kuis dan Kelulusan</h2>
      <div class="table-wrap"><table><thead><tr><th>Ketentuan</th><th>Penjelasan</th></tr></thead><tbody>
        <tr><td>Kuis</td><td>10 soal pilihan ganda pada setiap KB.</td></tr>
        <tr><td>Skor</td><td>Setiap jawaban benar bernilai 10.</td></tr>
        <tr><td>Nilai maksimal</td><td>100 per KB.</td></tr>
        <tr><td>Batas kelulusan</td><td>Minimal 80.</td></tr>
        <tr><td>Pengulangan</td><td>Guru dapat mengulang kuis jika belum mencapai 80. Nilai terbaik disimpan.</td></tr>
        <tr><td>Pembukaan KB</td><td>KB berikutnya dipelajari setelah kuis KB sebelumnya mencapai nilai minimal 80.</td></tr>
      </tbody></table></div>
      <h3>Ketentuan Pembukaan KB dan Proyek</h3>
      <div class="unlock-list">
        <div><strong>KB 1</strong><span class="status-open">Terbuka sejak awal</span></div>
        <div><strong>KB 2</strong><span>${unitPassed('unit1') ? 'Terbuka' : 'Terbuka setelah nilai kuis KB 1 minimal 80'}</span></div>
        <div><strong>KB 3</strong><span>${unitPassed('unit2') ? 'Terbuka' : 'Terbuka setelah nilai kuis KB 2 minimal 80'}</span></div>
        <div><strong>Proyek 1–3 pada KB 3</strong><span>${projectsUnlocked() ? 'Terbuka' : 'Dibuka setelah kuis KB 3 mencapai minimal 80'}</span></div>
      </div>
    </section>

    <section class="panel"><h2>Rubrik Penilaian Proyek</h2>
      <p>Rubrik ini digunakan untuk menilai ketiga produk dengan penyesuaian indikator sesuai karakteristik proyek.</p>
      <div class="table-wrap"><table><thead><tr><th>Aspek penilaian</th><th>Bobot</th></tr></thead><tbody>
        ${DATA.rubric.map(row => `<tr><td>${esc(row[0])}</td><td>${row[1]}%</td></tr>`).join('')}
        <tr><th>Total</th><th>100%</th></tr>
      </tbody></table></div>
      </section>

`;


  pages.kompetensi = () => pageHeader('KOMPETENSI', 'Capaian Pembelajaran', 'Setelah menyelesaikan seluruh kegiatan belajar, guru diharapkan mampu mengembangkan kompetensi literasi digital untuk mendukung pembelajaran Seni Tari.') +
    `<section class="panel"><h2>Capaian Pembelajaran</h2>${numberedList(DATA.outcomes)}</section>
    <section class="panel"><h2>Acuan Kerangka DigCompEdu</h2><p>Capaian tersebut dikembangkan dengan mengacu pada DigCompEdu, terutama area Digital Resources, Teaching and Learning, serta Facilitating Learners’ Digital Competence.</p>${dataTable({headers:['Area DigCompEdu','Fokus kompetensi'],rows:DATA.digcompeduAreas})}<div class="notice-box"><strong>Catatan:</strong> Area Facilitating Learners’ Digital Competence berkaitan dengan kemampuan guru dalam memfasilitasi perkembangan kompetensi digital peserta didik. Area ini bukan berarti mengukur kompetensi digital peserta didik secara langsung.</div></section>`;

  pages.unit1 = () => unitPage('unit1');
  pages.unit2 = () => unitPage('unit2');
  pages.unit3 = () => unitPage('unit3');



  pages.evaluasi = () => {
    const rows = [
      ['Kuis KB 1', state.scores.unit1 ? `${state.scores.unit1.best}/100 ${unitPassed('unit1') ? '· Tuntas' : '· Belum tuntas'}` : 'Belum dikerjakan'],
      ['Kuis KB 2', state.scores.unit2 ? `${state.scores.unit2.best}/100 ${unitPassed('unit2') ? '· Tuntas' : '· Belum tuntas'}` : 'Belum dikerjakan'],
      ['Kuis KB 3', state.scores.unit3 ? `${state.scores.unit3.best}/100 ${unitPassed('unit3') ? '· Tuntas' : '· Belum tuntas'}` : 'Belum dikerjakan'],
      ['Produk Proyek 1', hasProjectLink('proyek1') ? 'Tautan tersimpan' : 'Belum ada tautan'],
      ['Produk Proyek 2', hasProjectLink('proyek2') ? 'Tautan tersimpan' : 'Belum ada tautan'],
      ['Produk Proyek 3', hasProjectLink('proyek3') ? 'Tautan tersimpan' : 'Belum ada tautan'],
    ];
    return pageHeader('PENILAIAN PEMBELAJARAN', 'Evaluasi Akhir', 'Evaluasi akhir digunakan untuk melihat pemahaman guru setelah mempelajari ketiga KB dan melaksanakan proyek.') +
      `<section class="panel"><h2>Komponen Evaluasi</h2>${numberedList(['Hasil kuis KB 1.','Hasil kuis KB 2.','Hasil kuis KB 3.','Hasil produk Proyek 1.','Hasil produk Proyek 2.','Hasil produk Proyek 3.','Refleksi akhir pembelajaran.'])}</section>
      <section class="panel"><h2>Rekap Hasil</h2><div class="table-wrap"><table><thead><tr><th>Komponen</th><th>Nilai / status</th><th>Aksi</th></tr></thead><tbody>${rows.map((row, index) => `<tr><td>${esc(row[0])}</td><td>${esc(row[1])}</td><td><button class="btn btn-small btn-outline" data-route="${index < 3 ? `unit${index + 1}` : 'unit3'}">Buka</button></td></tr>`).join('')}</tbody></table></div><h3>Nilai Proyek dan Catatan Pengelola</h3><div class="table-wrap"><table><thead><tr><th>Proyek</th><th>Nilai</th><th>Status</th><th>Catatan pengelola</th></tr></thead><tbody>${['proyek1','proyek2','proyek3'].map((id,i)=>{const item=state.projectScores?.[id];return `<tr><td>Proyek ${i+1}</td><td>${item && item.total != null ? esc(item.total)+'/100' : '—'}</td><td>${item && item.total != null ? 'Sudah dinilai' : 'Belum dinilai'}</td><td>${item?.note ? esc(item.note) : '—'}</td></tr>`}).join('')}</tbody></table></div></section>
      <section class="panel final-reflection"><div class="eyebrow">REFLEKSI AKHIR</div><h2>Refleksi Akhir Pembelajaran</h2>${DATA.finalReflections.map((prompt,index) => `<label class="field-label" for="final-reflection-${index}">${index + 1}. ${esc(prompt)}</label><textarea class="form-control" rows="3" id="final-reflection-${index}" data-final-reflection="${index}" placeholder="Tuliskan refleksi Anda...">${esc(state.finalReflections[`r${index}`] || '')}</textarea>`).join('')}<button class="btn btn-primary" data-save-final-reflection>Simpan Refleksi Akhir</button></section>`;
  };



  pages.referensi = () => pageHeader('INFORMASI', 'Referensi dan Profil Pengembang', 'Sumber rujukan dan identitas pengembang.') +
    `<section class="panel"><h2>Referensi</h2><ol class="reference-list">${DATA.references.map(ref => `<li>${esc(ref)}</li>`).join('')}</ol></section>
    <section class="panel developer-card"><div class="developer-logo developer-photo-placeholder"><img src="assets/foto.png" alt="Placeholder foto profil pengembang"></div><div><div class="eyebrow">PROFIL PENGEMBANG</div><h2>${esc(DATA.author)}</h2><p>Mahasiswa Program Studi Pendidikan Guru Vokasi, Fakultas Pascasarjana, Universitas PGRI Sumatera Barat.</p><p>E-modul ini dikembangkan sebagai bagian dari penelitian tentang peningkatan literasi digital guru Seni Tari SMP di Kabupaten Padang Pariaman.</p></div></section>`;

  pages.glosarium = () => pageHeader('ISTILAH', 'Glosarium', 'Istilah yang digunakan dalam materi literasi digital dan pembelajaran Seni Tari.') +
    `<div class="glossary">${DATA.glossary.map(([term, meaning]) => `<article class="term"><strong>${esc(term)}</strong><p>${esc(meaning)}</p></article>`).join('')}</div>`;

  async function render(route, pushHistory = true) {
    const nextRoute = ROUTES.includes(route) ? route : 'beranda';
    currentRoute = nextRoute;
    $('#content').innerHTML = pages[nextRoute]();
    $$('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.page === nextRoute));
    closeSidebar();
    updateNavStatuses();
    bindPageEvents();
    window.scrollTo(0, 0);
    if (pushHistory && location.hash !== `#${nextRoute}`) {
      try {
        history.pushState({ page: nextRoute }, '', `#${nextRoute}`);
      } catch (error) {
        // Sebagian browser membatasi History API pada file://; navigasi tetap bekerja.
        try { location.hash = nextRoute; } catch (_) {}
      }
    }
    try { localStorage.setItem(`${STORAGE_KEY}-lastPage`, nextRoute); } catch (_) {}
  }

  function bindPageEvents() {
    $$('[data-route]').forEach(button => {
      button.addEventListener('click', () => render(button.dataset.route));
    });

    $$('[data-quiz-form]').forEach(form => {
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const unitId = form.dataset.quizForm;
        const questions = DATA.units[unitId].quiz;
        let correct = 0;
        let unanswered = 0;
        questions.forEach((question, index) => {
          const selected = $(`input[name="${unitId}-q${index}"]:checked`, form);
          const result = $$('.question-result', form)[index];
          result.textContent = '';
          result.className = 'question-result';
          if (!selected) {
            unanswered++;
            result.textContent = 'Belum dijawab.';
            result.classList.add('question-pending');
          } else if (Number(selected.value) === question.a) {
            correct++;
            result.textContent = 'Jawaban benar.';
            result.classList.add('question-correct');
          } else {
            result.textContent = 'Jawaban belum tepat.';
            result.classList.add('question-wrong');
          }
        });
        const resultBox = $(`[data-quiz-result="${unitId}"]`, form);
        if (unanswered) {
          resultBox.className = 'quiz-result warning-result';
          resultBox.textContent = `Masih ada ${unanswered} soal yang belum dijawab. Lengkapi seluruh soal sebelum menghitung nilai.`;
          return;
        }
        const score = correct * 10;
        const previousBest = unitScore(unitId);
        state.scores[unitId] = { latest: score, best: Math.max(previousBest, score), passed: Math.max(previousBest, score) >= 80 };
        saveState(false);
        await saveToServerNow(false);
        const scorePill = $(`#kuis-${unitId} .score-pill`);
        if (scorePill) {
        scorePill.textContent =
        `Nilai terbaik: ${state.scores[unitId].best}/100`;
        }
        const passed = score >= 80;
        resultBox.className = `quiz-result ${passed ? 'success-result' : 'warning-result'}`;
        resultBox.innerHTML = `<strong>Nilai percobaan ini: ${score}/100.</strong> ${passed ? 'Anda mencapai batas kelulusan minimal 80. KB berikutnya telah dibuka.' : 'Nilai belum mencapai batas kelulusan 80. Silakan pelajari kembali materi dan ulangi kuis.'}<br><span>Jumlah jawaban benar: ${correct} dari 10. Nilai terbaik yang tersimpan: ${unitScore(unitId)}/100.</span>`;
        updateNavStatuses();
        if (unitId === 'unit3' && state.scores.unit3.best >= 80) {
          toast('Kuis KB 3 tuntas. Tiga proyek pada KB 3 telah dibuka.');
          setTimeout(() => render('unit3', false), 1100);
        }
      });
      form.addEventListener('reset', () => {
        setTimeout(() => {
          $$('.question-result', form).forEach(result => { result.textContent = ''; result.className = 'question-result'; });
          const resultBox = $(`[data-quiz-result="${form.dataset.quizForm}"]`, form);
          if (resultBox) { resultBox.textContent = ''; resultBox.className = 'quiz-result'; }
        }, 0);
      });
    });

    $$('[data-unit-reflection]').forEach(field => {
      field.addEventListener('input', () => {
        const unitId = field.dataset.unitReflection;
        const index = field.dataset.reflectionIndex;
        state.unitReflections[unitId] ||= {};
        state.unitReflections[unitId][`r${index}`] = field.value;
        saveState(false);
      });
    });
    $$('[data-kb3-mood]').forEach(field => {
      field.addEventListener('change', () => {
        state.unitReflections.unit3 ||= {};
        state.unitReflections.unit3.mood = field.value;
        saveState(false);
      });
    });
    $$('[data-activity-complete]').forEach(field => {
      field.addEventListener('change', () => {
        state.activities ||= {};
        state.activities[field.dataset.activityComplete] = field.checked;
        saveState(false);
      });
    });
    $$('[data-kb3-reason]').forEach(field => {
      field.addEventListener('input', () => {
        state.unitReflections.unit3 ||= {};
        state.unitReflections.unit3.reason = field.value;
        saveState(false);
      });
    });
    $$('[data-save-reflection]').forEach(button => button.addEventListener('click', async () => {
      saveState(false);
      await saveToServerNow(true);
    }));

    $$('[data-project-form]').forEach(form => {
      form.addEventListener('input', () => {
        const projectId = form.dataset.projectForm;
        const values = Object.fromEntries(new FormData(form).entries());
        state.projectForms[projectId] = { ...projectForm(projectId), ...values };
        saveState(false);
        refreshSavedLink(projectId, values.hasil || '');
      });
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const projectId = form.dataset.projectForm;
        const values = Object.fromEntries(new FormData(form).entries());
        const link = (values.hasil || '').trim();
        if (link && !isHttpUrl(link)) {
          toast('Tautan harus menggunakan alamat yang diawali http:// atau https://.');
          return;
        }
        state.projectForms[projectId] = values;
        saveState(false);
        await saveToServerNow(true);
        const status = $('.local-tag', form.parentElement);
        if (status) status.textContent = isHttpUrl(link) ? 'Tautan tersimpan' : 'LK tersimpan';
        refreshSavedLink(projectId, link);
      });
    });

    $$('[data-print]').forEach(button => button.addEventListener('click', () => window.print()));

    $$('[data-final-reflection]').forEach(field => {
      field.addEventListener('input', () => {
        state.finalReflections[`r${field.dataset.finalReflection}`] = field.value;
        saveState(false);
      });
    });
    const saveFinalButton = $('[data-save-final-reflection]');
    if (saveFinalButton) saveFinalButton.addEventListener('click', async () => {
      saveState(false);
      await saveToServerNow(true);
    });
  }

  function refreshSavedLink(projectId, value) {
    const container = $(`[data-saved-link="${projectId}"]`);
    if (!container) return;
    container.innerHTML = isHttpUrl(value)
      ? `<a href="${esc(value)}" target="_blank" rel="noopener noreferrer">Buka tautan hasil proyek ↗</a>`
      : '<span>Belum ada tautan hasil proyek yang disimpan.</span>';
  }

  $('#menuBtn').addEventListener('click', openSidebar);
  $('#sidebarOverlay').addEventListener('click', closeSidebar);
  $('#sidebarNav').addEventListener('click', event => {
    const button = event.target.closest('[data-page]');
    if (!button) return;
    event.preventDefault();
    render(button.dataset.page);
  });
  window.addEventListener('keydown', event => { if (event.key === 'Escape') closeSidebar(); });
  window.addEventListener('popstate', () => render(location.hash.slice(1) || 'beranda', false));

  let rememberedRoute = '';
  try { rememberedRoute = localStorage.getItem(`${STORAGE_KEY}-lastPage`) || ''; } catch (_) {}
  const initialRoute = rememberedRoute || location.hash.slice(1);
  render(ROUTES.includes(initialRoute) ? initialRoute : 'beranda', false);
  serverSyncPromise = syncFromServer();
})();
