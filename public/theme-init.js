(function () {
  var THEME_KEY = 'oneimage-theme';
  var BACKDROP_KEY = 'oneimage-backdrop';
  var VALID_BACKDROPS = {
    ripples: true,
    'aurora-silk': true,
    'liquid-prism': true,
    'nebula-flow': true,
    'obsidian-mesh': true,
    contour: true,
    minimal: true
  };
  var mode = 'auto';
  try {
    var saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'auto') mode = saved;
  } catch (_) {}
  var backdrop = 'ripples';
  try {
    var savedBackdrop = localStorage.getItem(BACKDROP_KEY);
    if (savedBackdrop && VALID_BACKDROPS[savedBackdrop]) backdrop = savedBackdrop;
  } catch (_) {}
  var hour = new Date().getHours();
  var isNight = hour >= 19 || hour < 7;
  var resolved = mode === 'auto' ? (isNight ? 'dark' : 'light') : mode;
  var root = document.documentElement;
  root.classList.toggle('dark', resolved === 'dark');
  root.dataset.theme = mode;
  root.dataset.resolvedTheme = resolved;
  root.dataset.backdrop = backdrop;
  root.style.colorScheme = resolved;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0a0c10' : '#f6f4ef');
})();
