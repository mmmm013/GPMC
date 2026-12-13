/* TruDaze home-screen app. The first time: setup, one question per screen. After that: the
   Today screen. Big type, nothing moves or flashes, nothing to hunt for.
   Talks to exactly four places (tests/app.test.mjs checks this list):
     /api/today   his own calendar and mail, only when he is signed in as the owner
     /api/local   the Town of Normal's public events
     Open-Meteo   the weather, and finding a typed town */
(function () {
  'use strict';
  var T = window.TDZ;
  var $ = function (id) { return document.getElementById(id); };
  var TZ = (Intl.DateTimeFormat().resolvedOptions().timeZone) || 'America/Chicago';
  var store = window.localStorage;
  var setup = T.loadSetup(store);
  var server = null;     /* last answer from /api/today */
  var loadedAt = 0;

  /* ---------- small helpers ---------- */
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var k in (attrs || {})) { if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  function getJson(url) {
    return fetch(url, { credentials: url.charAt(0) === '/' ? 'same-origin' : 'omit', referrerPolicy: 'no-referrer' })
      .then(function (r) { if (!r.ok && r.status !== 500) throw new Error(String(r.status)); return r.json(); });
  }
  function post(path, body) {
    return fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-TruDaze': '1' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }); });
  }
  function note(text, bad) {
    var n = $('note');
    if (!text) { n.hidden = true; return; }
    n.textContent = text; n.className = 'note' + (bad ? ' bad' : ''); n.hidden = false;
  }
  function save() { T.saveSetup(store, setup); }

  function show(name) {
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) screens[i].hidden = screens[i].id !== 's-' + name;
    current = name;
    if (name === 'step1') $('name').value = setup.name;
    if (name === 'step2') $('town-now').textContent = setup.town.label;
    if (name === 'step3' || name === 'step4') renderConnect();
    if (name === 'step5') $('set-title').textContent = setup.name ? 'You’re set, ' + setup.name + '.' : 'You’re set.';
    if (name === 'today') renderToday();
    if (name === 'settings') renderSettings();
    window.scrollTo(0, 0);
    var h = document.querySelector('#s-' + name + ' h1'); if (h) h.focus({ preventScroll: true });
  }
  var current = '';

  /* ---------- clock and greeting ---------- */
  function tick() {
    var d = new Date();
    $('clock').textContent = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    $('hello').textContent = T.hello(d.getHours(), setup.name);
    $('date').textContent = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  }

  /* ---------- notes coming back from Microsoft sign-in ---------- */
  var NOTES = {
    connected: ['Connected.'],
    cancelled: ['Nothing was connected. You can try again any time.', true],
    expired: ['That took too long. Please try again.', true],
    failed: ['That did not work. Please try again.', true],
    'not-owner': ['That account is not set up for TruDaze.', true],
    'not-ready': ['Not switched on yet. Nothing for you to do.', true],
    'no-offline': ['Almost: please connect once more and tap Accept.', true]
  };
  var params = new URLSearchParams(location.search);
  var pending = NOTES[params.get('note')] || null;
  var justConnected = params.get('note') === 'connected';
  if (params.has('note')) history.replaceState(null, '', location.pathname);

  /* ---------- the server: signed in? connected? ---------- */
  function msAccount() {
    return server && server.signedIn && (server.accounts || []).filter(function (a) { return a.provider === 'microsoft'; })[0] || null;
  }
  function ready() { return !!(server && server.ready && server.ready.microsoft); }

  function loadServer() {
    return getJson('/api/today?tz=' + encodeURIComponent(TZ))
      .then(function (d) { server = d; loadedAt = Date.now(); })
      .catch(function () { server = server || { signedIn: false, offline: true }; });
  }

  function connectLink(label) {
    var a = el('a', { class: 'btn p big', href: '/api/auth/start?provider=microsoft', text: label });
    a.addEventListener('click', function () {
      /* Carry on at the next setup step when Microsoft sends him back. */
      if (current === 'step3') T.setResume(store, 4);
      else if (current === 'step4') T.setResume(store, 5);
      else T.setResume(store, 0);
    });
    return a;
  }

  /* Step 3 and step 4: connect, or skip. */
  function renderConnect() {
    var what = current === 'step3' ? 'calendar' : 'email';
    var box = document.querySelector('#s-' + current + ' .connect');
    box.textContent = '';
    var acct = msAccount();
    var next = current === 'step3' ? 'step4' : 'step5';
    if (acct && acct.ok) {
      box.appendChild(el('p', { class: 'good', text: what === 'calendar' ? 'Your Outlook calendar is connected.' : 'Your Outlook email is connected. The same sign-in covers your calendar and your email.' }));
      setup[what] = 'connected'; save();
      var n = el('button', { type: 'button', class: 'btn p big', text: 'Next' });
      n.addEventListener('click', function () { show(next); });
      box.appendChild(n);
      return;
    }
    if (ready()) {
      box.appendChild(connectLink(what === 'calendar' ? 'Connect Outlook calendar' : 'Connect Outlook email'));
    } else {
      box.appendChild(el('p', { class: 'card calm', text: 'This is not switched on yet. There is nothing for you to do. Tap Skip for now, and it will show up on your Today screen once it is on.' }));
    }
    var skip = el('button', { type: 'button', class: 'btn s big', text: 'Skip for now' });
    skip.addEventListener('click', function () { setup[what] = 'skipped'; save(); note(''); show(next); });
    box.appendChild(skip);
  }

  /* ---------- setup steps ---------- */
  $('name-next').addEventListener('click', function () {
    setup.name = $('name').value.trim().slice(0, 40); save(); show('step2');
  });
  $('name').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('name-next').click(); });

  function setTown(t) {
    setup.town = t; save();
    $('town-now').textContent = t.label;
    $('town-choices').textContent = '';
    weather = null; try { store.removeItem('tdz-weather'); } catch (e) { /* ignore */ }
  }

  $('town-here').addEventListener('click', function () {
    if (!navigator.geolocation) { note('This phone cannot share where you are. ' + setup.town.label + ' is still set.', true); return; }
    var b = $('town-here'); b.disabled = true; b.textContent = 'Finding where you are…';
    navigator.geolocation.getCurrentPosition(function (pos) {
      b.disabled = false; b.textContent = 'Use where I am';
      setTown(T.townFromPosition(pos.coords.latitude, pos.coords.longitude));
      note('Got it. The weather is for where you are now.');
    }, function () {
      b.disabled = false; b.textContent = 'Use where I am';
      note('Your phone did not share where you are. ' + setup.town.label + ' is still set.', true);
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
  });

  function findTown() {
    var words = $('town-words').value.trim();
    var box = $('town-choices'); box.textContent = '';
    if (!words) { note('Type a town first.', true); return; }
    note('');
    getJson(T.geocodeUrl(words)).then(function (j) {
      var list = (j && j.results) || [];
      if (!list.length) { note('No town by that name was found. Please try again.', true); return; }
      box.appendChild(el('p', { class: 'label', text: 'Tap your town:' }));
      list.forEach(function (p) {
        var t = T.townFromPlace(p);
        var b = el('button', { type: 'button', class: 'btn s', text: t.label });
        b.addEventListener('click', function () { setTown(t); note('Got it. The weather is for ' + t.label + '.'); });
        box.appendChild(b);
      });
    }).catch(function () { note('No connection right now. ' + setup.town.label + ' is still set.', true); });
  }
  $('town-find').addEventListener('click', findTown);
  $('town-words').addEventListener('keydown', function (e) { if (e.key === 'Enter') findTown(); });

  $('finish').addEventListener('click', function () {
    setup.done = true; save(); note(''); show('today'); refresh();
  });
  $('again').addEventListener('click', function () { note(''); show('step1'); });

  /* ---------- Today: weather ---------- */
  var weather = null;
  try { weather = JSON.parse(store.getItem('tdz-weather') || 'null'); } catch (e) { weather = null; }

  function loadWeather() {
    var town = setup.town;
    return getJson(T.forecastUrl(town)).then(function (j) {
      var w = T.readWeather(j);
      if (!w) throw new Error('no weather');
      weather = { w: w, at: Date.now(), town: town.label };
      try { store.setItem('tdz-weather', JSON.stringify(weather)); } catch (e) { /* ignore */ }
      weatherFailed = false;
    }).catch(function () { weatherFailed = true; });
  }
  var weatherFailed = false;

  function renderWeather() {
    $('w-town').textContent = setup.town.label === 'Where you are' ? 'Weather where you are' : 'Weather in ' + setup.town.label;
    var have = weather && weather.w && weather.town === setup.town.label;
    $('w-body').hidden = !have;
    $('w-wait').hidden = !!have;
    if (!have) { $('w-wait').textContent = weatherFailed ? 'The weather could not be reached just now. It will try again next time you open TruDaze.' : 'Getting the weather…'; return; }
    var w = weather.w;
    $('w-temp').textContent = w.now + '°';
    $('w-word').textContent = w.word;
    $('w-hilo').textContent = 'High ' + w.today.high + '°   Low ' + w.today.low + '°';
    var rain = w.today.rain;
    $('w-rain').hidden = !(rain >= 30);
    $('w-rain').textContent = 'Chance of rain or snow: ' + rain + '%';
    var strip = $('w-strip'); strip.textContent = '';
    w.next.forEach(function (d) {
      strip.appendChild(el('li', {}, [
        el('span', { class: 'd', text: T.dayName(d.date) }),
        el('span', { class: 'w', text: d.word }),
        el('span', { class: 'h', text: d.high + '°' }),
        el('span', { class: 'l', text: 'low ' + d.low + '°' })
      ]));
    });
    var at = new Date(weather.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    $('w-when').textContent = (weatherFailed ? 'From ' + at + '. No connection right now.' : 'Updated ' + at + '.') + ' Weather by Open-Meteo.';
  }

  /* ---------- Today: calendar and mail ---------- */
  function connectCard(what) {
    var acct = msAccount();
    var box = el('div', { class: 'card calm' });
    if (acct && !acct.ok) {
      box.appendChild(el('p', { class: 'cardtitle', text: 'Your Outlook needs to be connected again.' }));
      var again = connectLink('Connect it again'); again.setAttribute('href', '/api/auth/start?provider=microsoft&hint=' + encodeURIComponent(acct.email));
      box.appendChild(again);
      return box;
    }
    box.appendChild(el('p', { class: 'cardtitle', text: what === 'calendar' ? 'Connect your calendar' : 'Connect your email' }));
    if (server && server.offline) {
      box.appendChild(el('p', { text: 'No connection right now. It will try again next time you open TruDaze.' }));
    } else if (ready()) {
      box.appendChild(el('p', { text: what === 'calendar' ? 'Your Outlook calendar will show here.' : 'People waiting to hear from you will show here.' }));
      box.appendChild(connectLink(what === 'calendar' ? 'Connect Outlook calendar' : 'Connect Outlook email'));
    } else {
      box.appendChild(el('p', { text: what === 'calendar' ? 'Your calendar will show here once it is switched on. There is nothing for you to do.' : 'Your email will show here once it is switched on. There is nothing for you to do.' }));
    }
    return box;
  }

  function renderCalendar() {
    var box = $('cal'); box.textContent = '';
    var acct = msAccount();
    if (!acct || !acct.ok) { box.appendChild(connectCard('calendar')); return; }
    var events = server.events || [];
    if (!events.length) { box.appendChild(el('p', { class: 'card empty', text: 'Nothing on your calendar today.' })); return; }
    var ol = el('ol', { class: 'list' });
    events.forEach(function (e) {
      ol.appendChild(el('li', { class: 'item' }, [
        el('p', { class: 'when', text: e.time }),
        el('p', { class: 'what', text: e.title }),
        e.where ? el('p', { class: 'where', text: e.where }) : null
      ]));
    });
    box.appendChild(ol);
  }

  function renderNeeds() {
    var box = $('needs'); box.textContent = '';
    var acct = msAccount();
    if (!acct || !acct.ok) { box.appendChild(connectCard('email')); return; }
    var needs = server.needs || [];
    if (!needs.length) { box.appendChild(el('p', { class: 'card empty', text: 'No one is waiting on you right now.' })); return; }
    var ol = el('ol', { class: 'list' });
    needs.forEach(function (p) {
      ol.appendChild(el('li', { class: 'item' }, [
        el('p', { class: 'what', text: p.name }),
        el('p', { class: 'need', text: p.need + (p.more > 0 ? ' (and ' + p.more + ' more)' : '') }),
        el('p', { class: 'where', text: p.source })
      ]));
    });
    box.appendChild(ol);
  }

  /* ---------- Today: Bloomington-Normal this week ---------- */
  var local = null;
  function loadLocal() {
    if (!T.nearNormal(setup.town)) { local = null; return Promise.resolve(); }
    return getJson('/api/local').then(function (j) { local = j; }).catch(function () { local = null; });
  }
  function renderLocal() {
    var events = local && local.events || [];
    var show = T.nearNormal(setup.town) && events.length > 0;
    $('local-box').hidden = !show;
    if (!show) return;
    var ol = $('local'); ol.textContent = '';
    events.forEach(function (e) {
      ol.appendChild(el('li', { class: 'item' }, [
        el('p', { class: 'when', text: e.day + ', ' + e.time }),
        el('p', { class: 'what', text: e.title }),
        e.where ? el('p', { class: 'where', text: e.where }) : null
      ]));
    });
    $('local-src').textContent = 'From ' + (local.source || 'the Town of Normal’s public calendar') + '.';
  }

  function renderToday() {
    tick(); renderWeather(); renderCalendar(); renderNeeds(); renderLocal();
  }

  function refresh() {
    return Promise.all([loadServer(), loadWeather(), loadLocal()]).then(function () {
      if (current === 'today') renderToday();
      if (current === 'step3' || current === 'step4') renderConnect();
      if (current === 'settings') renderSettings();
    });
  }

  /* ---------- Settings ---------- */
  function renderSettings() {
    var ul = $('accounts'); ul.textContent = '';
    var acct = msAccount();
    if (!acct) {
      ul.appendChild(el('li', {}, [el('span', { text: 'No accounts connected.' })]));
      if (ready()) ul.appendChild(el('li', {}, [connectLink('Connect Outlook')]));
    } else {
      ul.appendChild(el('li', {}, [el('span', { class: 'who', text: 'Outlook: ' + acct.email })]));
    }
    $('ask-delete').hidden = !acct;
    $('signout').hidden = !(server && server.signedIn);
  }
  $('ask-delete').addEventListener('click', function () { note(''); show('confirm'); });
  $('deleteall').addEventListener('click', function () {
    var b = $('deleteall'); b.disabled = true;
    post('/api/disconnect', { everything: true }).then(function (r) {
      b.disabled = false;
      if (r.deleted === 'everything') {
        setup.calendar = ''; setup.email = ''; save();
        return loadServer().then(function () { show('today'); note('Everything is deleted. Outlook is disconnected.'); });
      }
      note(r.error || 'That did not work. Nothing was deleted. Please try again.', true);
    }).catch(function () { b.disabled = false; note('No connection right now. Nothing was deleted.', true); });
  });
  $('signout').addEventListener('click', function () {
    post('/api/signout').then(loadServer).then(function () { show('today'); note('You are signed out on this phone.'); });
  });

  /* ---------- buttons that just change screen ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-go]') : null;
    if (!t) return;
    note('');
    show(t.getAttribute('data-go'));
  });

  /* Opening the app again later: fresh data, quietly. */
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && Date.now() - loadedAt > 10 * 60e3) refresh();
  });
  setInterval(tick, 30000);

  /* ---------- start ---------- */
  var resume = T.takeResume(store);
  tick();
  show(T.firstScreen(setup, resume));
  if (pending) note(pending[0], pending[1]);
  refresh().then(function () {
    if (justConnected && msAccount()) { setup.calendar = 'connected'; setup.email = 'connected'; save(); }
  });
})();
