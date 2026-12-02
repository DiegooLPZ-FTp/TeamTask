(function () {
  'use strict';

  // Si ya hay una sesión vigente, los botones llevan directo a la
  // pantalla de inicio en lugar de al login.
  const SESSION_KEY = 'teamtask.session';

  let session = null;
  try {
    session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
  } catch (err) {
    session = null;
  }

  if (session && session.token && session.expiresAt > Date.now()) {
    ['navCta', 'heroCta', 'finalCta'].forEach(function (id) {
      const link = document.getElementById(id);
      if (link) {
        link.href = '/app.html';
        link.textContent = 'Ir a mi inicio';
      }
    });
  }
})();
