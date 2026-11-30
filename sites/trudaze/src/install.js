/* TruDaze: "Add TruDaze to your phone". Android installs in one tap; iPhone shows the 3 steps Apple requires. */
(function () {
  /* GD, 2026-11-30: hide "Add to your phone" until the real panel opens. Flip OPEN to true that day. */
  var OPEN = false;
  if (!OPEN) return;
  var btn = document.getElementById('install');
  var help = document.getElementById('install-help');
  var steps = document.getElementById('install-steps');
  if (!btn || !help || !steps) return;
  var installed = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  var safe = document.getElementById('install-safe');
  if (installed) return;
  if (safe) safe.hidden = false;
  if ('serviceWorker' in navigator) { try { navigator.serviceWorker.register('/sw.js'); } catch (e) {} }
  var ua = navigator.userAgent || '';
  var isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var deferred = null;
  function show(html) { steps.innerHTML = html; help.hidden = false; help.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; btn.hidden = false; });
  window.addEventListener('appinstalled', function () { btn.hidden = true; help.hidden = true; });
  btn.addEventListener('click', function () {
    if (deferred) { deferred.prompt(); deferred.userChoice.then(function () { deferred = null; }); return; }
    if (isIOS) {
      show('<li>At the bottom of Safari, tap the <b>&#8801;</b> button (three lines, just left of trudaze.com), then tap <b>Share</b>. On older iPhones, tap the <b>Share</b> button <span aria-hidden="true">&#x2B06;&#xFE0E;</span> (a square with an arrow) instead.</li>' +
           '<li>Scroll down and tap <b>Add to Home Screen</b>. If you don&rsquo;t see it, tap <b>More</b> first.</li>' +
           '<li>Tap <b>Add</b>. TruDaze is now on your home screen.</li>' +
           '<li>To remove it later: press and hold the icon, then tap <b>Remove App</b>.</li>');
    } else {
      show('<li>Tap your browser&rsquo;s <b>menu</b> <span aria-hidden="true">&#8942;</span> (top right).</li>' +
           '<li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li>' +
           '<li>Tap <b>Install</b> or <b>Add</b>. TruDaze is now on your home screen.</li>' +
           '<li>To remove it later: press and hold the icon, then tap <b>Uninstall</b> or <b>Remove</b>.</li>');
    }
  });
  var close = document.getElementById('install-close');
  if (close) close.addEventListener('click', function () { help.hidden = true; });
  /* iPhone never fires the one-tap prompt, so the button shows right away there. Others wait a moment for it. */
  if (isIOS) btn.hidden = false; else setTimeout(function () { btn.hidden = false; }, 1500);
})();
