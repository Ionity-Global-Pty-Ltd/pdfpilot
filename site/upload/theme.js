/* PDFPilot theme: light by default, dark on request; remembers the choice. */
(function () {
  var KEY = 'pdfpilot-theme';
  function apply(t) {
    document.documentElement.dataset.theme = t === 'dark' ? 'dark' : 'light';
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', t === 'dark' ? '#090b10' : '#ffffff');
  }
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  var prefersDark = false;
  try { prefersDark = matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) {}
  apply(saved || (prefersDark ? 'dark' : 'light'));
  document.addEventListener('DOMContentLoaded', function () {
    var btn = document.getElementById('btn-theme');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      apply(next);
      try { localStorage.setItem(KEY, next); } catch (e) {}
    });
  });
})();
