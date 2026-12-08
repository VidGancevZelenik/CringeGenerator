(function () {
  var theme = null;
  try { theme = localStorage.getItem('theme'); } catch (e) { /* ni dostopa do shrambe */ }
  if (theme !== 'dark' && theme !== 'light') {
    theme = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
      ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', theme);
  window.__setTheme = function (next) {
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch (e) { /* ni dostopa do shrambe */ }
  };
})();
