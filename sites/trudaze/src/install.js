/* TruDaze: "Add TruDaze to your phone". Android installs in one tap; iPhone shows the 3 steps Apple requires. */
(function () {
  /* GD, 2026-11-30: hide "Add to your phone" until the real panel opens.
     Then, after testing it on his iPhone: "I can't have consumers going through this crap." -- option 1: no install
     for consumers; TruDaze opens from a link. Leave OPEN false. The steps live on /help#add for anyone who asks. */
  var OPEN = false;
  /* Owner's test link: trudaze.com/?try=1 shows it before opening day. Nobody else sees it. */
  var TRY = /[?&]try=1(&|$)/.test(location.search);
  if (!OPEN && !TRY) return;
  var btn = document.getElementById('install');
  var help = document.getElementById('install-help');
  var steps = document.getElementById('install-steps');
  if (!btn || !help || !steps) return;
  var installed = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  var safe = document.getElementById('install-safe');
  if (installed) return;
  /* GD, 2026-11-30: "I see two things there, and I don't know which to do." One thing per screen:
     once installing is offered, the "opens soon" sign-up steps aside. */
  var signup = document.getElementById('signup-top');
  if (signup) signup.hidden = true;
  if (safe) safe.hidden = false;
  if ('serviceWorker' in navigator) { try { navigator.serviceWorker.register('/sw.js'); } catch (e) {} }
  var ua = navigator.userAgent || '';
  var isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var deferred = null;
  /* GD, 2026-11-30: "Go to step one, highlight it. Then when it's done, go to step two and highlight step two,
     but keep step one visible." "It's all about orientation." One step lit at a time; done steps stay, checked. */
  var IOS_STEPS = [
    'At the bottom of Safari, tap <b>&#8801;</b> (three lines, next to trudaze.com). In that menu, tap only <b>Share</b> (a square with an arrow). Skip everything else, such as a password app.<br><span class="tz-small">Older iPhone: tap the <b>Share</b> square with the arrow at the bottom instead.</span>',
    'Scroll down. Tap <b>Add to Home Screen</b>.<br><span class="tz-small">Don&rsquo;t see it? Tap <b>More</b> first.</span>',
    'Tap <b>Add</b> (top right).<br><span class="tz-small">If you see <b>Open as Web App</b>, leave it on (green). Your phone then jumps to the home screen; come back here to finish.</span>'
  ];
  var OTHER_STEPS = [
    'Tap your browser&rsquo;s <b>menu</b> <span aria-hidden="true">&#8942;</span> (top right).',
    'Tap <b>Install app</b> or <b>Add to Home screen</b>.',
    'Tap <b>Install</b> or <b>Add</b>.'
  ];
  var list = null, at = 0;
  function render() {
    steps.innerHTML = list.map(function (txt, k) {
      var st = k < at ? 'done' : k === at ? 'now' : 'later';
      return '<li class="tz-step tz-' + st + '"' + (st === 'now' ? ' aria-current="step"' : '') + '>' +
        '<span class="tz-mark" aria-hidden="true">' + (st === 'done' ? '&#10003;' : (k + 1)) + '</span>' +
        '<span class="tz-txt">' + txt + '</span>' +
        (st === 'now' ? '<button class="btn p tz-next" type="button">' + (k === list.length - 1 ? 'Done' : 'Done, next step') + '</button>' : '') +
        '</li>';
    }).join('') + (at >= list.length ? '<li class="tz-step tz-finish"><span class="tz-mark" aria-hidden="true">&#10003;</span><span class="tz-txt"><b>TruDaze is on your home screen.</b><br><span class="tz-small">Your phone puts it on the <b>last page</b> of your home screen. Can&rsquo;t find it? Swipe down from the middle of your home screen and type <b>TruDaze</b>.</span><br><span class="tz-small">To remove it later: press and hold the icon, then tap <b>Remove App</b> or <b>Uninstall</b>.</span></span></li>' : '');
    var nb = steps.querySelector('.tz-next');
    if (nb) { nb.addEventListener('click', function () { at++; render(); }); nb.focus({ preventScroll: true }); }
    var cur = steps.querySelector('.tz-now, .tz-finish');
    if (cur) cur.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function walk(s) { list = s; at = 0; help.hidden = false; render(); }
  var css = document.createElement('style');
  css.textContent = '#install-steps{list-style:none;padding:0}' +
    '.tz-step{display:grid;grid-template-columns:40px 1fr;gap:12px;align-items:start;padding:14px;border-radius:14px;margin:0 0 10px;border:3px solid transparent}' +
    '.tz-mark{width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:900;background:var(--line);color:var(--dim)}' +
    '.tz-now{background:var(--card);border-color:var(--accent);font-size:20px}.tz-now .tz-mark{background:var(--accent);color:var(--accent-fg)}' +
    '.tz-done{opacity:.6}.tz-done .tz-mark{background:var(--ok-bg);color:var(--ok)}' +
    '.tz-later{opacity:.35}.tz-finish{background:var(--ok-bg)}.tz-finish .tz-mark{background:var(--ok);color:#fff}' +
    '.tz-next{grid-column:2;margin-top:10px;justify-self:start}.tz-small{font-size:16px;color:var(--dim)}';
  document.head.appendChild(css);
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; btn.hidden = false; });
  window.addEventListener('appinstalled', function () { btn.hidden = true; help.hidden = true; });
  btn.addEventListener('click', function () {
    if (deferred) { deferred.prompt(); deferred.userChoice.then(function () { deferred = null; }); return; }
    walk(isIOS ? IOS_STEPS : OTHER_STEPS);
  });
  var close = document.getElementById('install-close');
  if (close) close.addEventListener('click', function () { help.hidden = true; });
  /* iPhone never fires the one-tap prompt, so the button shows right away there. Others wait a moment for it. */
  if (isIOS) btn.hidden = false; else setTimeout(function () { btn.hidden = false; }, 1500);
})();
