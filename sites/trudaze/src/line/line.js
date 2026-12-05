/* The private line page (served by api/line-page.js). The link token is read from this page's own address and
   sent only to our own /api/line. An unsent draft is kept in this browser so nothing typed is lost. */
(function () {
  var side = document.body.getAttribute('data-side');
  var other = document.body.getAttribute('data-other');
  var token = location.pathname.split('/').filter(Boolean).pop() || '';
  var FAIL = "That didn't go through. Please try again in a moment.";
  var $ = function (id) { return document.getElementById(id); };

  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k) || ''; if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { return ''; }
  }

  function call(payload) {
    payload.t = token;
    return fetch('/api/line', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-TruDaze': '1' }, body: JSON.stringify(payload), credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); });
  }

  function when(iso) {
    try { return new Date(iso).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; }
  }

  function item(n, who) {
    var d = document.createElement('article');
    d.className = 'note' + (who === 'You' ? ' mine' : '');
    var h = document.createElement('p'); h.className = 'meta'; h.textContent = (who ? who + ' · ' : '') + when(n.at);
    var b = document.createElement('p'); b.className = 'body'; b.textContent = n.body;
    d.appendChild(h); d.appendChild(b);
    return d;
  }

  function draw(notes) {
    var v = $('v-list'), l = $('l-list');
    v.textContent = ''; l.textContent = '';
    var vision = notes.filter(function (n) { return n.kind === 'vision'; }).reverse();
    var line = notes.filter(function (n) { return n.kind === 'note'; });
    if (!vision.length) v.appendChild(empty(side === 'friend' ? "Nothing here yet. There's no rush." : 'Nothing here yet.'));
    vision.forEach(function (n) { v.appendChild(item(n, '')); });
    if (!line.length) l.appendChild(empty('No notes yet.'));
    line.forEach(function (n) { l.appendChild(item(n, n.author === side ? 'You' : other)); });
  }

  function empty(text) { var p = document.createElement('p'); p.className = 'empty'; p.textContent = text; return p; }

  function keepDraft(boxId) {
    var box = $(boxId); if (!box) return;
    var k = 'trudaze-line-draft-' + side + '-' + boxId;
    box.value = store(k);
    box.addEventListener('input', function () { store(k, box.value); });
    return k;
  }

  function wire(boxId, btnId, msgId, kind, done) {
    var box = $(boxId), btn = $(btnId), msg = $(msgId); if (!box) return;
    var k = keepDraft(boxId);
    btn.addEventListener('click', function () {
      var text = box.value.trim(); if (!text) { box.focus(); return; }
      btn.disabled = true; msg.textContent = '';
      call({ action: 'add', kind: kind, body: text }).then(function (r) {
        box.value = ''; store(k, ''); draw(r.notes); msg.textContent = done;
      }).catch(function () { msg.textContent = FAIL; }).then(function () { btn.disabled = false; });
    });
  }

  $('v-list').appendChild(empty('Opening…'));
  call({ action: 'read' }).then(function (r) { draw(r.notes); }).catch(function () { $('v-list').textContent = ''; $('v-list').appendChild(empty(FAIL)); });

  if (side === 'friend') wire('v-box', 'v-save', 'v-msg', 'vision', 'Saved. Only you and Greg can see it.');
  wire('l-box', 'l-send', 'l-msg', 'note', side === 'friend' ? 'Sent. Greg will see it on his side.' : 'Sent. ' + other + ' will see it on his link.');

  if ($('e-ask')) {
    $('e-ask').addEventListener('click', function () { $('e-confirm').hidden = false; $('e-ask').hidden = true; });
    $('e-no').addEventListener('click', function () { $('e-confirm').hidden = true; $('e-ask').hidden = false; });
    $('e-yes').addEventListener('click', function () {
      $('e-yes').disabled = true;
      call({ action: 'erase' }).then(function (r) {
        draw(r.notes); ['v-box', 'l-box'].forEach(function (id) { $(id).value = ''; store('trudaze-line-draft-' + side + '-' + id, ''); });
        $('e-confirm').hidden = true; $('e-ask').hidden = false;
        $('e-msg').textContent = 'Everything is erased. The page is empty and still yours.';
      }).catch(function () { $('e-msg').textContent = FAIL; }).then(function () { $('e-yes').disabled = false; });
    });
  }
})();
