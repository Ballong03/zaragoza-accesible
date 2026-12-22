// Aplica el modo (claro u oscuro) antes de pintar la página, para que no destelle en blanco.
// Lo mismo que ThemeService: lo elegido en «Modo oscuro» o, si no, lo que pida el sistema.
(function () {
  var t = null;
  try {
    t = localStorage.getItem('za_tema');
  } catch (e) {}
  if (t !== 'dark' && t !== 'light') {
    t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-bs-theme', t);
})();
