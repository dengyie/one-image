(function () {
  var KEY = 'oneimage-theme';
  var mode = 'dark';
  try {
    var saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'auto') mode = saved;
  } catch (_) {}
  var prefersDark = true;
  try {
    prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch (_) {}
  var resolved = mode === 'auto' ? (prefersDark ? 'dark' : 'light') : mode;
  var root = document.documentElement;
  root.classList.toggle('dark', resolved === 'dark');
  root.dataset.theme = mode;
  root.dataset.resolvedTheme = resolved;
  root.style.colorScheme = resolved;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0c0e11' : '#f5f6f8');
})();
