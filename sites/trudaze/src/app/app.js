/* TruDaze panel. One screen at a time; the top always says the day, the time, and where
   you are. Nothing is sent until "Yes, send it" is tapped. */
(function () {
  'use strict';
  var TZ = (Intl.DateTimeFormat().resolvedOptions().timeZone) || 'America/Chicago';
  var $ = function (id) { return document.getElementById(id); };
  var state = { data: null, person: null, ticket: null, lastSaid: '' };

  /* ---------- orientation: day, time, where ---------- */
  function tick() {
    var d = new Date();
    $('day').textContent = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    $('time').textContent = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  tick(); setInterval(tick, 30000);

  function show(name) {
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) screens[i].hidden = screens[i].id !== 's-' + name;
    var s = $('s-' + name);
    $('where').textContent = s.getAttribute('data-where') || 'TruDaze';
    var navs = document.querySelectorAll('.navbtn');
    for (var j = 0; j < navs.length; j++) {
      if (navs[j].getAttribute('data-go') === name) navs[j].setAttribute('aria-current', 'page'); else navs[j].removeAttribute('aria-current');
    }
    window.scrollTo(0, 0);
    var h = s.querySelector('h1'); if (h) h.focus({ preventScroll: true });
  }

  function note(text, bad) {
    var n = $('note');
    if (!text) { n.hidden = true; return; }
    n.textContent = text; n.className = 'note' + (bad ? ' bad' : ''); n.hidden = false;
  }

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var k in (attrs || {})) { if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }

  function post(path, body) {
    return fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-TruDaze': '1' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); });
  }

  /* ---------- notes coming back from sign-in ---------- */
  var NOTES = {
    connected: ['Connected. Your day is below.'],
    cancelled: ['Nothing was connected. You can try again any time.', true],
    expired: ['That took too long. Please try again.', true],
    failed: ['That did not work. Please try again.', true],
    'not-owner': ['That account is not set up for TruDaze yet.', true],
    'not-ready': ['TruDaze is not switched on yet. Nothing was connected.', true],
    'no-offline':['Almost: please connect that account once more and tap Allow.', true]
  };
  var params = new URLSearchParams(location.search);
  var pending = NOTES[params.get('note')];
  if (params.has('note')) history.replaceState(null, '', location.pathname);

  /* ---------- Today ---------- */
  function load() {
    return fetch('/api/today?tz=' + encodeURIComponent(TZ), { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        state.data = d;
        if (!d.signedIn) { $('nav').hidden = true; show('signin'); if (pending) note(pending[0], pending[1]); return; }
        $('nav').hidden = false;
        if (d.error) note(d.error, true);
        renderToday(d); renderAccounts(d);
        if (!d.accounts || !d.accounts.length) { show('settings'); note('Connect an account to see your day.'); return; }
        show('today');
        if (pending) note(pending[0], pending[1]);
      })
      .catch(function () { show('today'); note('No connection right now. Please try again in a minute.', true); });
  }

  function renderToday(d) {
    var list = $('people'); list.textContent = '';
    var fix = $('fix'); fix.textContent = '';
    (d.accounts || []).filter(function (a) { return !a.ok; }).forEach(function (a) {
      fix.appendChild(el('p', { class: 'note bad', text: (a.provider === 'microsoft' ? 'Your business email' : 'Your Gmail') + ' (' + a.email + ') needs to be connected again.' }));
      fix.appendChild(el('a', { class: 'btn s', href: '/api/auth/start?provider=' + a.provider + '&hint=' + encodeURIComponent(a.email), text: 'Connect it again' }));
    });
    var people = d.people || [];
    $('empty').hidden = people.length > 0;
    people.forEach(function (p) {
      var item = p.items[0];
      var more = p.items.length > 1 ? ' (and ' + (p.items.length - 1) + ' more)' : '';
      var btn = null;
      if (p.email && item.action !== 'Be there') {
        btn = el('button', { type: 'button', class: 'btn p', text: item.action });
        btn.addEventListener('click', function () { startSay(p); });
      }
      list.appendChild(el('li', { class: 'person' }, [
        el('p', { class: 'name', text: p.name }),
        el('p', { class: 'need', text: item.need + more }),
        el('p', { class: 'src', text: item.source }),
        btn || el('p', { class: 'src', text: 'Nothing to do but be there.' })
      ]));
    });
  }

  /* ---------- Say what you want done ---------- */
  function startSay(person) {
    state.person = person || null;
    $('for').hidden = !person;
    if (person) $('for').textContent = 'For: ' + person.name;
    $('said').value = '';
    note('');
    show('say');
  }

  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  var rec = null, listening = false;
  if (!Rec) { $('mic').hidden = true; $('micnote').hidden = false; }
  $('mic').addEventListener('click', function () {
    if (listening && rec) { rec.stop(); return; }
    try {
      rec = new Rec(); rec.lang = 'en-US'; rec.interimResults = true; rec.continuous = false;
      var base = $('said').value ? $('said').value.replace(/\s*$/, ' ') : '';
      rec.onresult = function (e) {
        var t = ''; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
        $('said').value = base + t;
      };
      rec.onend = function () { listening = false; $('mic').setAttribute('aria-pressed', 'false'); $('miclabel').textContent = 'Tap to talk'; };
      rec.onerror = function () { $('micnote').hidden = false; };
      rec.start(); listening = true;
      $('mic').setAttribute('aria-pressed', 'true'); $('miclabel').textContent = 'Listening. Tap to stop.';
    } catch (e) { $('mic').hidden = true; $('micnote').hidden = false; }
  });

  function makeDraft(personKey) {
    if (listening && rec) rec.stop();
    var text = $('said').value.trim();
    if (!text) { note('Say it or type it first.', true); return; }
    state.lastSaid = text;
    var btn = $('makedraft'); btn.disabled = true; btn.textContent = 'Making the draft…';
    post('/api/draft', { text: text, person: personKey || (state.person && state.person.key) || null, tz: TZ })
      .then(function (r) {
        btn.disabled = false; btn.textContent = 'Make the draft';
        if (r._status === 401) { load(); return; }
        if (r.error) { note(r.error, true); return; }
        if (r.ask && r.choices && r.choices.length) { askWho(r); return; }
        if (r.ask) { note(r.ask, true); return; }
        showPreview(r);
      })
      .catch(function () { btn.disabled = false; btn.textContent = 'Make the draft'; note('No connection right now. Nothing was sent.', true); });
  }
  $('makedraft').addEventListener('click', function () { makeDraft(); });

  function askWho(r) {
    $('whoq').textContent = r.ask;
    var box = $('choices'); box.textContent = '';
    r.choices.forEach(function (c) {
      var b = el('button', { type: 'button', class: 'btn s', text: c.name });
      b.addEventListener('click', function () {
        var p = (state.data.people || []).filter(function (x) { return x.key === c.key; })[0] || null;
        state.person = p;
        if (r.said) $('said').value = r.said;
        makeDraft(c.key);
      });
      box.appendChild(b);
    });
    note('');
    show('who');
  }

  function showPreview(r) {
    state.ticket = r.ticket;
    var p = r.preview;
    $('pv-to').textContent = p.to;
    $('pv-toemail').textContent = p.toEmail || '';
    $('pv-from').textContent = p.from;
    $('pv-aboutp').hidden = !p.about;
    $('pv-about').textContent = p.about || '';
    $('pv-body').textContent = p.body;
    note('');
    show('preview');
  }

  $('yes').addEventListener('click', function () {
    var b = $('yes'); if (!state.ticket) return;
    b.disabled = true; b.textContent = 'Sending…';
    post('/api/send', { ticket: state.ticket }).then(function (r) {
      b.disabled = false; b.textContent = 'Yes, send it';
      if (r.sent) { state.ticket = null; $('sentmsg').textContent = 'Sent to ' + $('pv-to').textContent + '.'; note(''); show('sent'); return; }
      note(r.error || 'It did not send. Nothing went out.', true);
    }).catch(function () { b.disabled = false; b.textContent = 'Yes, send it'; note('No connection right now. Nothing went out.', true); });
  });
  $('notyet').addEventListener('click', function () {
    state.ticket = null;
    show('today'); note('Nothing was sent. The draft is gone.');
  });

  /* ---------- Settings ---------- */
  function renderAccounts(d) {
    var ul = $('accounts'); ul.textContent = '';
    var accts = d.accounts || [];
    if (!accts.length) ul.appendChild(el('li', {}, [el('span', { text: 'No accounts connected yet.' })]));
    accts.forEach(function (a) {
      var b = el('button', { type: 'button', class: 'btn s', text: 'Disconnect this one' });
      b.addEventListener('click', function () {
        b.disabled = true;
        post('/api/disconnect', { id: a.id }).then(function () { return load(); }).then(function () { show('settings'); note('Disconnected. Its key is deleted.'); });
      });
      ul.appendChild(el('li', {}, [
        el('span', { class: 'who', text: (a.provider === 'microsoft' ? 'Microsoft 365: ' : 'Google: ') + a.email }),
        b
      ]));
    });
    $('add-ms').hidden = accts.some(function (a) { return a.provider === 'microsoft'; });
  }

  $('deleteall').addEventListener('click', function () {
    var b = $('deleteall'); b.disabled = true;
    post('/api/disconnect', { everything: true }).then(function (r) {
      b.disabled = false;
      if (r.deleted === 'everything') { $('nav').hidden = true; note(''); show('deleted'); return; }
      note(r.error || 'That did not work. Nothing was deleted. Please try again.', true);
    }).catch(function () { b.disabled = false; note('No connection right now. Nothing was deleted.', true); });
  });
  $('signout').addEventListener('click', function () {
    post('/api/signout').then(function () { $('nav').hidden = true; note('You are signed out on this phone.'); show('signin'); });
  });

  /* ---------- buttons that just change screen ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-go]') : null;
    if (!t) return;
    var go = t.getAttribute('data-go');
    note('');
    if (go === 'say') { startSay(null); return; }
    if (go === 'say-back') { show('say'); return; }
    if (go === 'today') { state.person = null; show('today'); return; }
    show(go);
  });

  load();
})();
