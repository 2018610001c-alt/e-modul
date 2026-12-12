(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const DATA = window.EMODUL;
  const ROUTES = [
    'beranda', 'petunjuk', 'kompetensi', 'unit1', 'unit2', 'unit3',
    'proyek1', 'proyek2', 'proyek3', 'rubrik', 'evaluasi', 'ketentuan', 'referensi', 'glosarium'
  ];
  const STORAGE_KEY = 'emodul-literasi-digital-seni-tari-revisi-v1';
  let state = loadState();
  let currentRoute = 'beranda';
  let toastTimer = null;

  function emptyState() {
    return { scores: {}, projectForms: {}, unitReflections: {}, finalReflections: {} };
  }

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return saved && typeof saved === 'object' ? { ...emptyState(), ...saved } : emptyState();
    } catch (error) {
      console.warn('Penyimpanan lokal tidak dapat dibaca:', error);
      return emptyState();
    }
  }

  function saveState(showMessage = false) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (showMessage) toast('Perubahan berhasil disimpan.');
      updateNavStatuses();
      return true;
    } catch (error) {
      console.error(error);
      toast('Penyimpanan browser tidak tersedia atau ruang penyimpanan penuh.');
      return false;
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
    return ['unit1', 'unit2', 'unit3'].every(unitPassed);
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
    return `<section class="panel reflection-panel">
      <div class="section-title-row"><div><div class="eyebrow">REFLEKSI DAN KOMITMEN</div><h2>Refleksi ${unitId.toUpperCase()}</h2></div></div>
      <p>Setelah mempelajari unit ini, renungkan pertanyaan berikut.</p>
      ${unit.reflections.map((prompt, index) => `<label class="field-label" for="${unitId}-reflection-${index}">${index + 1}. ${esc(prompt)}</label>
        <textarea id="${unitId}-reflection-${index}" class="form-control" rows="3" data-unit-reflection="${unitId}" data-reflection-index="${index}" placeholder="Tuliskan refleksi Anda...">${esc(saved[`r${index}`] || '')}</textarea>`).join('')}
      <label class="field-label" for="${unitId}-commitment">${esc(unit.commitmentLabel)}</label>
      <textarea id="${unitId}-commitment" class="form-control" rows="3" data-unit-commitment="${unitId}" placeholder="Tuliskan catatan atau komitmen Anda...">${esc(saved.commitment || '')}</textarea>
      <button class="btn btn-primary" data-save-reflection="${unitId}">Simpan Refleksi</button>
    </section>`;
  }

  function quizBlock(unitId, questions) {
    const score = state.scores?.[unitId];
    return `<section class="panel quiz-panel" id="kuis-${unitId}">
      <div class="section-title-row"><div><div class="eyebrow">KUIS AKHIR UNIT</div><h2>Kuis ${unitId.replace('unit', 'Unit ')} – 10 Soal</h2></div><span class="score-pill">${score ? `Nilai terbaik: ${score.best}/100` : 'Belum dikerjakan'}</span></div>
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

  function unitPage(unitId) {
    const unit = DATA.units[unitId];
    if (!unitUnlocked(unitId)) {
      const previous = unitId === 'unit2' ? 'unit1' : 'unit2';
      const previousName = previous === 'unit1' ? 'Unit 1' : 'Unit 2';
      return pageHeader(unitId.toUpperCase(), unit.title, unit.description) + lockedPanel(`Selesaikan kuis ${previousName} dan capai nilai minimal 80 untuk membuka unit ini.`, previous);
    }

    const imageBlock = unitId === 'unit1'
      ? `<div class="unit-image"><img src="assets/literasi.png"></div>`
      : unitId === 'unit2'
        ? `<div class="unit-image"><img src="assets/jenismedia.png"></div>`
        : `<div class="unit-image"><img src="assets/mediadigital.png"></div>`;

    return pageHeader(`UNIT ${unitId.slice(-1)}`, unit.title, unit.description) +
      `<div class="unit-intro-grid"><div class="panel"><h2>Tujuan Pembelajaran</h2>${bulletList(unit.objectives)}</div>${imageBlock}</div>` +
      `<div class="section-head"><h2>Materi Pembelajaran</h2><p>Pelajari materi berikut secara berurutan.</p></div>` +
      unit.topics.map(topicBlock).join('') +
      `<section class="panel activity-panel"><div class="eyebrow">AKTIVITAS MANDIRI</div><h2>${esc(unit.activity.title)}</h2><p>${esc(unit.activity.description)}</p>${unit.activity.bullets?.length ? bulletList(unit.activity.bullets) : ''}</section>` +
      `<section class="panel summary-panel"><div class="eyebrow">RANGKUMAN</div><h2>Rangkuman ${unitId.replace('unit', 'Unit ')}</h2><p>${esc(unit.summary)}</p></section>` +
      reflectionForm(unitId, unit) + quizBlock(unitId, unit.quiz);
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
      <p>Isi lembar kerja berikut. Data disimpan pada browser dan perangkat yang sedang digunakan.</p>
      <form data-project-form="${projectId}">
        ${fieldsHTML}
        <div class="form-field link-field"><label class="field-label" for="${projectId}-hasil">Hasil proyek (tautan atau unggahan)</label><input class="form-control" id="${projectId}-hasil" name="hasil" type="url" value="${esc(saved.hasil || '')}" placeholder="https://..." inputmode="url"><small>Masukkan tautan produk yang dapat dibuka, misalnya tautan berbagi Canva atau Google Drive. Pastikan izin akses tautan sudah sesuai.</small>
          <div class="saved-link" data-saved-link="${projectId}">${validLink ? `<a href="${esc(saved.hasil)}" target="_blank" rel="noopener noreferrer">Buka tautan hasil proyek ↗</a>` : '<span>Belum ada tautan hasil proyek yang disimpan.</span>'}</div>
        </div>
        <div class="form-actions"><button class="btn btn-primary" type="submit">Simpan Lembar Kerja</button><button class="btn btn-outline" type="button" data-print>Print / Simpan PDF</button></div>
      </form>
    </section>`;
  }

  function projectPage(projectId) {
    const project = DATA.projects[projectId];
    if (!projectsUnlocked()) {
      return pageHeader('PROYEK PEMBELAJARAN', project.title, project.description) + lockedPanel('Selesaikan kuis Unit 1, Unit 2, dan Unit 3 dengan nilai minimal 80 sebelum melanjutkan ke rangkaian proyek.', 'unit1');
    }
    const saved = projectForm(projectId);
    const done = isHttpUrl(saved.hasil || '');
    const artwork = projectId === 'proyek1' ? 'assets/1.png' : projectId === 'proyek2' ? 'assets/2.png' : 'assets/3.png';
    return pageHeader('PROYEK PEMBELAJARAN', project.title, project.description) +
      `<div class="project-intro panel"><div><div class="eyebrow">KETERKAITAN DIGCOMPEDU</div><h2>${esc(project.digcompedu)}</h2><p>${esc(project.description)}</p><h3>Produk yang dihasilkan</h3><p>${esc(project.product)}</p><div class="chips"><span>Berbasis Proyek</span><span>Canva atau aplikasi sesuai kebutuhan</span><span>${done ? 'Tautan hasil tersimpan' : 'Menunggu hasil proyek'}</span></div></div><div class="project-image"><img src="${artwork}" alt="Ilustrasi proyek ${projectId.slice(-1)}"></div></div>` +
      `<section class="panel"><div class="eyebrow">TAHAPAN PENGERJAAN</div><h2>Langkah Kerja ${projectId.slice(-1)}</h2>${numberedSteps(project.steps)}</section>` +
      (project.note ? `<div class="notice-box"><strong>Catatan:</strong> ${esc(project.note)}</div>` : '') +
      projectFormBlock(projectId, project);
  }

  const pages = {};

  pages.beranda = () => {
    const passCount = ['unit1', 'unit2', 'unit3'].filter(unitPassed).length;
    return `<div class="hero"><div class="hero-copy"><div class="kicker">E-MODUL BERBASIS PROYEK</div><h1>${esc(DATA.title)}</h1><p>${esc(DATA.subtitle)}</p><div class="hero-actions"><button class="btn btn-primary" data-route="petunjuk">Mulai dari Petunjuk →</button><button class="btn btn-secondary" data-route="kompetensi">Lihat Capaian</button></div></div><div class="hero-art"><img src="assets/logo.png" alt="Ilustrasi penari"></div></div>
      <div class="section-head"><h2>Rangkaian Pembelajaran</h2><p>Tiga unit materi diikuti tiga proyek untuk menerapkan kompetensi literasi digital.</p></div>
      <div class="cards">${card('📘','Unit 1 · Konsep Literasi Digital','Memahami konsep literasi digital, DigCompEdu, dan media digital dalam pembelajaran Seni Tari.','unit1',unitPassed('unit1') ? 'Nilai terbaik '+unitScore('unit1')+'/100' : '10 soal kuis · minimal 80')}${card('📗','Unit 2 · Jenis Media Digital','Mengenali jenis media, perangkat, sumber belajar, dan prosedur produksi media digital.','unit2',unitPassed('unit2') ? 'Nilai terbaik '+unitScore('unit2')+'/100' : '10 soal kuis · minimal 80')}${card('📙','Unit 3 · Produksi Media Digital','Merancang, memproduksi, mengevaluasi, dan menyempurnakan media digital.','unit3',unitPassed('unit3') ? 'Nilai terbaik '+unitScore('unit3')+'/100' : '10 soal kuis · minimal 80')}</div>
      <div class="section-head"><h2>Tiga Proyek Pembelajaran</h2><p>Produk yang dihasilkan sesuai dokumen revisi e-modul.</p></div>
      <div class="cards">${card('✏️','Proyek 1 · Materi Ajar Digital','Menghasilkan infografis, modul ringkas, atau bahan ajar visual.','proyek1')}${card('🖥️','Proyek 2 · Presentasi Interaktif','Menghasilkan presentasi dengan tautan, navigasi, atau pertanyaan pemantik.','proyek2')}${card('📱','Proyek 3 · Konten Edukatif','Menghasilkan poster digital, carousel Instagram, atau video pendek.','proyek3')}</div>
      <div class="panel home-identity"><div><div class="eyebrow">IDENTITAS MODUL</div><h2>Literasi Digital Guru Seni Tari</h2><p><strong>Pengembang:</strong> ${esc(DATA.author)}<br><strong>Program Studi:</strong> Pendidikan Guru Vokasi, Fakultas Pascasarjana<br><strong>Institusi:</strong> Universitas PGRI Sumatera Barat<br><strong>Tahun:</strong> 2026</p></div><div class="home-counter"><strong>${passCount}/3</strong><span>Kuis unit lulus</span><button class="btn btn-outline" data-route="evaluasi">Lihat Rekap</button></div></div>`;
  };

  pages.petunjuk = () => pageHeader('PANDUAN', 'Petunjuk Penggunaan', 'E-modul dirancang agar guru Seni Tari dapat belajar secara mandiri melalui tiga unit materi dan tiga proyek.') +
    `<section class="panel"><h2>Langkah Penggunaan E-Modul</h2>${numberedSteps([
      ['Pelajari materi', 'Mulailah dari Unit 1, lalu lanjutkan ke Unit 2 dan Unit 3 secara berurutan.'],
      ['Kerjakan aktivitas belajar', 'Kerjakan aktivitas belajar pada akhir setiap unit.'],
      ['Isi refleksi', 'Isi refleksi untuk menilai pemahaman dan menentukan komitmen perbaikan.'],
      ['Kerjakan kuis', 'Setiap unit memiliki 10 soal pilihan ganda. Setiap jawaban benar bernilai 10, nilai maksimal 100, dan batas kelulusan 80. Kuis dapat diulang jika belum mencapai 80.'],
      ['Kerjakan tiga proyek', 'Kerjakan tiga proyek dan isi Lembar Kerja (LK) pada setiap proyek.'],
      ['Selesaikan evaluasi akhir', 'Selesaikan evaluasi akhir setelah seluruh unit dan proyek selesai.']
    ])}</section>
    <section class="panel"><h2>Alur Belajar</h2><div class="flow-steps"><div><span>1</span><strong>Petunjuk dan capaian</strong><small>Pahami tujuan dan aturan belajar.</small></div><div><span>2</span><strong>Unit 1</strong><small>Materi, aktivitas, refleksi, dan kuis.</small></div><div><span>3</span><strong>Unit 2</strong><small>Materi, aktivitas, refleksi, dan kuis.</small></div><div><span>4</span><strong>Unit 3</strong><small>Materi, aktivitas, refleksi, dan kuis.</small></div><div><span>5</span><strong>Tiga proyek</strong><small>Isi LK dan kumpulkan produk.</small></div><div><span>6</span><strong>Evaluasi akhir</strong><small>Rekap hasil dan refleksi akhir.</small></div></div><p class="note">Unit berikutnya dipelajari setelah unit sebelumnya tuntas, yaitu setelah kuis unit mencapai nilai minimal 80.</p></section>
    <section class="panel"><h2>Cara Mengisi dan Mengumpulkan Hasil Proyek</h2><ol class="content-list"><li>Buka menu proyek yang akan dikerjakan.</li><li>Pelajari deskripsi, produk yang dihasilkan, dan langkah kerja.</li><li>Isi Lembar Kerja (LK) pada bagian bawah halaman.</li><li>Masukkan tautan hasil karya yang dapat dibuka, misalnya tautan berbagi Canva atau Google Drive.</li><li>Pilih <strong>Simpan Lembar Kerja</strong>. Status tautan akan diperbarui pada halaman proyek dan Evaluasi Akhir.</li><li>Gunakan tombol <strong>Print / Simpan PDF</strong> untuk mencetak atau menyimpan lembar kerja sebagai PDF.</li></ol></section>`;

  pages.kompetensi = () => pageHeader('KOMPETENSI', 'Capaian Pembelajaran', 'Setelah menyelesaikan seluruh unit, guru diharapkan mampu mengembangkan kompetensi literasi digital untuk mendukung pembelajaran Seni Tari.') +
    `<section class="panel"><h2>Capaian Pembelajaran</h2>${numberedList(DATA.outcomes)}</section>
    <section class="panel"><h2>Acuan Kerangka DigCompEdu</h2><p>Capaian tersebut dikembangkan dengan mengacu pada DigCompEdu, terutama area Digital Resources, Teaching and Learning, serta Facilitating Learners’ Digital Competence.</p>${dataTable({headers:['Area DigCompEdu','Fokus kompetensi'],rows:DATA.digcompeduAreas})}<div class="notice-box"><strong>Catatan:</strong> Area Facilitating Learners’ Digital Competence berkaitan dengan kemampuan guru dalam memfasilitasi perkembangan kompetensi digital peserta didik. Area ini bukan berarti mengukur kompetensi digital peserta didik secara langsung.</div></section>`;

  pages.unit1 = () => unitPage('unit1');
  pages.unit2 = () => unitPage('unit2');
  pages.unit3 = () => unitPage('unit3');
  pages.proyek1 = () => projectPage('proyek1');
  pages.proyek2 = () => projectPage('proyek2');
  pages.proyek3 = () => projectPage('proyek3');

  pages.rubrik = () => pageHeader('PENILAIAN PROYEK', 'Rubrik Penilaian Proyek', 'Rubrik ini dapat digunakan untuk menilai ketiga produk dengan penyesuaian indikator sesuai karakteristik proyek.') +
    `<section class="panel"><div class="table-wrap"><table><thead><tr><th>Aspek penilaian</th><th>Bobot</th><th>Skor (1–4)</th></tr></thead><tbody>${DATA.rubric.map(row => `<tr><td>${esc(row[0])}</td><td>${row[1]}%</td><td><span class="score-blank">Diisi penilai</span></td></tr>`).join('')}<tr><th>Total</th><th>100%</th><th>—</th></tr></tbody></table></div>
      <h3>Skala Penilaian</h3>${bulletList(['4 = Sangat baik','3 = Baik','2 = Cukup','1 = Perlu perbaikan'])}
      <h3>Rumus Nilai Proyek</h3><div class="formula-box">Nilai = (Skor perolehan ÷ Skor maksimal) × 100</div>
      <p>Dengan bobot, skor perolehan dihitung dari jumlah (bobot × skor) setiap aspek, dan skor maksimal dihitung dengan skor 4 pada seluruh aspek. Contoh: jika semua aspek memperoleh skor 4, nilai proyek adalah 100.</p></section>`;

  pages.evaluasi = () => {
    const rows = [
      ['Kuis Unit 1', state.scores.unit1 ? `${state.scores.unit1.best}/100 ${unitPassed('unit1') ? '· Tuntas' : '· Belum tuntas'}` : 'Belum dikerjakan'],
      ['Kuis Unit 2', state.scores.unit2 ? `${state.scores.unit2.best}/100 ${unitPassed('unit2') ? '· Tuntas' : '· Belum tuntas'}` : 'Belum dikerjakan'],
      ['Kuis Unit 3', state.scores.unit3 ? `${state.scores.unit3.best}/100 ${unitPassed('unit3') ? '· Tuntas' : '· Belum tuntas'}` : 'Belum dikerjakan'],
      ['Produk Proyek 1', hasProjectLink('proyek1') ? 'Tautan tersimpan' : 'Belum ada tautan'],
      ['Produk Proyek 2', hasProjectLink('proyek2') ? 'Tautan tersimpan' : 'Belum ada tautan'],
      ['Produk Proyek 3', hasProjectLink('proyek3') ? 'Tautan tersimpan' : 'Belum ada tautan']
    ];
    return pageHeader('PENILAIAN PEMBELAJARAN', 'Evaluasi Akhir', 'Evaluasi akhir digunakan untuk melihat pemahaman guru setelah mempelajari ketiga unit dan melaksanakan proyek.') +
      `<section class="panel"><h2>Komponen Evaluasi</h2>${numberedList(['Hasil kuis Unit 1.','Hasil kuis Unit 2.','Hasil kuis Unit 3.','Hasil produk Proyek 1.','Hasil produk Proyek 2.','Hasil produk Proyek 3.','Refleksi akhir pembelajaran.'])}</section>
      <section class="panel"><h2>Rekap Hasil</h2><div class="table-wrap"><table><thead><tr><th>Komponen</th><th>Nilai / status</th><th>Aksi</th></tr></thead><tbody>${rows.map((row, index) => `<tr><td>${esc(row[0])}</td><td>${esc(row[1])}</td><td><button class="btn btn-small btn-outline" data-route="${index < 3 ? `unit${index + 1}` : `proyek${index - 2}`}">Buka</button></td></tr>`).join('')}</tbody></table></div></section>
      <section class="panel final-reflection"><div class="eyebrow">REFLEKSI AKHIR</div><h2>Refleksi Akhir Pembelajaran</h2>${DATA.finalReflections.map((prompt,index) => `<label class="field-label" for="final-reflection-${index}">${index + 1}. ${esc(prompt)}</label><textarea class="form-control" rows="3" id="final-reflection-${index}" data-final-reflection="${index}" placeholder="Tuliskan refleksi Anda...">${esc(state.finalReflections[`r${index}`] || '')}</textarea>`).join('')}<button class="btn btn-primary" data-save-final-reflection>Simpan Refleksi Akhir</button></section>`;
  };

  pages.ketentuan = () => pageHeader('PANDUAN PENILAIAN', 'Ketentuan Kuis dan Kelulusan', 'Ketentuan ini mengikuti kuis dan alur pembelajaran.') +
    `<section class="panel"><div class="table-wrap"><table><thead><tr><th>Ketentuan</th><th>Penjelasan</th></tr></thead><tbody>
      <tr><td>Kuis</td><td>10 soal pilihan ganda pada akhir setiap unit.</td></tr><tr><td>Skor</td><td>Setiap jawaban benar bernilai 10.</td></tr><tr><td>Nilai maksimal</td><td>100 per unit.</td></tr><tr><td>Batas kelulusan</td><td>Minimal 80.</td></tr><tr><td>Pengulangan</td><td>Guru dapat mengulang kuis jika belum mencapai 80.</td></tr><tr><td>Pembukaan unit</td><td>Unit berikutnya dipelajari setelah unit sebelumnya tuntas.</td></tr>
    </tbody></table></div><h2>Alur Pembelajaran</h2>${numberedList(['Petunjuk Penggunaan dan Capaian Pembelajaran.','Unit 1 – materi, aktivitas, refleksi, 10 soal.','Unit 2 – materi, aktivitas, refleksi, 10 soal.','Unit 3 – materi, aktivitas, refleksi, 10 soal.','Tiga proyek pembelajaran dan pengumpulan produk.','Evaluasi akhir dan refleksi akhir.'])}</section>
    <section class="panel"><h2>Ketentuan Pembukaan Unit</h2><div class="unlock-list"><div><strong>Unit 1</strong><span class="status-open">Terbuka sejak awal</span></div><div><strong>Unit 2</strong><span>${unitPassed('unit1') ? 'Terbuka' : 'Terbuka setelah nilai Unit 1 minimal 80'}</span></div><div><strong>Unit 3</strong><span>${unitPassed('unit2') ? 'Terbuka' : 'Terbuka setelah nilai Unit 2 minimal 80'}</span></div><div><strong>Proyek 1–3</strong><span>${projectsUnlocked() ? 'Terbuka' : 'Dibuka setelah ketiga kuis unit mencapai minimal 80'}</span></div></div></section>`;

  pages.referensi = () => pageHeader('INFORMASI', 'Referensi dan Profil Pengembang', 'Sumber rujukan dan identitas pengembang.') +
    `<section class="panel"><h2>Referensi</h2><ol class="reference-list">${DATA.references.map(ref => `<li>${esc(ref)}</li>`).join('')}</ol></section>
    <section class="panel developer-card"><div class="developer-logo"><img src="assets/foto.png" alt="Identitas pengembang"></div><div><div class="eyebrow">PROFIL PENGEMBANG</div><h2>${esc(DATA.author)}</h2><p>Mahasiswa Program Studi Pendidikan Guru Vokasi, Fakultas Pascasarjana, Universitas PGRI Sumatera Barat.</p><p>E-modul ini dikembangkan sebagai bagian dari penelitian tentang peningkatan literasi digital guru Seni Tari SMP di Kabupaten Padang Pariaman.</p></div></section>`;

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
      form.addEventListener('submit', event => {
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
        const scorePill = $(`#kuis-${unitId} .score-pill`);
        if (scorePill) {
        scorePill.textContent =
        `Nilai terbaik: ${state.scores[unitId].best}/100`;
        }
        const passed = score >= 80;
        resultBox.className = `quiz-result ${passed ? 'success-result' : 'warning-result'}`;
        resultBox.innerHTML = `<strong>Nilai percobaan ini: ${score}/100.</strong> ${passed ? 'Anda mencapai batas kelulusan minimal 80. Unit berikutnya telah dibuka.' : 'Nilai belum mencapai batas kelulusan 80. Silakan pelajari kembali materi dan ulangi kuis.'}<br><span>Jumlah jawaban benar: ${correct} dari 10. Nilai terbaik yang tersimpan: ${unitScore(unitId)}/100.</span>`;
        updateNavStatuses();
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
    $$('[data-unit-commitment]').forEach(field => {
      field.addEventListener('input', () => {
        const unitId = field.dataset.unitCommitment;
        state.unitReflections[unitId] ||= {};
        state.unitReflections[unitId].commitment = field.value;
        saveState(false);
      });
    });
    $$('[data-save-reflection]').forEach(button => button.addEventListener('click', () => saveState(true)));

    $$('[data-project-form]').forEach(form => {
      form.addEventListener('input', () => {
        const projectId = form.dataset.projectForm;
        const values = Object.fromEntries(new FormData(form).entries());
        state.projectForms[projectId] = { ...projectForm(projectId), ...values };
        saveState(false);
        refreshSavedLink(projectId, values.hasil || '');
      });
      form.addEventListener('submit', event => {
        event.preventDefault();
        const projectId = form.dataset.projectForm;
        const values = Object.fromEntries(new FormData(form).entries());
        const link = (values.hasil || '').trim();
        if (link && !isHttpUrl(link)) {
          toast('Tautan harus menggunakan alamat yang diawali http:// atau https://.');
          return;
        }
        state.projectForms[projectId] = values;
        saveState(true);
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
    if (saveFinalButton) saveFinalButton.addEventListener('click', () => saveState(true));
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

  const initialRoute = location.hash.slice(1);
  render(ROUTES.includes(initialRoute) ? initialRoute : 'beranda', false);
})();
