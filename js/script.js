(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const BUILD_ID = '20261228-r6';
  const DATA = window.EMODUL;
  console.info(`[E-Modul] JavaScript ${BUILD_ID} aktif`);
  const ROUTES = [
    'beranda', 'petunjuk', 'kompetensi', 'unit1', 'unit2', 'unit3',
    'evaluasi', 'referensi', 'glosarium'
  ];
  const TEACHER_CODE = document.body.dataset.teacherCode || 'guest';
  const STORAGE_KEY = `emodul-literasi-digital-seni-tari-${TEACHER_CODE}`;
  let hasUnsavedServerChanges = false;
  let lastSyncedPayload = null;
  let serverHasTeacherData = false;
  let serverSyncFailed = false;
  let progressRevision = 0;
  let serverSaveQueue = Promise.resolve();
  let serverDatabaseInfo = null;
  let serverSyncComplete = document.body.dataset.authenticated !== '1';
  let stateChangedDuringSync = false;
  let serverSyncPromise = Promise.resolve();
  let state = loadState();
  let currentRoute = 'beranda';
  let toastTimer = null;

  function emptyState() {
    return { scores: {}, activities: {}, activityResponses: {}, projectForms: {}, unitReflections: {}, finalReflections: {}, projectScores: {} };
  }


  function normalizeStateBucket(value) {
    if (Array.isArray(value)) return Object.assign({}, value);
    if (value && typeof value === 'object') return { ...value };
    return {};
  }

  function normalizeProgressShape(value) {
    const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    const normalized = { ...emptyState(), ...source };
    ['scores', 'activities', 'activityResponses', 'projectForms', 'unitReflections', 'finalReflections', 'projectScores']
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
    
    state = normalizeProgressShape(state);
    
    serverSaveQueue = serverSaveQueue.catch(() => false).then(async () => {
      if (!hasUnsavedServerChanges) return true;
      try {
        state = normalizeProgressShape(state);
        const revisionAtSend = progressRevision;
        const progressSnapshot = JSON.parse(JSON.stringify(state));
        const payloadSignature = JSON.stringify(teacherPayload(progressSnapshot));
        const payload = JSON.stringify({ action: 'save', progress: progressSnapshot });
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
        const localHasTeacherData = hasTeacherInput(progressSnapshot);
        if (localHasTeacherData && summary.has_teacher_data !== true) {
          throw new Error('Server mengonfirmasi baris tersimpan, tetapi tidak menemukan isian guru di data yang dibaca ulang. Data belum dianggap tersinkron.');
        }
        document.documentElement.dataset.serverStatus = 'saved';
        lastSyncedPayload = payloadSignature;
        serverHasTeacherData = localHasTeacherData;
        serverSyncFailed = false;
        hasUnsavedServerChanges = JSON.stringify(teacherPayload(state)) !== lastSyncedPayload || progressRevision !== revisionAtSend;
        return true;
      } catch (error) {
        document.documentElement.dataset.serverStatus = 'error';
        hasUnsavedServerChanges = lastSyncedPayload === null || JSON.stringify(teacherPayload(state)) !== lastSyncedPayload;
        console.warn('Penyimpanan server belum berhasil:', error.message);
        return false;
      }
    });
    return serverSaveQueue;
  }

  async function saveToServerNow(showMessage = false) {
    // GitHub Pages is a static host. Progress is saved by saveState() to this browser's localStorage.
    if (document.body.dataset.githubDemo === '1') {
      if (showMessage) toast('Berhasil disimpan di browser ini.');
      return true;
    }
    if (document.body.dataset.authenticated !== '1') {
      if (showMessage) toast('Gagal menyimpan.');
      return false;
    }
    if (!serverSyncComplete) {
      stateChangedDuringSync = true;
      try { await serverSyncPromise; } catch (_) {}
    }
    if (!serverSyncComplete) {
      hasUnsavedServerChanges = true;
      if (showMessage) toast('Gagal menyimpan.');
      return false;
    }
    if (!hasUnsavedServerChanges) {
      if (showMessage) toast('Berhasil disimpan.');
      return true;
    }
    document.documentElement.dataset.serverStatus = 'pending';
    const saved = await sendServerProgress();
    if (showMessage) toast(saved ? 'Berhasil disimpan.' : 'Gagal menyimpan.');
    return saved;
  }

  async function commitFromButton(button) {
    if (button && button.disabled) return false;
    if (button) button.disabled = true;
    try {
      return await saveToServerNow(true);
    } finally {
      if (button) button.disabled = false;
    }
  }

  function saveState() {
    try {
      state = normalizeProgressShape(state);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      progressRevision += 1;
      if (document.body.dataset.authenticated === '1') {
        if (!serverSyncComplete) {
          stateChangedDuringSync = true;
          hasUnsavedServerChanges = true;
        } else {
          const currentSignature = JSON.stringify(teacherPayload(state));
          hasUnsavedServerChanges = lastSyncedPayload === null || currentSignature !== lastSyncedPayload;
        }
      }
      updateNavStatuses();
      return true;
    } catch (error) {
      console.error(error);
      console.error('Penyimpanan lokal gagal.');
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

  function hasTeacherInput(progress) {
    if (!progress || typeof progress !== 'object') return false;
    return ['scores', 'activities', 'activityResponses', 'projectForms', 'unitReflections', 'finalReflections']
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
    ['scores', 'activities', 'activityResponses', 'projectForms', 'unitReflections', 'finalReflections'].forEach(key => {
      merged[key] = mergeTeacherValue(server[key] || {}, local[key] || {});
    });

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
      activityResponses: value.activityResponses || {},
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

      const localSnapshot = normalizeProgressShape(JSON.parse(JSON.stringify(state)));

      const serverProgress = normalizeProgressShape(result.progress);
      serverHasTeacherData = hasTeacherInput(serverProgress);
      const serverResetToken = String(serverProgress._resetToken || '');
      const localResetToken = String(localSnapshot._resetToken || '');
      const resetWasApplied = serverResetToken !== localResetToken && (serverResetToken !== '' || localResetToken !== '');


      if (resetWasApplied) {
        state = serverProgress;
        stateChangedDuringSync = false;
      } else {
        state = mergeTeacherProgress(serverProgress, localSnapshot);
      }
      lastSyncedPayload = JSON.stringify(teacherPayload(serverProgress));
      serverSyncFailed = false;
      const mergedDiffersFromServer = JSON.stringify(teacherPayload(state)) !== lastSyncedPayload;
      hasUnsavedServerChanges = !resetWasApplied && mergedDiffersFromServer;

      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      serverSyncComplete = true;
      stateChangedDuringSync = false;

      if (hasUnsavedServerChanges) {
        document.documentElement.dataset.serverStatus = 'pending';
      } else {
        document.documentElement.dataset.serverStatus = serverHasTeacherData ? 'saved' : 'empty';
      }
      render(currentRoute, false);
    } catch (error) {
      serverSyncComplete = true;
      hasUnsavedServerChanges = hasTeacherInput(state) || stateChangedDuringSync;
      serverSyncFailed = true;
      serverHasTeacherData = false;
      lastSyncedPayload = null;
      console.warn('Pemeriksaan database:', error.message);
      document.documentElement.dataset.serverStatus = 'error';
    }
  }

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }

  function toast(message) {
    const element = $('#toast');
    element.textContent = message;
    element.dataset.status = /^Berhasil/i.test(message) ? 'success' : 'error';
    element.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove('show'), 1800);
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


  function unitProgressSteps(unitId) {
    const unit = DATA.units[unitId];
    const activity = state.activityResponses?.[unitId] || {};
    const activityDone = Array.isArray(unit?.activity?.bullets) && unit.activity.bullets.length > 0 &&
      unit.activity.bullets.every((_, index) => String(activity[`a${index + 1}`] || '').trim() !== '');
    const reflection = state.unitReflections?.[unitId] || {};
    const reflectionDone = unitId === 'unit3'
      ? Boolean(String(reflection.mood || '').trim())
      : (unit?.reflections || []).slice(0, 3).every((_, index) => String(reflection[`r${index}`] || '').trim() !== '');

    const steps = [
      { label: 'Kuis', done: Boolean(state.scores?.[unitId]) },
      { label: 'Aktivitas', done: activityDone }
    ];
    if (unitId === 'unit3') {
      ['proyek1', 'proyek2', 'proyek3'].forEach((projectId, index) => {
        steps.push({ label: `Proyek ${index + 1}`, done: hasProjectLink(projectId) });
      });
    }
    steps.push({ label: 'Refleksi', done: reflectionDone });
    return steps;
  }

  function unitProgress(unitId) {
    const steps = unitProgressSteps(unitId);
    const completed = steps.filter(step => step.done).length;
    return {
      steps,
      completed,
      total: steps.length,
      percent: steps.length ? Math.round((completed / steps.length) * 100) : 0
    };
  }

  function progressMarkup(unitId, compact = false) {
    const progress = unitProgress(unitId);
    const number = unitId.slice(-1);
    return `<section class="${compact ? 'mini-progress' : 'unit-progress-panel'}" data-unit-progress="${unitId}">
      <div class="progress-heading">
        <div><strong>Progres KB ${number}</strong><small class="progress-caption">${progress.completed} dari ${progress.total} tahap selesai</small></div>
        <strong class="progress-value">${progress.percent}%</strong>
      </div>
      <div class="progress-track" role="progressbar" aria-label="Progres belajar KB ${number}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress.percent}"><span class="progress-fill" style="width:${progress.percent}%"></span></div>
      ${compact ? '' : `<div class="progress-steps">${progress.steps.map((step, index) => `<span class="progress-step ${step.done ? 'is-complete' : ''}" data-progress-step="${index}"><i>${step.done ? '✓' : '○'}</i>${step.label}</span>`).join('')}</div>`}
    </section>`;
  }

  function updateProgressIndicators() {
    $$('[data-unit-progress]').forEach(element => {
      const progress = unitProgress(element.dataset.unitProgress);
      const value = $('.progress-value', element);
      const caption = $('.progress-caption', element);
      const fill = $('.progress-fill', element);
      const track = $('.progress-track', element);
      if (value) value.textContent = `${progress.percent}%`;
      if (caption) caption.textContent = `${progress.completed} dari ${progress.total} tahap selesai`;
      if (fill) fill.style.width = `${progress.percent}%`;
      if (track) track.setAttribute('aria-valuenow', String(progress.percent));
      $$('[data-progress-step]', element).forEach(stepElement => {
        const step = progress.steps[Number(stepElement.dataset.progressStep)];
        const completed = Boolean(step && step.done);
        stepElement.classList.toggle('is-complete', completed);
        const icon = $('i', stepElement);
        if (icon) icon.textContent = completed ? '✓' : '○';
      });
    });
  }

  function updateNavStatuses() {
    ['unit1', 'unit2', 'unit3'].forEach(unitId => {
      const indicator = $(`#progress-${unitId}`);
      if (!indicator) return;


      if (!unitUnlocked(unitId)) {
        indicator.textContent = '🔒';
        indicator.classList.add('is-locked');
        indicator.setAttribute('aria-label', `KB ${unitId.slice(-1)} terkunci`);
        const previousUnit = unitId === 'unit2' ? 'KB 1' : 'KB 2';
        indicator.title = `Selesaikan kuis ${previousUnit} dengan nilai minimal 80 untuk membuka bagian ini.`;
      } else {
        indicator.textContent = `${unitProgress(unitId).percent}%`;
        indicator.classList.remove('is-locked');
        indicator.setAttribute('aria-label', `Persentase progres KB ${unitId.slice(-1)}`);
        indicator.title = `Progres belajar KB ${unitId.slice(-1)}`;
      }
    });
  }

  function unitVisualBlock(unitId) {

    const photos = {
      unit1: {
        title: 'Dokumentasi Tari Piring – Sumatera Barat',
        image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/30/Tari_Piring_Padang.jpg/1280px-Tari_Piring_Padang.jpg',
        alt: 'Penari Tari Piring dalam pertunjukan di Padang, Sumatera Barat.',
        credit: 'Foto: algenta101, melalui Wikimedia Commons. CC BY 2.0.',
        source: 'https://commons.wikimedia.org/wiki/File:Tari_Piring_Padang.jpg',
        license: 'https://creativecommons.org/licenses/by/2.0/'
      },
      unit2: {
        title: 'Dokumentasi Tari Saman – Aceh',
        image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/73/Penari_Saman_Aceh.jpg/960px-Penari_Saman_Aceh.jpg',
        alt: 'Sejumlah penari menampilkan Tari Saman khas Gayo, Aceh.',
        credit: 'Foto: Muhammad Iqbal, melalui Wikimedia Commons. CC BY-SA 4.0.',
        source: 'https://commons.wikimedia.org/wiki/File:Penari_Saman_Aceh.jpg',
        license: 'https://creativecommons.org/licenses/by-sa/4.0/'
      },
      unit3: {
        title: 'Dokumentasi Tari Indang – Minangkabau',
        image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/97/Tarian_Indang_Badinding.jpg/960px-Tarian_Indang_Badinding.jpg',
        alt: 'Kelompok penari menampilkan Tari Indang Badinding.',
        credit: 'Sumber: Kementerian Luar Negeri Republik Indonesia, melalui Wikimedia Commons. Domain publik Indonesia.',
        source: 'https://commons.wikimedia.org/wiki/File:Tarian_Indang_Badinding.jpg',
        license: ''
      }
    };
    const photo = photos[unitId];
    if (!photo) return '';
    return `<figure class="unit-photo-panel">
      <img src="${esc(photo.image)}" alt="${esc(photo.alt)}" loading="lazy" onerror="this.style.display='none';this.parentElement.classList.add('photo-load-failed')">
      <figcaption>
        <strong>${esc(photo.title)}</strong>
        <small>${esc(photo.credit)}</small>
        <a href="${esc(photo.source)}" target="_blank" rel="noopener noreferrer">Lihat sumber foto ↗</a>
        ${photo.license ? `<a href="${esc(photo.license)}" target="_blank" rel="noopener noreferrer">Lihat lisensi ↗</a>` : ''}
      </figcaption>
      <div class="unit-photo-fallback" aria-live="polite">Foto tidak dapat dimuat. Silakan buka tautan sumber foto.</div>
    </figure>`;
  }

  function card(icon, title, description, route, meta = '', extra = '') {
    return `<article class="card"><div class="icon">${icon}</div><h3>${esc(title)}</h3><p>${esc(description)}</p>${meta ? `<div class="card-meta">${esc(meta)}</div>` : ''}${extra}${route ? `<button class="btn btn-outline" data-route="${route}">Buka bagian →</button>` : ''}</article>`;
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
        <div class="eyebrow">REFLEKSI SETELAH PROYEK KB 3</div><h2>${esc(unit.reflections?.[0] || 'Bagaimana pengalaman Anda setelah menyelesaikan proyek KB 3?')}</h2>
        <p>Lengkapi refleksi ini setelah seluruh kegiatan Proyek 1, Proyek 2, dan Proyek 3 selesai. Pilih satu emoji yang paling menggambarkan pengalaman Anda. Alasan cukup satu kalimat dan bersifat opsional.</p>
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
        <div class="quiz-result" data-quiz-result="${unitId}" aria-live="polite"></div><button class="btn btn-outline btn-small" type="button" data-retry-quiz-save="${unitId}" hidden>Coba simpan lagi</button>
      </form>
    </section>`;
  }

  function lockedPanel(message, route) {
    return `<div class="panel locked-panel"><div class="locked-icon">🔒</div><h2>Bagian ini belum terbuka</h2><p>${esc(message)}</p><button class="btn btn-primary" data-route="${route}">Ke bagian sebelumnya</button></div>`;
  }

  function videoFrame(videoId, title, note = '') {
    return `<article class="video-card"><div class="video-frame"><iframe src="https://www.youtube-nocookie.com/embed/${videoId}" title="${esc(title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div><div class="video-caption"><strong>${esc(title)}</strong>${note ? `<p>${esc(note)}</p>` : ''}</div></article>`;
  }

  
function tariContextBlock(unitId) {

  const contexts = {

    // ==========================================
    // KB 1 — TARI PIRING
    // Konteks: Literasi Digital
    // ==========================================
    unit1: {
      kicker: 'KONTEKS SENI TARI · KB 1',
      title: 'Mengenal Tari Piring dari Sumatera Barat',

      description:
        'Tari Piring merupakan salah satu kesenian tradisional Minangkabau yang dikenal melalui penggunaan piring sebagai properti utama dalam pertunjukan. Gunakan contoh ini untuk memahami bagaimana informasi budaya ditemukan, diperiksa, dan dimanfaatkan melalui sumber digital.',

      image:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/5/57/Tari_Piring_Bergelut_Kaca.jpg/960px-Tari_Piring_Bergelut_Kaca.jpg',

      imageAlt: 'Pertunjukan Tari Piring dari Sumatera Barat',

      imageCredit:
        'Foto: Erisonjkambari / Wikimedia Commons.',

      imageSource:
        'https://id.wikipedia.org/wiki/Berkas:Tari_Piring_Bergelut_Kaca.jpg',

      videoId: 'kecXUYbAzWg',

      videoTitle: 'Tari Piring – Tari Kreasi Daerah Sumatera Barat',

      videoNote:
        'Amati karakteristik gerak, penggunaan properti piring, busana, dan musik pengiring.',

      referenceUrl:
        'https://budaya.data.kemdikbud.go.id/wbtb/objek/AA000329',

      referenceLabel:
        'Warisan Budaya Takbenda Indonesia – Tari Piriang (Tari Piring)',

      additionalReferences: [
        {
          label: 'Indonesia.travel – Tari Piring: Sejarah, Gerakan, Makna, dan Perkembangannya',
          url: 'https://www.indonesia.travel/id/id/travel-ideas/culture/tari-piring'
        },
        {
          label: 'Jurnal Seni Makalangan (ISBI Bandung) – Tari Piring dalam Kesenian Randai di Sanggar Palito Nyalo',
          url: 'https://jurnal.isbi.ac.id/index.php/makalangan/article/view/2702'
        },
        {
          label: 'Modul Pembelajaran SMP Terbuka – Seni Budaya Kelas VIII, Modul 5: Keunikan Gerak Tari Tradisional (Kemdikbud, 2021)',
          url: 'https://repositori.kemendikdasmen.go.id/35719/1/Seni%20Budaya%20VIII%20Modul%205.pdf#page=16'
        }
      ]
    },


    unit2: {
      kicker: 'KONTEKS SENI TARI · KB 2',
      title: 'Mengamati Tari Saman dari Aceh',

      description:
        'Tari Saman merupakan kesenian tradisional masyarakat Gayo di Aceh yang dikenal melalui gerakan berkelompok, tepukan tangan, dan kekompakan penari. Pertunjukan ini dapat diamati melalui berbagai bentuk media digital untuk memahami karakteristik visual dan audio dalam pembelajaran Seni Tari.',

      image:
        'https://commons.wikimedia.org/wiki/Special:FilePath/Tari_Saman_Aceh.jpg?width=960',

      imageAlt: 'Pertunjukan Tari Saman dari Aceh',

      imageCredit:
        'Foto: Adearmanda / Wikimedia Commons, CC BY-SA 4.0.',

      imageSource:
        'https://commons.wikimedia.org/wiki/File:Tari_Saman_Aceh.jpg',

      videoId: 'E2RZaxW_-A0',

      videoTitle: 'UNESCO – Saman Dance',

      videoNote:
        'Dokumentasi UNESCO untuk mengamati gerakan serempak, pola kelompok, irama, dan ekspresi penari.',

      referenceUrl:
        'https://ich.unesco.org/en/RL/saman-dance-00509',

      referenceLabel:
        'UNESCO – Saman Dance (Warisan Budaya Takbenda)',

      additionalReferences: [
        {
          label: 'Indonesia.travel – Tari Saman',
          url: 'https://www.indonesia.travel/id/id/travel-ideas/culture/saman-dance'
        },
        {
          label: 'Imam Juaini – Saman di Aceh (Balai Pelestarian Nilai Budaya Banda Aceh, 2014)',
          url: 'https://repositori.kemendikdasmen.go.id/21311/1/2014-Buku-Saman%20di%20Aceh.pdf'
        },
        {
          label: 'UNESCO Archives – Saman Dance (dokumentasi audiovisual)',
          url: 'https://www.unesco.org/archives/multimedia/document-2219'
        }
      ]
    },


    unit3: {
      kicker: 'KONTEKS SENI TARI · KB 3',
      title: 'Mengenal Tari Indang (Dindin Badindin) dari Pariaman',

      description:
        'Tari Indang atau Dindin Badindin merupakan salah satu kesenian tradisional Minangkabau yang berkembang di wilayah Pariaman. Kesenian ini dapat dijadikan sumber inspirasi untuk mengembangkan materi ajar digital, media presentasi interaktif, dan konten media sosial edukatif bertema budaya lokal.',

      image:
        'https://commons.wikimedia.org/wiki/Special:FilePath/IMG-20181017-WA0011.jpg?width=960',

      imageAlt: 'Pertunjukan Tari Indang di Nagari Kapalo Hilalang, Pariaman',

      imageCredit:
        'Foto: Wulan dari Sagita / Wikimedia Commons, CC BY-SA 4.0.',

      imageSource:
        'https://commons.wikimedia.org/wiki/File:Penampilan_Tari_Indang_Di_Nagari_Kapalo_Hilalang.jpg',

      videoId: 'nhPXX6Tg7wQ',

      videoTitle: 'Tari Indang (Dindin Badindin) – Dokumentasi Pertunjukan',

      videoNote:
        'Amati gerakan kelompok, tepukan, penggunaan rebana, syair, dan karakter pertunjukan Tari Indang.',

      referenceUrl:
        'https://ojs.unud.ac.id/index.php/pustaka/article/view/86812',

      referenceLabel:
        'Jurnal PUSTAKA – Pemberdayaan Masyarakat Melalui Tari Indang di Nagari Paritmalintang',

      additionalReferences: [
        {
          label: 'Pemerintah Kabupaten Padang Pariaman – Indang Tigo Sandiang ditetapkan sebagai WBTbI 2025',
          url: 'https://padangpariamankab.go.id/blog/berita_tampil/tari-indang-tigo-sandiang-tampil-memukau-di-ajang-apresiasi-warisan-budaya-tak-benda-indonesia-2025'
        },
        {
          label: 'Gelar: Jurnal Seni Budaya (ISI Surakarta) – Olah Vokal dalam Tari Indang Pariaman Sumatra Barat',
          url: 'https://jurnal.isi-ska.ac.id/index.php/gelar/article/view/1415'
        },
        {
          label: 'Jurnal Sendratasik (Universitas Negeri Padang) – Analisis Koreografi Tari Indang Tapuak Situjuah di Kota Pariaman',
          url: 'https://ejournal.unp.ac.id/index.php/sendratasik/article/view/100226'
        }
      ]
    }

  };

  const context = contexts[unitId];

  if (!context) return '';


  const referenceDetails = {
    unit1: [
      {
        type: 'DATA WBTbI',
        publisher: 'Warisan Budaya Takbenda Indonesia',
        summary: 'Catatan resmi mengenai Tari Piriang sebagai warisan budaya dari Sumatera Barat beserta konteks seni pertunjukannya.',
        image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/af/Tari_Piring_dan_Pecahan_Kaca.jpg/500px-Tari_Piring_dan_Pecahan_Kaca.jpg',
        imageAlt: 'Penampilan Tari Piring dengan atraksi piring',
        imageCredit: 'Syofiardi Bachyul Jb',
        imageSource: 'https://commons.wikimedia.org/wiki/File:Tari_Piring_dan_Pecahan_Kaca.jpg',
        imageLicense: 'CC BY-SA 4.0'
      },
      {
        type: 'ARTIKEL BUDAYA',
        publisher: 'Indonesia.travel',
        summary: 'Ulasan sejarah, gerak, makna, dan perkembangan Tari Piring dalam kebudayaan Minangkabau.',
        image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/55/Tari_Piriang_-_Sumatra_Barat.jpg/500px-Tari_Piriang_-_Sumatra_Barat.jpg',
        imageAlt: 'Penari membawakan Tari Piriang dari Sumatera Barat',
        imageCredit: 'Wilma prima',
        imageSource: 'https://commons.wikimedia.org/wiki/File:Tari_Piriang_-_Sumatra_Barat.jpg',
        imageLicense: 'CC BY-SA 4.0'
      },
      {
        type: 'ARTIKEL JURNAL',
        publisher: 'Jurnal Seni Makalangan · ISBI Bandung',
        summary: 'Kajian Tari Piring dalam kesenian Randai di Sanggar Palito Nyalo, termasuk struktur gerak dan unsur penyajiannya.',
        image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3a/DSC_1537_wikimedia2020_deni_dahniel_tradisi_tari_piriang_kaco.jpg/500px-DSC_1537_wikimedia2020_deni_dahniel_tradisi_tari_piriang_kaco.jpg',
        imageAlt: 'Dokumentasi pertunjukan Tari Piriang Kaco',
        imageCredit: 'Deni Dahniel',
        imageSource: 'https://commons.wikimedia.org/wiki/File:DSC_1537_wikimedia2020_deni_dahniel_tradisi_tari_piriang_kaco.jpg',
        imageLicense: 'CC BY-SA 4.0'
      },
      {
        type: 'MODUL PDF',
        publisher: 'Modul Pembelajaran SMP Terbuka · Kelas VIII',
        summary: 'Modul Seni Budaya tentang keunikan gerak tari tradisional serta kegiatan apresiasi dan ekspresi untuk peserta didik SMP.',
        image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7c/DSC_1563_wikimedia2020_deni_dahniel_tari_piriang_kaco_mingkabau.jpg/500px-DSC_1563_wikimedia2020_deni_dahniel_tari_piriang_kaco_mingkabau.jpg',
        imageAlt: 'Dokumentasi lain pertunjukan Tari Piriang Kaco Minangkabau',
        imageCredit: 'Deni Dahniel',
        imageSource: 'https://commons.wikimedia.org/wiki/File:DSC_1563_wikimedia2020_deni_dahniel_tari_piriang_kaco_mingkabau.jpg',
        imageLicense: 'CC BY-SA 4.0'
      }
    ],
    unit2: [
      {
        type: 'UNESCO ICH',
        publisher: 'UNESCO · Intangible Cultural Heritage',
        summary: 'Dokumentasi tentang Tari Saman, masyarakat Gayo, gerak berkelompok, irama, dan upaya pelestarian warisan budaya.',
        image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/73/Penari_Saman_Aceh.jpg/500px-Penari_Saman_Aceh.jpg',
        imageAlt: 'Kelompok penari Saman dari Aceh',
        imageCredit: 'Muhammad Iqbal',
        imageSource: 'https://commons.wikimedia.org/wiki/File:Penari_Saman_Aceh.jpg',
        imageLicense: 'CC BY-SA 4.0'
      },
      {
        type: 'ARTIKEL BUDAYA',
        publisher: 'Indonesia.travel',
        summary: 'Pengenalan asal-usul Tari Saman, ciri gerak, busana, iringan, dan maknanya dalam masyarakat Gayo.',
        image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/00/Saman_Dance.jpg/500px-Saman_Dance.jpg',
        imageAlt: 'Penampilan kelompok Tari Saman',
        imageCredit: 'Rdtm photo',
        imageSource: 'https://commons.wikimedia.org/wiki/File:Saman_Dance.jpg',
        imageLicense: 'CC BY-SA 4.0'
      },
      {
        type: 'BUKU PDF',
        publisher: 'Balai Pelestarian Nilai Budaya Banda Aceh',
        summary: 'Buku Imam Juaini terbitan 2014 yang membahas latar budaya dan pengetahuan tentang Saman di Aceh.',
        image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7a/Tari_Saman_di_TMII.jpg/500px-Tari_Saman_di_TMII.jpg',
        imageAlt: 'Pertunjukan Tari Saman di Taman Mini Indonesia Indah',
        imageCredit: 'Herusutimbul',
        imageSource: 'https://commons.wikimedia.org/wiki/File:Tari_Saman_di_TMII.jpg',
        imageLicense: 'CC BY-SA 4.0'
      },
      {
        type: 'ARSIP AUDIOVISUAL',
        publisher: 'UNESCO Multimedia Archives',
        summary: 'Arsip dokumenter audiovisual tentang Tari Saman dan tradisi masyarakat Gayo di Aceh.',
        image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/bc/Tari_Saman_The_Dance_of_Thousand_Hand.jpg/500px-Tari_Saman_The_Dance_of_Thousand_Hand.jpg',
        imageAlt: 'Kelompok penari dalam formasi Tari Saman',
        imageCredit: 'M1qbalimages',
        imageSource: 'https://commons.wikimedia.org/wiki/File:Tari_Saman_The_Dance_of_Thousand_Hand.jpg',
        imageLicense: 'CC BY-SA 4.0'
      }
    ],
    unit3: [
      {
        type: 'ARTIKEL JURNAL',
        publisher: 'PUSTAKA · Jurnal Ilmu-Ilmu Budaya',
        summary: 'Kajian tentang pelestarian Tari Indang di Nagari Paritmalintang, Kabupaten Padang Pariaman.',
        image: 'https://upload.wikimedia.org/wikipedia/commons/9/97/Tarian_Indang_Badinding.jpg',
        imageAlt: 'Pertunjukan Tari Indang Badinding',
        imageCredit: 'Kedutaan Besar Republik Indonesia di Praha / Pemerintah Republik Indonesia',
        imageSource: 'https://commons.wikimedia.org/wiki/File:Tarian_Indang_Badinding.jpg',
        imageLicense: ''
      },
      {
        type: 'BERITA RESMI',
        publisher: 'Pemerintah Kabupaten Padang Pariaman',
        summary: 'Informasi penampilan Tari Indang Tigo Sandiang dan penetapannya sebagai Warisan Budaya Takbenda Indonesia pada 2025.',
        image: 'https://padangpariamankab.go.id/frontend/assets/foto_artikel/889a115cd65d947069212063d01412ee.jpg',
        imageAlt: 'Dokumentasi penampilan Tari Indang Tigo Sandiang di Padang Pariaman',
        imageCredit: 'Pemerintah Kabupaten Padang Pariaman',
        imageSource: 'https://padangpariamankab.go.id/blog/berita_tampil/tari-indang-tigo-sandiang-tampil-memukau-di-ajang-apresiasi-warisan-budaya-tak-benda-indonesia-2025',
        imageLicense: ''
      },
      {
        type: 'ARTIKEL JURNAL',
        publisher: 'Gelar · Jurnal Seni Budaya · ISI Surakarta',
        summary: 'Penelitian mengenai olah vokal, syair, perubahan, dan fungsi Tari Indang Pariaman.',
        image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/79/Pertunjukkan_indang_di_Pariaman.png/500px-Pertunjukkan_indang_di_Pariaman.png',
        imageAlt: 'Dokumentasi pertunjukan Indang di Pariaman',
        imageCredit: 'Puji wulandari21',
        imageSource: 'https://commons.wikimedia.org/wiki/File:Pertunjukkan_indang_di_Pariaman.png',
        imageLicense: 'CC BY-SA 4.0'
      },
      {
        type: 'ARTIKEL JURNAL',
        publisher: 'Jurnal Sendratasik · Universitas Negeri Padang',
        summary: 'Analisis koreografi Tari Indang Tapuak Situjuah pada Sanggar Sentak Sairiang di Kota Pariaman.',
        image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/bf/Penampilan_Tari_Indang_Di_Nagari_Kapalo_Hilalang.jpg/500px-Penampilan_Tari_Indang_Di_Nagari_Kapalo_Hilalang.jpg',
        imageAlt: 'Penampilan Tari Indang di Nagari Kapalo Hilalang',
        imageCredit: 'Wulan dari Sagita',
        imageSource: 'https://commons.wikimedia.org/wiki/File:Penampilan_Tari_Indang_Di_Nagari_Kapalo_Hilalang.jpg',
        imageLicense: 'CC BY-SA 4.0'
      }
    ]
  };

  const details = referenceDetails[unitId] || [];
  const references = [
    { label: context.referenceLabel, url: context.referenceUrl },
    ...(context.additionalReferences || [])
  ].map((reference, index) => ({
    ...reference,
    ...(details[index] || { type: 'REFERENSI', publisher: 'Sumber terkait Seni Tari', summary: 'Buka sumber untuk membaca informasi lengkap.' })
  }));

  return `
    <section class="panel culture-panel">

      <div class="section-head">
        <div>
          <div class="eyebrow">${context.kicker}</div>
          <h2>${esc(context.title)}</h2>
          <p>${esc(context.description)}</p>
        </div>
      </div>

      <div class="culture-grid">

        <div class="culture-image">
          <img
            src="${esc(context.image)}"
            alt="${esc(context.imageAlt)}"
            loading="lazy"
          >

          <small>
            ${esc(context.imageCredit)}
            <a
              href="${esc(context.imageSource)}"
              target="_blank"
              rel="noopener noreferrer"
            >
              Lihat sumber dan lisensi gambar
            </a>.
          </small>
        </div>

        <div class="culture-video">
          ${videoFrame(
            context.videoId,
            context.videoTitle,
            context.videoNote
          )}
        </div>

      </div>

      

      <div class="source-preview-section" aria-label="Referensi Konteks Seni Tari">
        <div class="source-preview-heading">
          <strong>Referensi Konteks Seni Tari</strong>
          <span>${references.length} sumber pembelajaran</span>
        </div>
        <div class="source-preview-grid">
          ${references.map(reference => `
            <article class="source-preview-card">
              <a class="source-preview-main" href="${esc(reference.url)}" target="_blank" rel="noopener noreferrer">
                <div class="source-preview-thumb">
                  <img src="${esc(reference.image)}" alt="${esc(reference.imageAlt || '')}" loading="lazy" decoding="async">
                  <span class="source-preview-type">${esc(reference.type)}</span>
                </div>
                <div class="source-preview-content">
                  <span class="source-preview-publisher">${esc(reference.publisher)}</span>
                  <h3>${esc(reference.label)}</h3>
                  <p>${esc(reference.summary)}</p>
                  <span class="source-preview-action">Buka referensi <span aria-hidden="true">↗</span></span>
                </div>
              </a>
              <div class="source-preview-photo-credit">
                <span>Foto: ${esc(reference.imageCredit || 'Sumber tertera pada laman foto')}</span>
                <span class="source-preview-photo-links">
                  <a href="${esc(reference.imageSource)}" target="_blank" rel="noopener noreferrer">Sumber foto</a>
                  ${reference.imageLicense ? `<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">${esc(reference.imageLicense)}</a>` : `<span>Ketentuan penggunaan: lihat sumber</span>`}
                </span>
              </div>
            </article>
          `).join('')}
        </div>
      </div>

    </section>
  `;
}


  function kbVideos(unitId) {
    if (unitId === 'unit1') return `<section class="panel videos-panel"><div class="eyebrow">VIDEO PEMBELAJARAN KB 1</div><h2>Literasi Digital dan DigCompEdu</h2><div class="video-grid">${videoFrame('lQI_eI0W4r8','Literasi Digital','Video pembelajaran Literasi Digital.')}${videoFrame('cIDOrZuJzVU','Digital Competence Framework for Educators (DigCompEdu)','Video pengenalan kerangka kompetensi digital pendidik dari Joint Research Centre (JRC), European Commission.')}</div></section>`;
    if (unitId === 'unit2') return `<section class="panel videos-panel"><div class="eyebrow">VIDEO PEMBELAJARAN KB 2</div><h2>Jenis Media dan Prosedur Pembuatan Media Digital</h2><div class="video-grid">${videoFrame('za-qCcUPy7k','Jenis Media','Video Jenis Media.')}${videoFrame('SfQk6P9O21k','Tutorial Membuat Media Pembelajaran Interaktif di Canva','prosedur pembuatan media digital.')}</div></section>`;
    return `<section class="panel videos-panel"><div class="eyebrow">PENGANTAR KB 3</div><h2>Perancangan dan Produksi Media Digital</h2><p>Pada KB 3, materi diterapkan melalui tiga proyek pembelajaran yang masing-masing dilengkapi video tutorial.</p></section>`;
  }

  function projectObjective(projectId) {
    return {
      proyek1: 'Guru mampu merancang dan menghasilkan materi ajar digital yang relevan dengan topik Seni Tari, memiliki informasi yang tepat, dan mencantumkan sumber.',
      proyek2: 'Guru mampu merancang media presentasi interaktif yang menyajikan materi Seni Tari secara runtut dengan navigasi atau unsur interaksi yang sesuai.',
      proyek3: 'Guru mampu menghasilkan konten media sosial edukatif bertema budaya dan tari yang informatif, menarik, akurat, dan menggunakan sumber visual atau audio secara bertanggung jawab.'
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

  function activityFormBlock(unitId, activity) {
    const prompts = Array.isArray(activity.bullets) ? activity.bullets : [];
    const saved = state.activityResponses?.[unitId] || {};
    const hasAnswers = prompts.some((_, index) => String(saved[`a${index + 1}`] || '').trim() !== '');
    const fieldsHTML = prompts.map((prompt, index) => {
      const key = `a${index + 1}`;
      const fieldId = `activity-${unitId}-${key}`;
      return `<div class="activity-response-field">
        <label class="field-label" for="${fieldId}">${index + 1}. ${esc(prompt)}</label>
        <textarea class="form-control" id="${fieldId}" name="${key}" rows="3" data-activity-response="${unitId}" data-activity-key="${key}" placeholder="Tuliskan jawaban Anda sesuai instruksi aktivitas...">${esc(saved[key] || '')}</textarea>
      </div>`;
    }).join('');
    return `<section class="panel activity-panel">
      <div class="eyebrow">AKTIVITAS PEMBELAJARAN</div>
      <h2>${esc(activity.title)}</h2>
      <p>${esc(activity.description)}</p><p class="note">Lengkapi seluruh isian, lalu tekan <strong>Simpan Aktivitas</strong>.</p>
      <form class="activity-response-form" data-activity-form="${unitId}">
        <div class="activity-response-list">${fieldsHTML}</div>
        <div class="form-actions activity-form-actions">
          <button class="btn btn-primary" type="submit">Simpan Aktivitas</button>
        </div>
      </form>
    </section>`;
  }

  function unitPage(unitId) {
    const unit = DATA.units[unitId];
    const progressBlock = progressMarkup(unitId, false);
    const visualBlock = unitVisualBlock(unitId);
    const introBlock = `<div class="unit-intro-grid"><div class="panel"><h2>Tujuan Pembelajaran</h2>${bulletList(unit.objectives)}</div>${visualBlock}</div>`;
    const materialBlock = `<div class="section-head"><h2>Materi Pembelajaran</h2><p>Pelajari materi berikut secara berurutan.</p></div>` +
      unit.topics.map(topicBlock).join('') +
      `<section class="panel summary-panel"><div class="eyebrow">RANGKUMAN MATERI</div><h2>Rangkuman KB ${unitId.slice(-1)}</h2><p>${esc(unit.summary)}</p></section>` +
      kbVideos(unitId) + tariContextBlock(unitId);

    if (!unitUnlocked(unitId)) {
      const previous = unitId === 'unit2' ? 'unit1' : 'unit2';
      const previousName = previous === 'unit1' ? 'KB 1' : 'KB 2';
      return pageHeader(`KEGIATAN BELAJAR ${unitId.slice(-1)}`, unit.title, unit.description) +
        progressBlock + lockedPanel(`Selesaikan kuis ${previousName} dan capai nilai minimal 80 untuk membuka kegiatan belajar ini.`, previous);
    }

    const quiz = quizBlock(unitId, unit.quiz);
    const activity = activityFormBlock(unitId, unit.activity);
    if (unitId === 'unit3') {
      const projects = `<div class="section-head project-index-head"><div><div class="eyebrow">PENERAPAN KOMPETENSI</div><h2>Proyek Pembelajaran pada KB 3</h2><p>Selesaikan kuis KB 3 dengan nilai minimal 80 untuk membuka tujuan, petunjuk pengerjaan, tutorial, dan LK masing-masing proyek.</p></div></div>${['proyek1','proyek2','proyek3'].map(projectSection).join('')}`;
      return pageHeader(`KEGIATAN BELAJAR ${unitId.slice(-1)}`, unit.title, unit.description) +
        progressBlock + introBlock + materialBlock + quiz + activity + projects + reflectionForm(unitId, unit);
    }

    return pageHeader(`KEGIATAN BELAJAR ${unitId.slice(-1)}`, unit.title, unit.description) +
      progressBlock + introBlock + materialBlock + quiz + activity + reflectionForm(unitId, unit);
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
    return `<section class="panel worksheet-panel"><div class="section-title-row"><div><div class="eyebrow">LEMBAR KERJA</div><h2>LK ${projectId.slice(-1)} – Lembar Kerja ${esc(project.shortTitle)}</h2></div></div>
      <p>Lengkapi lembar kerja dan tautan hasil, lalu tekan <strong>Simpan Lembar Kerja</strong>.</p>
      <form data-project-form="${projectId}">
        ${fieldsHTML}
        <div class="form-field link-field"><label class="field-label" for="${projectId}-hasil">Hasil proyek (tautan)</label><input class="form-control" id="${projectId}-hasil" name="hasil" type="url" value="${esc(saved.hasil || '')}" placeholder="https://..." inputmode="url"><small>Masukkan tautan produk yang dapat dibuka, misalnya tautan berbagi Canva atau Google Drive. Pastikan izin akses tautan sudah sesuai.</small>
          <div class="saved-link" data-saved-link="${projectId}">${validLink ? `<a href="${esc(saved.hasil)}" target="_blank" rel="noopener noreferrer">Buka tautan hasil proyek ↗</a>` : '<span>Belum ada tautan hasil proyek yang disimpan.</span>'}</div>
        </div>
        <div class="form-actions"><button class="btn btn-primary" type="submit">Simpan Lembar Kerja</button></div>
      </form>
    </section>`;
  }


  const pages = {};

  
    pages.beranda = () => {
    const passCount = ['unit1', 'unit2', 'unit3'].filter(unitPassed).length;
    return `<div class="hero"><div class="hero-copy"><div class="kicker">E-MODUL BERBASIS PROYEK</div><h1>${esc(DATA.title)}</h1><p>${esc(DATA.subtitle)}</p><div class="hero-actions"><button class="btn btn-primary" data-route="petunjuk">Mulai dari Petunjuk →</button><button class="btn btn-secondary" data-route="kompetensi">Lihat Capaian</button></div></div><div class="hero-art"><img class="hero-home-logo" src="assets/logo.png" alt="Logo E-Modul Literasi Digital Guru Seni Tari"><div class="hero-partner-logos" aria-label="Logo institusi dan MGMP"><img src="https://upgrisba.ac.id/assets/images/logo-upgrisba.png" alt="Logo Universitas PGRI Sumatera Barat" loading="lazy" onerror="this.style.display='none'"><img src="assets/logo1.png" alt="Logo MGMP Seni Budaya Kabupaten Padang Pariaman" loading="lazy"></div></div></div>
      <div class="section-head"><h2>Rangkaian Kegiatan Belajar</h2><p>Tiga KB disusun berurutan. Ketiga proyek pembelajaran terintegrasi pada KB 3.</p></div>
      <div class="cards">${card('📘','KB 1 · Literasi Digital','Memahami konsep literasi digital, kompetensi digital guru, DigCompEdu, dan media digital dalam pembelajaran Seni Tari.','unit1',unitPassed('unit1') ? 'Nilai terbaik '+unitScore('unit1')+'/100' : '10 soal kuis · minimal 80',progressMarkup('unit1',true))}${card('📗','KB 2 · Jenis Media','Mengenali jenis media digital, perangkat, sumber belajar, dan pemilihan media untuk pembelajaran Seni Tari.','unit2',unitPassed('unit2') ? 'Nilai terbaik '+unitScore('unit2')+'/100' : '10 soal kuis · minimal 80',progressMarkup('unit2',true))}${card('📙','KB 3 · Produksi dan Proyek','Menerapkan pengetahuan melalui materi produksi media dan tiga proyek pembelajaran.','unit3',unitPassed('unit3') ? 'Kuis tuntas · proyek terbuka' : 'Proyek terbuka setelah kuis KB 3 tuntas',progressMarkup('unit3',true))}</div>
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
    <small>Selesaikan aktivitas pembelajaran pada setiap KB. Khusus KB 3, tuliskan refleksi setelah Proyek 1, Proyek 2, dan Proyek 3 selesai.</small>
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
        <div><strong>KB 3 – Produksi Media Digital</strong><small>Materi Pembelajaran → Kuis → Aktivitas dan Proyek 1–3 → Refleksi KB 3.</small></div>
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

    <section class="panel save-policy-panel">
      <h2>Cara Penyimpanan Jawaban</h2>
      <ol>
        <li>Saat Anda mengetik, jawaban disimpan sementara pada browser/perangkat yang sedang digunakan.</li>
        <li>Perubahan tersebut belum dapat dilihat pengelola dan belum tersedia di perangkat lain.</li>
        <li>Tekan tombol <strong>Simpan Aktivitas</strong>, <strong>Simpan Refleksi</strong>, <strong>Simpan Lembar Kerja</strong>, atau <strong>Simpan Refleksi Akhir</strong> sesuai bagian yang diisi.</li>
        <li>Website mengirim data ke database dan menampilkan konfirmasi berhasil atau gagal.</li>
        <li>Jika gagal, jawaban tetap tersimpan sementara pada perangkat dan dapat dikirim kembali.</li>
      </ol>
      <p class="note">Tombol Simpan pada formulir guru mengirim seluruh perubahan yang belum tersimpan pada akun guru tersebut ke database. Nilai kuis disimpan ketika Anda menekan tombol <strong>Periksa dan Hitung Nilai</strong>.</p>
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
    `<section class="panel"><h2>Referensi</h2><ol class="reference-list">${DATA.references.map(ref => `<li>${esc(ref)}</li>`).join('')}</ol>${DATA.referenceNote ? `<p class="note">${esc(DATA.referenceNote)}</p>` : ''}</section>
    <section class="panel developer-card"><div class="developer-logo developer-photo-placeholder"><img src="assets/foto.jpg" alt="Foto pengembang e-modul"></div><div><div class="eyebrow">PROFIL PENGEMBANG</div><h2>${esc(DATA.author)}</h2><p>Mahasiswa Program Studi Pendidikan Guru Vokasi, Fakultas Pascasarjana, Universitas PGRI Sumatera Barat.</p><p>E-modul ini dikembangkan sebagai bagian dari penelitian tentang peningkatan literasi digital guru Seni Tari SMP di Kabupaten Padang Pariaman.</p></div></section>`;

  pages.glosarium = () => pageHeader('ISTILAH', 'Glosarium', 'Istilah yang digunakan dalam materi literasi digital dan pembelajaran Seni Tari.') +
    `<div class="glossary">${DATA.glossary.map(([term, meaning]) => `<article class="term"><strong>${esc(term)}</strong><p>${esc(meaning)}</p></article>`).join('')}</div>`;

  async function render(route, pushHistory = true) {
    const nextRoute = ROUTES.includes(route) ? route : 'beranda';
    currentRoute = nextRoute;
    $('#content').innerHTML = pages[nextRoute]();
    $$('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.page === nextRoute));
    closeSidebar();
    updateNavStatuses();
    updateProgressIndicators();
    bindPageEvents();
    window.scrollTo(0, 0);
    if (pushHistory && location.hash !== `#${nextRoute}`) {
      try {
        history.pushState({ page: nextRoute }, '', `#${nextRoute}`);
      } catch (error) {
  
        try { location.hash = nextRoute; } catch (_) {}
      }
    }
    try { localStorage.setItem(`${STORAGE_KEY}-lastPage`, nextRoute); } catch (_) {}
  }

  function bindPageEvents() {
    $$('[data-route]').forEach(button => {
      button.addEventListener('click', () => render(button.dataset.route));
    });

    $$('[data-retry-quiz-save]').forEach(button => button.addEventListener('click', async () => {
      const saved = await commitFromButton(button);
      if (saved) {
        button.hidden = true;
        const unitId = button.dataset.retryQuizSave;
        if (unitId === 'unit3' && unitPassed('unit3') && currentRoute === 'unit3') {
          render('unit3', false);
        }
      }
    }));

    $$('[data-quiz-form]').forEach(form => {
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const unitId = form.dataset.quizForm;
        const questions = DATA.units[unitId].quiz;
        let correct = 0;
        let unanswered = 0;
        const latestAnswers = [];
        questions.forEach((question, index) => {
          const selected = $(`input[name="${unitId}-q${index}"]:checked`, form);
          const result = $$('.question-result', form)[index];
          result.textContent = '';
          result.className = 'question-result';
          if (!selected) {
            latestAnswers[index] = null;
            unanswered++;
            result.textContent = 'Belum dijawab.';
            result.classList.add('question-pending');
          } else if (Number(selected.value) === question.a) {
            latestAnswers[index] = Number(selected.value);
            correct++;
            result.textContent = 'Jawaban benar.';
            result.classList.add('question-correct');
          } else {
            latestAnswers[index] = Number(selected.value);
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
        state.scores[unitId] = {
          latest: score,
          best: Math.max(previousBest, score),
          passed: Math.max(previousBest, score) >= 80,
          latestAnswers
        };
        saveState();
        const quizSaved = await saveToServerNow(false);
        const retrySaveButton = $(`[data-retry-quiz-save="${unitId}"]`, form);
        if (retrySaveButton) retrySaveButton.hidden = quizSaved;
        updateProgressIndicators();
        updateNavStatuses();
        const scorePill = $(`#kuis-${unitId} .score-pill`);
        if (scorePill) {
        scorePill.textContent =
        `Nilai terbaik: ${state.scores[unitId].best}/100`;
        }
        const passed = score >= 80;
        resultBox.className = `quiz-result ${passed ? 'success-result' : 'warning-result'}`;
        resultBox.innerHTML = `<strong>Nilai percobaan ini: ${score}/100.</strong> ${passed ? 'Anda mencapai batas kelulusan minimal 80. KB berikutnya telah dibuka.' : 'Nilai belum mencapai batas kelulusan 80. Silakan pelajari kembali materi dan ulangi kuis.'}<br><span>Jumlah jawaban benar: ${correct} dari 10. Nilai terbaik: ${unitScore(unitId)}/100.</span>`;
        toast(quizSaved ? 'Berhasil disimpan.' : 'Gagal menyimpan.');
        updateNavStatuses();
        if (unitId === 'unit3' && state.scores.unit3.best >= 80 && quizSaved) {
          setTimeout(() => render('unit3', false), 1100);
        }
      });
      form.addEventListener('reset', () => {
        setTimeout(() => {
          $$('.question-result', form).forEach(result => { result.textContent = ''; result.className = 'question-result'; });
          const resultBox = $(`[data-quiz-result="${form.dataset.quizForm}"]`, form);
          if (resultBox) { resultBox.textContent = ''; resultBox.className = 'quiz-result'; }
          updateProgressIndicators();
        }, 0);
      });
    });

    $$('[data-unit-reflection]').forEach(field => {
      field.addEventListener('input', () => {
        const unitId = field.dataset.unitReflection;
        const index = field.dataset.reflectionIndex;
        state.unitReflections[unitId] ||= {};
        state.unitReflections[unitId][`r${index}`] = field.value;
        saveState();
        updateProgressIndicators();
      });
    });
    $$('[data-kb3-mood]').forEach(field => {
      field.addEventListener('change', () => {
        state.unitReflections.unit3 ||= {};
        state.unitReflections.unit3.mood = field.value;
        saveState();
        updateProgressIndicators();
      });
    });
    $$('[data-activity-form]').forEach(form => {
      const unitId = form.dataset.activityForm;
      const collectAnswers = () => Object.fromEntries(
        $$('[data-activity-key]', form).map(field => [field.dataset.activityKey, field.value])
      );
      form.addEventListener('input', () => {
        state.activityResponses ||= {};
        state.activityResponses[unitId] = collectAnswers();
        saveState();

      });
      form.addEventListener('submit', async event => {
        event.preventDefault();
        state.activityResponses ||= {};
        state.activityResponses[unitId] = collectAnswers();
        saveState();
        await commitFromButton(form.querySelector('button[type="submit"]'));
        updateProgressIndicators();
      });
    });

    $$('[data-kb3-reason]').forEach(field => {
      field.addEventListener('input', () => {
        state.unitReflections.unit3 ||= {};
        state.unitReflections.unit3.reason = field.value;
        saveState();
        updateProgressIndicators();
      });
    });
    $$('[data-save-reflection]').forEach(button => button.addEventListener('click', async () => {
      saveState();
      await commitFromButton(button);
      updateProgressIndicators();
    }));

    $$('[data-project-form]').forEach(form => {
      form.addEventListener('input', () => {
        const projectId = form.dataset.projectForm;
        const values = Object.fromEntries(new FormData(form).entries());
        state.projectForms[projectId] = { ...projectForm(projectId), ...values };
        saveState();
        refreshSavedLink(projectId, values.hasil || '');
        updateProgressIndicators();
      });
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const projectId = form.dataset.projectForm;
        const values = Object.fromEntries(new FormData(form).entries());
        const link = (values.hasil || '').trim();
        if (link && !isHttpUrl(link)) {
          toast('Gagal menyimpan.');
          return;
        }
        state.projectForms[projectId] = values;
        saveState();
        await commitFromButton(form.querySelector('button[type="submit"]'));
        refreshSavedLink(projectId, link);
        updateProgressIndicators();
      });
    });


    $$('[data-final-reflection]').forEach(field => {
      field.addEventListener('input', () => {
        state.finalReflections[`r${field.dataset.finalReflection}`] = field.value;
        saveState();
      });
    });
    const saveFinalButton = $('[data-save-final-reflection]');
    if (saveFinalButton) saveFinalButton.addEventListener('click', async () => {
      saveState();
      await commitFromButton(saveFinalButton);
    });
  }

  function refreshSavedLink(projectId, value) {
    const container = $(`[data-saved-link="${projectId}"]`);
    if (!container) return;
    container.innerHTML = isHttpUrl(value)
      ? `<a href="${esc(value)}" target="_blank" rel="noopener noreferrer">Buka tautan hasil proyek ↗</a>`
      : '<span>Belum ada tautan hasil proyek yang disimpan.</span>';
  }

  window.EMODUL_HAS_UNSAVED_CHANGES = () => hasUnsavedServerChanges;
  window.addEventListener('beforeunload', event => {
    if (document.body.dataset.authenticated === '1' && hasUnsavedServerChanges && !window.EMODUL_ALLOW_UNSAVED_EXIT) {
      event.preventDefault();
      event.returnValue = '';
    }
  });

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
