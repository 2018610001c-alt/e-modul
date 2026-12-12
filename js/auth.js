(() => {
  'use strict';
  const body = document.body;
  const loginForm = document.getElementById('teacherLoginForm');
  const loginError = document.getElementById('loginError');
  const loginScreen = document.getElementById('loginScreen');
  const logoutBtn = document.getElementById('logoutBtn');

  async function send(payload) {
    const response = await fetch('api.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      credentials: 'same-origin',
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) throw new Error(data.message || 'Permintaan tidak dapat diproses.');
    return data;
  }

  if (loginForm) {
    loginForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const code = String(new FormData(loginForm).get('code') || '').trim();
      loginError.textContent = '';
      const submit = loginForm.querySelector('button[type="submit"]');
      submit.disabled = true;
      submit.textContent = 'Memeriksa kode…';
      try {
        await send({ action: 'login', code });
        window.location.replace('index.php');
      } catch (error) {
        loginError.textContent = error.message;
      } finally {
        submit.disabled = false;
        submit.textContent = 'Masuk ke E-Modul →';
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      logoutBtn.disabled = true;
      try {
        await send({ action: 'logout' });
        window.location.replace('index.php');
      } catch (error) {
        window.alert(error.message);
        logoutBtn.disabled = false;
      }
    });
  }
})();
