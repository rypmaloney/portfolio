/* Light/dark toggle. The choice is kept in localStorage; "auto" (no stored value) follows the
   system. The inline script in <head> applies a stored choice before first paint; this file wires
   the buttons. ?theme=light|dark forces a theme without storing it (for screenshots).
   Fires "themechange" on document so the canvas drawings (ribbon, map) re-read their colours. */
(function () {
  'use strict';
  var root = document.documentElement;
  var mq = window.matchMedia('(prefers-color-scheme: dark)');
  function stored() { try { return localStorage.getItem('theme') || 'auto'; } catch (e) { return 'auto'; } }
  function effective(t) { return t === 'auto' ? (mq.matches ? 'dark' : 'light') : t; }
  function apply(t, save) {
    if (t === 'auto') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', t);
    if (save) { try { t === 'auto' ? localStorage.removeItem('theme') : localStorage.setItem('theme', t); } catch (e) {} }
    [].forEach.call(document.querySelectorAll('[data-theme-set]'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-theme-set') === t ? 'true' : 'false');
    });
    [].forEach.call(document.querySelectorAll('[data-theme-cycle]'), function (b) {
      var now = effective(t);
      b.setAttribute('aria-label', now === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
      b.setAttribute('data-now', now);
    });
    document.dispatchEvent(new Event('themechange'));
  }
  var force = new URLSearchParams(location.search).get('theme');
  apply(force === 'light' || force === 'dark' ? force : stored(), false);
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-theme-set], [data-theme-cycle]');
    if (!b) return;
    if (b.hasAttribute('data-theme-set')) apply(b.getAttribute('data-theme-set'), true);
    else apply(effective(stored()) === 'dark' ? 'light' : 'dark', true);
  });
  mq.addEventListener && mq.addEventListener('change', function () { apply(stored(), false); });
})();
