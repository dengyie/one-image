(function () {
  var KEY = 'oneimage-theme';
  var mode = 'auto';
  try {
    var saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'auto') mode = saved;
  } catch (_) {}
  var prefersDark = false;
  try {
    prefersDark = Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  } catch (_) {}
  var hour = new Date().getHours();
  var isNight = hour >= 19 || hour < 7;
  var resolved = mode === 'auto' ? (prefersDark || isNight ? 'dark' : 'light') : mode;
  var root = document.documentElement;
  root.classList.toggle('dark', resolved === 'dark');
  root.dataset.theme = mode;
  root.dataset.resolvedTheme = resolved;
  root.style.colorScheme = resolved;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0a0c10' : '#f6f4ef');
})();
