(() => {
  'use strict';
  const body = document.body;
  const loginForm = document.getElementById('teacherLoginForm');
  const loginError = document.getElementById('loginError');
  const loginScreen = document.getElementById('loginScreen');
  const logoutBtn = document.getElementById('logoutBtn');
  const teacherLabel = document.getElementById('currentTeacherCode');
  const KEY = 'emodul-github-demo-teacher-code';
  const validCode = value => /^G([1-9]|10)$/.test(String(value || '').trim().toUpperCase());

  function activate(code) {
    body.dataset.teacherCode = code;
    body.dataset.authenticated = '0'; // deliberately prevents calls to api.php
    body.classList.remove('needs-auth');
    body.classList.add('is-authenticated');
    if (loginScreen) loginScreen.hidden = true;
    if (teacherLabel) teacherLabel.textContent = code;
  }

  let savedCode = '';
  try { savedCode = String(localStorage.getItem(KEY) || '').toUpperCase(); } catch (_) {}
  if (validCode(savedCode)) activate(savedCode);

  if (loginForm) {
    loginForm.addEventListener('submit', event => {
      event.preventDefault();
      const field = document.getElementById('teacherCodeInput');
      const code = String(new FormData(loginForm).get('code') || '').trim().toUpperCase();
      if (!validCode(code)) {
        if (loginError) loginError.textContent = 'Kode guru tidak valid. Gunakan G1 sampai G10.';
        return;
      }
      try {
        localStorage.setItem(KEY, code);
        window.location.reload();
      } catch (_) {
        if (loginError) loginError.textContent = 'Penyimpanan browser tidak tersedia. Aktifkan penyimpanan lokal pada browser.';
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      try { localStorage.removeItem(KEY); } catch (_) {}
      window.location.reload();
    });
  }
})();
