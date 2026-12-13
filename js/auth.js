(() => {
  'use strict';
  const loginForm = document.getElementById('teacherLoginForm');
  const loginError = document.getElementById('loginError');
  const logoutBtn = document.getElementById('logoutBtn');
  const DEMO_CODE_KEY = 'emodul-preview-teacher-code';

  if (loginForm) {
    loginForm.addEventListener('submit', event => {
      event.preventDefault();
      const field = document.getElementById('teacherCodeInput');
      const code = String(field?.value || '').trim().toUpperCase();
      if (!/^G([1-9]|10)$/.test(code)) {
        if (loginError) loginError.textContent = 'Gunakan kode demo G1 sampai G10.';
        return;
      }
      try {
        localStorage.setItem(DEMO_CODE_KEY, code);
        window.location.reload();
      } catch (_) {
        if (loginError) loginError.textContent = 'Penyimpanan browser tidak tersedia. Coba gunakan browser lain.';
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      try { localStorage.removeItem(DEMO_CODE_KEY); } catch (_) {}
      window.location.reload();
    });
  }
})();
