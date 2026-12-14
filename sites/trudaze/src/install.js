/* TruDaze: "Put TruDaze on your phone".
   History: GD, 2026-11-30, hid the button ("I can't have consumers going through this crap") and pointed people to
   /help#add. On 2026-12-13 he tried to add trudaze.com from iPhone Safari, could not find Share (iOS 26 hides it
   behind the small three-lines icon in the bottom bar) and the page offered no help: "Run user use cases, because
   this is not friendly to users." So the button is back, big, near the top, and on iPhone it opens a full-screen
   guide, one step per screen, with a big arrow at the spot to tap.

   Promises kept here: adding it asks for no permissions and nothing comes from an app store. The app keeps its
   setup and body marks only on the phone (GD, 2026-12-14: a backup of the marks, and the wording made true). Android Chrome uses its own one-tap install prompt when it offers one. */
(function () {
  var btns = [].slice.call(document.querySelectorAll('[data-install], #install'));
  if (!btns.length) return;
  var installed = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  /* An icon added before 2026-12-13 08:51 CST opens this page, not the app: take it straight in (GD, 2026-12-14). */
  if (installed) { btns.forEach(function (b) { b.hidden = true; }); try { location.replace('/app/'); } catch (e) { /* ignore */ } return; }

  var ua = navigator.userAgent || '';
  var isIPad = /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isIOS = /iPhone|iPod/.test(ua) || isIPad;
  var isAndroid = /Android/.test(ua);
  /* Chrome, Firefox, Edge, Opera, the Google app and in-app browsers on iPhone: send them to Safari. */
  var notSafari = isIOS && /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|Instagram|Line\/|Snapchat|DuckDuckGo/.test(ua);
  var deferred = null;

  if ('serviceWorker' in navigator) { try { navigator.serviceWorker.register('/sw.js'); } catch (e) {} }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; });
  window.addEventListener('appinstalled', function () { btns.forEach(function (b) { b.hidden = true; }); close(); });

  /* ---------- drawings ---------- */
  var LINES = '<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><path d="M8 12h24M8 20h24M8 28h16" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M27 24h6v3a2 2 0 1 1 0 4v3h-6" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linejoin="round"/></svg>';
  var SHARE = '<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><path d="M14 16h-4v18h20V16h-4" stroke="currentColor" stroke-width="3.5" fill="none" stroke-linejoin="round"/><path d="M20 24V5M13 11l7-7 7 7" stroke="currentColor" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var PLUS = '<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><rect x="6" y="6" width="28" height="28" rx="7" stroke="currentColor" stroke-width="3.5" fill="none"/><path d="M20 13v14M13 20h14" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>';
  var DOTS = '<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><circle cx="20" cy="9" r="4" fill="currentColor"/><circle cx="20" cy="20" r="4" fill="currentColor"/><circle cx="20" cy="31" r="4" fill="currentColor"/></svg>';
  function bar(ring) {
    return '<div class="tz-bar" aria-hidden="true"><span class="tz-ic' + (ring ? ' tz-ring' : '') + '">' + LINES + '</span><span class="tz-url">trudaze.com</span></div>';
  }
  function row(icon, word) { return '<div class="tz-row tz-ring" aria-hidden="true"><span class="tz-ic">' + icon + '</span><span>' + word + '</span></div>'; }
  function arrow(where) { return '<svg class="tz-arrow tz-to-' + where + '" viewBox="0 0 120 160" aria-hidden="true"><path d="M60 6v118" stroke="currentColor" stroke-width="16" stroke-linecap="round"/><path d="M20 98l40 50 40-50" stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>'; }

  /* ---------- the steps ---------- */
  var REMOVE = '<p class="tz-small"><b>Changed your mind?</b> Press and hold the TruDaze icon, then tap <b>Remove App</b>. Removing it deletes your body marks, so save a copy first (History, then Save a copy of my marks).</p>';
  var SAFE = '<p class="tz-small">Nothing from an app store. No permissions. Your marks stay on your phone only.</p>';
  var IOS = [
    { skip: true, say: 'Look at the <b>bottom</b> of your screen. Find the bar that says <b>trudaze.com</b>.', pic: bar(false), more: 'Is the bar small? Tap it once and it gets bigger.', arrow: 'bl' },
    { list1: 'Tap the <b>three lines</b> in the bottom bar', say: 'At the <b>left end</b> of that bar, tap the <b>three lines</b>.', pic: bar(true), more: 'It is the small icon right next to trudaze.com.', arrow: 'bl' },
    { list1: 'Tap <b>Share</b>', say: 'A menu opens. Tap <b>Share</b>.', pic: row(SHARE, 'Share'), more: 'Skip everything else in that menu.', arrow: 'bl' },
    { list1: 'Tap <b>Add to Home Screen</b>', say: 'Scroll down. Tap <b>Add to Home Screen</b>.', pic: row(PLUS, 'Add to Home Screen'), more: 'Don&rsquo;t see it? Tap <b>More</b> first.', arrow: 'bl' },
    { list1: 'Tap <b>Add</b> (top right)', say: 'Tap <b>Add</b>, at the <b>top right</b>.', pic: '<div class="tz-top" aria-hidden="true"><span>Cancel</span><span class="tz-ring tz-add">Add</span></div>', more: 'If you see <b>Open as Web App</b>, leave it on.', arrow: 'tr' },
    { say: '<b>Your turn.</b> Tap in order:', list: true, arrow: 'bl' }
  ];
  var IPAD = [
    { say: 'At the <b>top right</b> of Safari, tap <b>Share</b>.', pic: row(SHARE, 'Share'), more: 'A square with an arrow pointing up.', arrow: 'tr' },
    { say: 'Tap <b>Add to Home Screen</b>.', pic: row(PLUS, 'Add to Home Screen'), more: 'Don&rsquo;t see it? Scroll down, or tap <b>More</b>.', arrow: 'tr' },
    { say: 'Tap <b>Add</b>, at the <b>top right</b>.', pic: '<div class="tz-top" aria-hidden="true"><span>Cancel</span><span class="tz-ring tz-add">Add</span></div>', more: '', arrow: 'tr' },
    { say: '<b>Your turn.</b> Tap in order:', list: true, arrow: 'tr' }
  ];
  var ANDROID = [
    { say: 'At the <b>top right</b>, tap the <b>three dots</b>.', pic: row(DOTS, 'Menu'), more: 'Samsung phone? The menu is at the bottom right.', arrow: 'tr' },
    { say: 'Tap <b>Add to Home screen</b> or <b>Install app</b>.', pic: row(PLUS, 'Add to Home screen'), more: '', arrow: 'tr' },
    { say: 'Tap <b>Install</b> or <b>Add</b>.', pic: '', more: '', arrow: '' },
    { say: '<b>Your turn.</b> Tap in order:', list: true, arrow: 'tr' }
  ];
  function short(s) { return s.list1 || s.say; }

  /* ---------- the full-screen guide ---------- */
  var css = document.createElement('style');
  css.textContent =
    '#tz-guide{position:fixed;inset:0;z-index:9999;background:var(--bg,#f4f6f9);color:var(--fg,#16181d);overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;font-family:Inter,system-ui,-apple-system,sans-serif}' +
    '#tz-guide *{box-sizing:border-box}' +
    '.tz-in{max-width:560px;margin:0 auto;padding:16px 18px 200px;min-height:100%;display:flex;flex-direction:column;gap:16px}' +
    '.tz-head{display:flex;justify-content:space-between;align-items:center;gap:10px}' +
    '.tz-count{font-size:22px;font-weight:900;color:var(--accent,#1d4f91)}' +
    '.tz-close,.tz-hbtn{min-height:56px;min-width:56px;padding:0 18px;border-radius:16px;border:3px solid var(--line,#e1e5eb);background:var(--card,#fff);color:var(--fg,#16181d);font:800 20px Inter,system-ui,sans-serif;cursor:pointer}' +
    '.tz-say{font-size:30px;line-height:1.3;font-weight:600;margin:0;overflow-wrap:anywhere}' +
    '.tz-say b{font-weight:900;color:var(--accent,#1d4f91)}' +
    '.tz-small{font-size:20px;line-height:1.45;margin:0;color:var(--fg,#16181d)}' +
    '.tz-pic{display:flex;justify-content:center;padding:8px 0}' +
    '.tz-bar{display:flex;align-items:center;gap:12px;background:var(--card,#fff);border:2px solid var(--line,#e1e5eb);border-radius:999px;padding:10px 22px 10px 12px;font-size:24px;font-weight:700;max-width:100%;box-shadow:0 4px 18px rgba(0,0,0,.12)}' +
    '.tz-url{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.tz-ic{display:inline-flex;color:var(--fg,#16181d);border-radius:50%;padding:6px;flex:0 0 auto}' +
    '.tz-row{display:flex;align-items:center;gap:14px;background:var(--card,#fff);border-radius:18px;padding:14px 20px;font-size:26px;font-weight:800;max-width:100%;overflow-wrap:anywhere}' +
    '.tz-top{display:flex;justify-content:space-between;align-items:center;width:100%;max-width:340px;background:var(--card,#fff);border-radius:18px;padding:12px 16px;font-size:24px;font-weight:700;color:var(--dim,#4b515c)}' +
    '.tz-add{color:var(--accent,#1d4f91);font-weight:900;padding:4px 14px;border-radius:12px}' +
    '.tz-ring{outline:6px solid #e8590c;outline-offset:4px}' +
    '.tz-nav{display:flex;gap:12px;flex-wrap:wrap}' +
    '.tz-nav .btn{flex:1 1 140px;min-height:64px;font-size:22px}' +
    '.tz-list{margin:0;padding:0;list-style:none;display:grid;gap:10px;counter-reset:s}' +
    '.tz-list li{counter-increment:s;display:grid;grid-template-columns:44px 1fr;gap:12px;align-items:center;font-size:24px;line-height:1.3;font-weight:600;background:var(--card,#fff);border-radius:14px;padding:12px}' +
    '.tz-list b{font-weight:900;color:var(--accent,#1d4f91)}' +
    '.tz-list li::before{content:counter(s);width:44px;height:44px;border-radius:50%;background:var(--accent,#1d4f91);color:var(--accent-fg,#fff);display:flex;align-items:center;justify-content:center;font-weight:900}' +
    '.tz-arrow{position:fixed;width:110px;height:146px;color:#e8590c;pointer-events:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}' +
    '.tz-to-bl{left:max(14px,calc(10vw - 30px));bottom:calc(10px + env(safe-area-inset-bottom,0px));transform:rotate(18deg)}' +
    '.tz-to-tr{right:8px;top:4px;transform:rotate(198deg)}' +
    '.tz-pad-tr{padding-top:130px}' +
    '.tz-link{font-size:26px;font-weight:900;text-align:center;background:var(--card,#fff);border-radius:16px;padding:14px;overflow-wrap:anywhere}' +
    '.tz-after{margin-top:150px;display:grid;gap:12px}' +
    '.tz-copied{font-size:22px;font-weight:800;color:var(--ok,#2f6b3a);margin:0}.tz-copied:empty{display:none}' +
    '@media (max-height:500px),(max-width:300px){.tz-in,.tz-pad-tr{padding:12px 12px 24px}.tz-arrow{position:static;order:99;width:72px;height:96px;flex:0 0 auto}.tz-to-bl{align-self:flex-start}.tz-to-tr{order:-1;align-self:flex-end}.tz-say{font-size:26px}.tz-after{margin-top:12px}.tz-head{flex-wrap:wrap}}';
  document.head.appendChild(css);

  var guide = null, steps = null, at = 0, opener = null, prevOverflow = '';
  function close() {
    if (!guide) return;
    guide.remove(); guide = null;
    document.documentElement.style.overflow = prevOverflow;
    if (opener) opener.focus({ preventScroll: true });
  }
  function shell() {
    if (guide) close();
    prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    guide = document.createElement('div');
    guide.id = 'tz-guide';
    guide.setAttribute('role', 'dialog');
    guide.setAttribute('aria-modal', 'true');
    guide.setAttribute('aria-label', 'Put TruDaze on your phone');
    document.body.appendChild(guide);
    guide.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  }
  function open(list) { shell(); steps = list; at = 0; render(); }
  function head(label, left, right) {
    return '<div class="tz-head">' + (left || '<span class="tz-count">' + label + '</span>') + '<button class="tz-close" type="button">' + (right || 'Close &#10005;') + '</button></div>';
  }
  function render() {
    var s = steps[at], last = at === steps.length - 1;
    var html = '<div class="tz-in' + (s.arrow === 'tr' ? ' tz-pad-tr' : '') + '">' + (last ? head('', '<button class="tz-hbtn tz-back" type="button">&#8592; Back</button>', 'I&rsquo;m done') : head('Step ' + (at + 1) + ' of ' + (steps.length - 1)));
    html += '<p class="tz-say" tabindex="-1">' + s.say + '</p>';
    if (s.list) {
      html += '<ol class="tz-list">' + steps.slice(0, -1).filter(function (x) { return !x.skip; }).map(function (x) { return '<li><span>' + short(x) + '</span></li>'; }).join('') + '</ol>';
    } else {
      if (s.pic) html += '<div class="tz-pic">' + s.pic + '</div>';
      if (s.more) html += '<p class="tz-small">' + s.more + '</p>';
    }
    if (!last) html += '<div class="tz-nav">' + (at > 0 ? '<button class="btn s tz-back" type="button">Back</button>' : '') + '<button class="btn p tz-next" type="button">Next</button></div>';
    html += (s.list ? '<div class="tz-after">' + SAFE + REMOVE + '</div>' : '') + (s.arrow ? arrow(s.arrow) : '') + '</div>';
    guide.innerHTML = html;
    wire();
  }
  function wire() {
    guide.scrollTop = 0;
    [].forEach.call(guide.querySelectorAll('.tz-close'), function (b) { b.addEventListener('click', close); });
    var n = guide.querySelector('.tz-next'); if (n) n.addEventListener('click', function () { at++; render(); });
    var b = guide.querySelector('.tz-back'); if (b) b.addEventListener('click', function () { at--; render(); });
    var say = guide.querySelector('.tz-say'); if (say) say.focus({ preventScroll: true });
  }
  function openInSafari() {
    shell();
    var url = 'https://trudaze.com/';
    guide.innerHTML = '<div class="tz-in">' + head('iPhone') +
      '<p class="tz-say" tabindex="-1">Only <b>Safari</b> can put TruDaze on an iPhone. Open this page in Safari.</p>' +
      '<button class="btn p tz-copy" type="button" style="min-height:72px;font-size:26px">Copy link</button>' +
      '<p class="tz-copied" role="status" aria-live="polite"></p>' +
      '<ol class="tz-list"><li><span>Tap <b>Copy link</b> above.</span></li><li><span>Open <b>Safari</b>, the blue compass on your home screen.</span></li><li><span>Tap the address bar, then <b>Paste and Go</b>.</span></li><li><span>Tap <b>Put TruDaze on your phone</b> there.</span></li></ol>' +
      '<p class="tz-small">Or type this in Safari:</p><p class="tz-link">trudaze.com</p>' +
      '<div class="tz-nav"><button class="btn s tz-close" type="button">Close</button></div></div>';
    wire();
    guide.querySelector('.tz-copy').addEventListener('click', function () {
      var out = guide.querySelector('.tz-copied');
      function ok() { out.textContent = 'Copied. Now open Safari and paste it.'; }
      function fallback() {
        var t = document.createElement('textarea'); t.value = url; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
        document.body.appendChild(t); t.select(); t.setSelectionRange(0, url.length);
        var done = false; try { done = document.execCommand('copy'); } catch (e) {}
        t.remove();
        if (done) ok(); else out.textContent = 'Please type trudaze.com in Safari.';
      }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, fallback); else fallback();
    });
  }
  function onDesktop() {
    shell();
    guide.innerHTML = '<div class="tz-in">' + head('On your phone') +
      '<p class="tz-say" tabindex="-1">Do this <b>on your phone</b>.</p>' +
      '<ol class="tz-list"><li><span>On your phone, open the web browser.</span></li><li><span>Go to this address:</span></li></ol>' +
      '<p class="tz-link">trudaze.com</p>' +
      '<p class="tz-small">Then tap the big <b>Put TruDaze on your phone</b> button there. It shows you each step.</p>' + SAFE +
      '<div class="tz-nav"><button class="btn p tz-close" type="button">Got it</button></div></div>';
    wire();
  }

  btns.forEach(function (btn) {
    btn.hidden = false;
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      opener = btn;
      if (deferred) { var d = deferred; deferred = null; d.prompt(); if (d.userChoice) d.userChoice.then(function () {}, function () {}); return; }
      if (notSafari) return openInSafari();
      if (isIPad) return open(IPAD);
      if (isIOS) return open(IOS);
      if (isAndroid) return open(ANDROID);
      onDesktop();
    });
  });
  window.TruDazeGuide = { open: function () { btns[0].click(); }, close: close };
})();
