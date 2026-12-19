/* TruDaze home-screen app. The first time: setup, one question per screen. After that: the
   Today screen. Big type, nothing moves or flashes, nothing to hunt for.
   Talks to exactly these places (tests/app.test.mjs checks this list):
     /api/today   that person's own calendar and mail, only for the session on their own phone
     /api/local   town events, from the public calendars of the towns that share one (all at once; nothing about him goes with it)
     /api/mycal   today's events from the calendar link he added (the link is kept on this phone; the server keeps nothing)
     Open-Meteo   the weather, and finding a typed town
   The body marks (Body today, Mark where, History, the doctor page) never leave the phone. */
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

  /* Each screen is a step in the phone's own history, so Android's Back button and a browser's Back stay inside
     TruDaze (GD, 2026-12-14, Round 1). */
  function show(name, fromHistory) {
    /* The lock is always on (GD, 2026-12-15): once set up, nothing opens until a face or fingerprint is set. */
    if (setup.done && !lockId() && name !== 'mustlock') { mustLockNext = name; name = 'mustlock'; }
    if (name !== 'body' && name !== 'own-remove') markDay = null;
    if (window.speechSynthesis && speaking) { window.speechSynthesis.cancel(); speaking = false; $('read-day').textContent = 'Read my day to me'; }
    if (!fromHistory) {
      try { if (current) history.pushState({ s: name }, '', location.pathname); else history.replaceState({ s: name }, '', location.pathname); } catch (e) { /* ignore */ }
    }
    var backs = document.querySelectorAll('.backday');
    for (var j = 0; j < backs.length; j++) backs[j].hidden = !setup.done;
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) screens[i].hidden = screens[i].id !== 's-' + name;
    current = name;
    if (name === 'step1') renderSetupLock();
    if (name === 'step2') $('name').value = setup.name;
    if (name === 'step3') $('town-now').textContent = setup.townSet ? setup.town.label : 'Not picked yet';
    if (name === 'step4') renderConnect();
    if (name === 'step5') $('set-lede').textContent = setLede();
    if (name === 'step5') $('set-title').textContent = setup.name ? 'You’re set, ' + setup.name + '.' : 'You’re set.';
    if (name === 'step5') privacyOnce();
    if (name === 'today') renderToday();
    if (name === 'settings') renderSettings();
    if (name === 'body') renderBody();
    if (name === 'mustlock') renderMustLock();
    if (name === 'history') renderHistory();
    if (name === 'doctor') renderDoctor();
    if (name === 'meds') renderMeds();
    if (name === 'bills') renderBills();
    if (name === 'phonehelp') renderHelp();
    if (name === 'share') $('share-words').textContent = SHARE_WORDS;
    if (name !== 'lock' && name !== 'mustlock' && name !== 'needkey') appsLeaving(name);
    if (name === 'needkey') renderNeedKey();
    if (name === 'mycal') renderMyCal();
    if (name === 'apps') renderApps();
    if (name === 'apps-done') renderAppsDone();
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
      if (current === 'step4') T.setResume(store, 5);
      else T.setResume(store, 0);
    });
    return a;
  }

  /* ---------- One approval (GD, 2026-12-14, Round 3): he ticks what TruDaze may use, taps once ----------
     "We access processes, not data." Only what is ticked is used; it can be changed any time in Settings. */
  var ALLOW = [
    { id: 'events', title: 'Town events', why: '' },
    { id: 'calendar', title: 'My calendar (Outlook)', why: 'Today’s events on your Today screen. Read only, never copied, never changed.' },
    { id: 'mail', title: 'My mail (Outlook)', why: 'Who is waiting to hear from you. Read only, never copied, never sent.' }
  ];
  function allowed(id) { return !!(setup.allow && setup.allow[id]); }
  /* Town events are offered only where the town shares its calendar; anywhere else the choice is not shown at all. */
  function choices() {
    var area = T.areaFor(setup.town);
    return ALLOW.filter(function (x) { return x.id !== 'events' || area; }).map(function (x) {
      return x.id !== 'events' ? x : { id: 'events', title: 'Events around ' + area.name, why: 'What is on around ' + area.name + ' this week, from ' + area.source + '. Nothing about you is sent.' };
    });
  }
  function renderAllow(boxId) {
    var box = $(boxId); box.textContent = '';
    choices().forEach(function (x) {
      var off = (x.id === 'calendar' || x.id === 'mail') && !ready() && !(x.id === 'calendar' && myLink());
      var input = el('input', { type: 'checkbox', 'data-allow': x.id });
      input.checked = allowed(x.id);
      var why = el('span', { class: 'why', text: x.why + (off ? ' Not switched on yet: tick it now, and it shows once it is on.' : '') });
      var title = el('b', { text: x.title });
      box.appendChild(el('label', { class: off ? 'off' : '' }, [input, el('span', {}, [title, why])]));
    });
  }
  function readAllow(boxId) {
    var a = { events: !!(setup.allow && setup.allow.events), calendar: false, mail: false };
    if ($(boxId).querySelector('input[data-allow="events"]')) a.events = false;
    [].slice.call($(boxId).querySelectorAll('input[data-allow]')).forEach(function (i) { a[i.getAttribute('data-allow')] = i.checked; });
    return a;
  }
  function allowedWords() {
    var names = choices().filter(function (x) { return allowed(x.id); }).map(function (x) { return x.title; });
    return names.length ? 'You allowed: ' + names.join(', ') + '. Nothing else is used.' : 'You allowed nothing extra. TruDaze uses only the weather for your town.';
  }
  /* Step 5 names only what this person will see: the weather, plus what they allowed and can have. */
  function setLede() {
    var area = T.areaFor(setup.town), have = ['the weather'];
    if (allowed('calendar') && (ready() || myLink())) have.push('your calendar');
    if (allowed('mail') && ready()) have.push('who needs you');
    if (allowed('events') && area) have.push('what’s on around ' + area.name);
    have.push('Body check');
    return 'Every time you open TruDaze, your day is right here: ' + have.slice(0, -1).join(', ') + ', and ' + have[have.length - 1] + '.';
  }
  /* Step 3: the list, and the Outlook status underneath. */
  function renderConnect() {
    renderAllow('allow-step');
    var box = document.querySelector('#s-step4 .connect'); box.textContent = '';
    var acct = msAccount();
    if (acct && acct.ok) { setup.calendar = setup.email = 'connected'; save(); box.appendChild(el('p', { class: 'good', text: 'Your Outlook is connected. One sign-in covers your calendar and your mail.' })); }
  }
  $('allow-save').addEventListener('click', function () {
    setup.allow = readAllow('allow-step'); save(); note('');
    var wantsOutlook = setup.allow.calendar || setup.allow.mail, acct = msAccount();
    if (wantsOutlook && ready() && !(acct && acct.ok)) { T.setResume(store, 5); location.href = '/api/auth/start?provider=microsoft'; return; }
    show('step5');
  });
  $('allow-settings-save').addEventListener('click', function () {
    setup.allow = readAllow('allow-settings'); save();
    var acct = msAccount();
    if ((setup.allow.calendar || setup.allow.mail) && ready() && !(acct && acct.ok)) { location.href = '/api/auth/start?provider=microsoft'; return; }
    note('Saved. ' + allowedWords()); renderSettings();
  });

  /* ---------- setup steps ---------- */
  $('name-next').addEventListener('click', function () {
    setup.name = $('name').value.trim().slice(0, 40); save(); show('step3');
  });
  $('name').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('name-next').click(); });

  function setTown(t) {
    setup.town = t; setup.townSet = true; save();
    $('town-now').textContent = t.label;
    $('town-choices').textContent = '';
    weather = null; try { store.removeItem('tdz-weather'); } catch (e) { /* ignore */ }
  }

  $('town-here').addEventListener('click', function () {
    if (!navigator.geolocation) { note('This ' + DEV + ' cannot share where you are. ' + setup.town.label + ' is still set.', true); return; }
    var b = $('town-here'); b.disabled = true; b.textContent = 'Finding where you are…';
    navigator.geolocation.getCurrentPosition(function (pos) {
      var lat = pos.coords.latitude, lon = pos.coords.longitude;
      /* The town's name is found on this phone, from the list of towns on our own site (nothing about him goes with it). */
      placesList().then(function (list) { return T.townNear(list, lat, lon); }, function () { return T.townFromPosition(lat, lon); }).then(function (t) {
        b.disabled = false; b.textContent = 'Use where I am';
        setTown(t);
        note(t.label === 'Where you are' ? 'Got it. The weather is for where you are now.' : 'Got it. The weather is for ' + t.label.replace(/^Near /, 'near ') + '.');
      });
    }, function () {
      b.disabled = false; b.textContent = 'Use where I am';
      note('Your phone did not share where you are. ' + setup.town.label + ' is still set.', true);
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
  });

  var places = null;
  function placesList() {
    if (places) return Promise.resolve(places);
    return getJson('/app/places.json').then(function (j) { places = Array.isArray(j) ? j : []; return places; });
  }

  function findTown() {
    var words = $('town-words').value.trim();
    var box = $('town-choices'); box.textContent = '';
    if (!words) { note('Type a town first.', true); return; }
    note('');
    var tries = T.townTries(words);
    function ask(i) {
      return getJson(T.geocodeUrl(tries[i].name)).then(function (j) {
        var found = T.preferState((j && j.results) || [], tries[i].state);
        return found.length || i + 1 >= tries.length ? found : ask(i + 1);
      });
    }
    ask(0).then(function (list) {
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
  $('town-next').addEventListener('click', function () {
    if (!setup.townSet) { note('Pick your town first: tap Use where I am, or type a town and tap Find it.', true); return; }
    note(''); show('step4');
  });
  $('town-words').addEventListener('keydown', function (e) { if (e.key === 'Enter') findTown(); });

  $('finish').addEventListener('click', function () {
    setup.done = true; setup.doneAt = Date.now(); save(); note(''); show('today'); refresh();
  });
  $('again').addEventListener('click', function () { note(''); show('step1'); });

  /* ---------- Today: weather ---------- */
  var weather = null;
  try { weather = JSON.parse(store.getItem('tdz-weather') || 'null'); } catch (e) { weather = null; }

  function loadWeather() {
    var town = setup.town;
    if (!setup.townSet) return Promise.resolve(); /* no town picked yet: nothing to ask for */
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
    $('w-town').textContent = setup.town.label === 'Where you are' ? 'Weather where you are' : /^Near /.test(setup.town.label) ? 'Weather near ' + setup.town.label.slice(5) : 'Weather in ' + setup.town.label;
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
        el('span', { class: 'd', 'aria-label': T.dayName(d.date) }, [
          el('span', { class: 'long', 'aria-hidden': 'true', text: T.dayName(d.date) }),
          el('span', { class: 'short', 'aria-hidden': 'true', text: T.dayName(d.date).slice(0, 3) })
        ]),
        el('span', { class: 'w', text: d.word }),
        el('span', { class: 'h', text: d.high + '°' }),
        el('span', { class: 'l', text: 'low ' + d.low + '°' })
      ]));
    });
    var atD = new Date(weather.at), at = atD.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    if (B.dayKey(atD) !== today()) at = atD.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) + ', ' + at;
    $('w-when').textContent = (weatherFailed ? 'From ' + at + '. No connection right now.' : 'Updated ' + at + '.') + ' Weather by Open-Meteo.';
  }

  /* ---------- Today: calendar and mail ---------- */
  function connectCard(what) {
    var acct = msAccount();
    var box = el('div', { class: 'card calm' });
    if (acct && !acct.ok) {
      box.appendChild(el('p', { class: 'cardtitle', text: 'Your Outlook needs to be connected again.' }));
      var again = connectLink('Connect it again'); if (acct.email) again.setAttribute('href', '/api/auth/start?provider=microsoft&hint=' + encodeURIComponent(acct.email));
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
      box.appendChild(el('p', { text: what === 'calendar' ? 'Add your Outlook calendar by link, and today’s events show here.' : 'Your email will show here once it is switched on. There is nothing for you to do.' }));
    }
    if (what === 'calendar') box.appendChild(el('button', { type: 'button', class: 'btn p big', 'data-go': 'mycal', text: 'Add my calendar by link' }));
    return box;
  }

  function renderCalendar() {
    var box = $('cal'); box.textContent = '';
    var acct = msAccount(), outlook = !!(acct && acct.ok), linked = !!myLink();
    if (!allowed('calendar')) { box.appendChild(el('p', { class: 'card calm', text: 'You chose not to show your calendar here. You can change that in Settings.' })); return; }
    if (!outlook && !linked) { box.appendChild(connectCard('calendar')); return; }
    var events = T.MyCal.merge(outlook ? server.events : [], linked && myCal && myCal.events || []);
    if (!events.length && linked && myCal && myCal.failed) {
      var c = el('div', { class: 'card calm' }, [el('p', { text: myCal.offline ? 'No connection right now. It will try again next time you open TruDaze.' : 'Your calendar could not be read just now. It will try again next time you open TruDaze.' })]);
      if (!myCal.offline) c.appendChild(el('button', { type: 'button', class: 'btn s', 'data-go': 'mycal', text: 'Check my calendar link' }));
      box.appendChild(c); return;
    }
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
    if (!allowed('mail')) { box.appendChild(el('p', { class: 'card calm', text: 'You chose not to show your mail here. You can change that in Settings.' })); return; }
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

  /* ---------- My calendar by link (GD, 2026-12-19: "Build the calendar link") ----------
     The link is kept on this phone only (T.MyCal, localStorage). Each time the Today screen opens, it goes to
     /api/mycal in the body of the request, which reads that calendar once and keeps nothing. */
  var myCal = null;   /* last answer: { events } or { failed, offline } */
  function myLink() { return T.MyCal.load(store); }
  function loadMyCal() {
    var link = myLink();
    if (!link || !allowed('calendar')) { myCal = null; return Promise.resolve(); }
    return post('/api/mycal', { link: link, tz: TZ }).then(function (r) {
      myCal = r && r.ok ? { events: r.events || [] } : { failed: true };
    }).catch(function () { myCal = { failed: true, offline: true }; });
  }
  function renderMyCal() {
    var has = !!myLink();
    $('mycal-on').hidden = !has;
    $('mycal-save').textContent = has ? 'Save the new link' : 'Save my calendar link';
    $('mycal-link').value = '';
    renderMyCalFor(apps.link);
  }
  /* Opened from "Your apps, one at a time": that calendar's own steps come first, and Back goes back to its card.
     Opened from Settings or Today, the screen is exactly as before. */
  function renderMyCalFor(id) {
    var app = id ? T.Apps.LIST[id] : null, how = app ? T.Apps.steps(id, KIND) : null;
    $('mycal-app-lede').hidden = !how; $('mycal-lede').hidden = !!how;
    $('mycal-app').hidden = !how; $('mycal-outlook').hidden = !!how;
    $('mycal-replace').hidden = !(app && myLink());
    $('mycal-back-apps').hidden = !app; $('mycal-today').hidden = !!app;
    if (!how) return;
    $('mycal-app-lede').textContent = 'Paste the link from ' + (id === 'other' ? 'that calendar' : app.name) + '. Today’s events from it show on your Today screen.';
    $('mycal-app-title').textContent = 'Where to get the link from ' + (id === 'other' ? 'another calendar' : app.name);
    var ol = $('mycal-app-steps'); ol.textContent = '';
    /* The steps are fixed words from lib.js; words between * and * are bold. Built as text, never as HTML. */
    how.steps.forEach(function (s) {
      ol.appendChild(el('li', {}, s.split('*').map(function (part, i) { return part ? (i % 2 ? el('b', { text: part }) : document.createTextNode(part)) : null; })));
    });
    $('mycal-app-note').textContent = how.note;
  }
  $('mycal-save').addEventListener('click', function () {
    var link = T.MyCal.clean($('mycal-link').value), b = this;
    if (!link) { note('That is not a calendar link. Copy the ICS link from Outlook, then paste it here.', true); $('mycal-link').focus(); return; }
    b.disabled = true; b.textContent = 'Checking the link…';
    post('/api/mycal', { link: link, tz: TZ }).then(function (r) {
      b.disabled = false; renderMyCal();
      if (!r || !r.ok) { note('That link did not work. Check that you copied the ICS link, then try again.', true); return; }
      T.MyCal.save(store, link); myCal = { events: r.events || [] };
      setup.allow.calendar = true; save(); lastRefresh = null;
      if (apps.link) { appsAdded(); return; }
      show('today'); note('Saved. Your calendar shows on your Today screen.');
    }).catch(function () { b.disabled = false; renderMyCal(); note('No connection right now. Nothing was saved.', true); });
  });
  $('mycal-link').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('mycal-save').click(); });
  $('mycal-remove').addEventListener('click', function () {
    T.MyCal.erase(store); myCal = null; lastRefresh = null; renderMyCal();
    note('Removed from this phone. To turn the link off for good, choose Unpublish in Outlook.');
  });

  /* ---------- Your apps, one at a time (GD, 2026-12-19: "Yes, build the one-at-a-time setup") ----------
     One card per screen: "Do you use <app>?" Yes / Skip / Back. Most common first for this kind of phone
     (T.Apps.order). Yes opens the "Add my calendar by link" screen with that calendar's own steps; the card counts as
     added only once the link is checked and saved. Progress is kept on this phone only (T.Apps, localStorage
     "tdz-apps"); no line here builds a request. */
  var apps = T.Apps.load(store);
  var appsFrom = 'today';
  function appsOrder() { return T.Apps.order(KIND); }
  function keepApps() { T.Apps.save(store, apps); }
  function appsAddedNames() {
    return appsOrder().filter(function (id) { return apps.ans[id] === 'yes'; }).map(function (id) { return T.Apps.LIST[id].name; });
  }
  /* Leaving the cards for another screen (not the link step, not the lock) puts them away; progress stays. */
  function appsLeaving(name) {
    var was = apps.open || apps.link;
    if (name !== 'mycal') apps.link = '';
    if (name !== 'apps' && name !== 'apps-done' && name !== 'mycal') apps.open = false;
    if (was) keepApps();
  }
  function appsStart(from) {
    appsFrom = from || 'today';
    if (apps.done || apps.at >= appsOrder().length) { apps.at = 0; apps.done = false; }
    apps.open = true; apps.hide = false; keepApps(); note(''); show('apps');
  }
  function renderApps() {
    var order = appsOrder();
    if (apps.at >= order.length) { apps.at = order.length - 1; }
    var id = order[apps.at], app = T.Apps.LIST[id];
    apps.open = true; keepApps();
    $('apps-step').textContent = T.Apps.step(apps, order);
    $('apps-bar').style.width = Math.round((apps.at + 1) / order.length * 100) + '%';
    $('apps-q').textContent = app.q;
    $('apps-more').hidden = !app.more; $('apps-more').textContent = app.more || '';
    var added = apps.ans[id] === 'yes' && !!myLink();
    $('apps-added').hidden = !added;
    $('apps-added').textContent = 'Added. Today’s events from it show on your Today screen.';
  }
  function appsNext() {
    var order = appsOrder();
    apps.at += 1;
    if (apps.at >= order.length) { apps.at = order.length; apps.done = true; keepApps(); show('apps-done'); return; }
    keepApps(); show('apps');
  }
  function appsAdded() {
    var id = appsOrder()[apps.at];
    apps.ans[id] = 'yes'; apps.link = ''; keepApps();
    var name = T.Apps.LIST[id].name;
    appsNext();
    note('Added. Today’s events from ' + (id === 'other' ? 'that calendar' : name) + ' show on your Today screen.');
  }
  function renderAppsDone() {
    var names = appsAddedNames();
    $('apps-done-words').textContent = names.length ? 'Added: ' + names.join(', ') + '. Today’s events show on your Today screen.'
      : 'Nothing added. That’s fine. You can go through them again any time in Settings.';
  }
  $('apps-yes').addEventListener('click', function () {
    apps.link = appsOrder()[apps.at]; keepApps(); note(''); show('mycal');
  });
  $('apps-skip').addEventListener('click', function () {
    var id = appsOrder()[apps.at];
    if (apps.ans[id] !== 'yes') apps.ans[id] = 'skip';
    note(''); appsNext();
  });
  $('apps-back').addEventListener('click', function () {
    note('');
    if (apps.at > 0) { apps.at -= 1; keepApps(); show('apps'); return; }
    show(appsFrom);
  });
  $('apps-stop').addEventListener('click', function () {
    show('today'); note('Saved. Pick up where you left off from your Today screen or Settings.');
  });
  $('mycal-back-apps').addEventListener('click', function () { note(''); apps.link = ''; keepApps(); show('apps'); });
  $('apps-finish').addEventListener('click', function () { note(''); show('today'); });
  $('apps-done-back').addEventListener('click', function () { apps.at = appsOrder().length - 1; apps.done = false; keepApps(); note(''); show('apps'); });
  $('apps-again').addEventListener('click', function () { apps.at = 0; apps.done = false; keepApps(); note(''); show('apps'); });
  /* On Today until they are all answered (or "Not now"); always in Settings. */
  function appsWords() {
    var order = appsOrder(), n = order.length;
    if (apps.done) { var names = appsAddedNames(); return names.length ? 'Added: ' + names.join(', ') + '.' : 'Done. Nothing added.'; }
    if (apps.at > 0) return 'You stopped at ' + (Math.min(apps.at, n - 1) + 1) + ' of ' + n + '. Pick up where you left off.';
    return n + ' quick questions. About a minute.';
  }
  function renderAppsCard() {
    $('apps-card').hidden = apps.done || apps.hide || !setup.done;
    $('apps-card-words').textContent = appsWords();
    $('apps-card-go').textContent = apps.at > 0 ? 'Pick up where I left off' : 'Start';
  }
  $('apps-card-go').addEventListener('click', function () { appsStart('today'); });
  $('apps-card-later').addEventListener('click', function () {
    apps.hide = true; keepApps(); renderAppsCard(); note('You can start it any time in Settings.');
  });
  $('apps-open').addEventListener('click', function () { appsStart('settings'); });
  function renderAppsSettings() {
    $('apps-state').textContent = apps.done || apps.at > 0 ? appsWords() : 'TruDaze asks about the calendars people use most, one at a time.';
    $('apps-open').textContent = apps.done ? 'Go through my apps again' : apps.at > 0 ? 'Pick up where I left off' : 'Set up my apps, one at a time';
  }

  /* ---------- Today: around town this week (only where the town shares its calendar) ---------- */
  var local = null;
  /* The one area's list out of /api/local's answer (which holds every area, so nothing about him is asked). */
  function pickArea(j, area) {
    var list = j && j.areas || (j && j.events ? [{ id: 'normal', source: j.source, events: j.events }] : []);
    var hit = list.filter(function (a) { return a && a.id === area.id; })[0];
    return hit ? { id: area.id, name: area.name, source: hit.source || area.source, events: hit.events || [] } : null;
  }
  function loadLocal() {
    var area = T.areaFor(setup.town);
    if (!area || !allowed('events')) { local = null; return Promise.resolve(); }
    if (!(local && local.id === area.id)) local = null;
    return getJson('/api/local').then(function (j) {
      local = pickArea(j, area); try { store.setItem('tdz-local', JSON.stringify({ at: Date.now(), j: j })); } catch (e) { /* ignore */ }
    }).catch(function () {
      /* No signal: the last events, marked with when they were fetched. */
      var c = null; try { c = JSON.parse(store.getItem('tdz-local') || 'null'); } catch (e) { c = null; }
      var got = c && c.j ? pickArea(c.j, area) : null;
      local = got ? Object.assign(got, { asOf: c.at }) : null;
    });
  }
  function renderLocal() {
    var area = T.areaFor(setup.town);
    /* A kept copy (ours, or the shared one from our servers) can be a few hours old: what is already over is left out. */
    var events = T.notOver(local && local.events || [], Date.now());
    var show = !!area && allowed('events') && !!local && local.id === area.id && events.length > 0;
    $('local-box').hidden = !show;
    if (!show) return;
    $('local-title').textContent = 'Around ' + area.name + ' this week';
    var ol = $('local'); ol.textContent = '';
    events.forEach(function (e) {
      ol.appendChild(el('li', { class: 'item' }, [
        el('p', { class: 'when', text: e.day + ', ' + e.time }),
        el('p', { class: 'what', text: e.title }),
        e.where ? el('p', { class: 'where', text: e.where }) : null,
        /^https:\/\/((www\.)?normalil\.gov\/|localendar\.com\/public\/cityoffairbury)/.test(String(e.link || '')) ? el('a', { class: 'more', href: e.link, rel: 'noopener', target: '_blank', text: 'More about this' }) : null
      ]));
    });
    $('local-src').textContent = 'From ' + local.source + '.' + (local.asOf ? ' No signal: as of ' + new Date(local.asOf).toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' }) + '.' : '');
  }

  function renderToday() {
    $('read-day').hidden = !('speechSynthesis' in window);
    tick(); renderAppsCard(); renderBodyCard(); renderNudge(); renderWeather(); renderCalendar(); renderNeeds(); renderLocal(); renderWeekAsk();
  }
  /* One week after setup, ask once: keep it or not (GD, 2026-12-15). The answer stays on this phone. */
  function renderWeekAsk() {
    if (!setup.doneAt) { setup.doneAt = Date.now(); save(); }
    $('week-ask').hidden = !!setup.weekAnswer || Date.now() - setup.doneAt < 7 * 864e5;
  }
  $('week-keep').addEventListener('click', function () { setup.weekAnswer = 'keep'; save(); $('week-ask').hidden = true; note('Glad you\u2019re staying.'); });
  $('week-no').addEventListener('click', function () { $('week-remove').hidden = false; });
  $('week-stay').addEventListener('click', function () { setup.weekAnswer = 'keep'; save(); $('week-ask').hidden = true; note('Glad you\u2019re staying.'); });

  /* One fetch per open (GD's review, 2026-12-18): opening the app and then unlocking it used to ask for the weather
     and the calendar check twice. A refresh already running, or done in the last minute for the same town and
     choices, is reused; the screen is simply drawn again. */
  var lastRefresh = null;
  function refreshKey() { return [setup.townSet, setup.town.lat, setup.town.lon, setup.town.label, allowed('events'), allowed('calendar'), !!myLink()].join('|'); }
  function redraw() {
    if (current === 'today') renderToday();
    if (current === 'step3') renderConnect();
    if (current === 'settings') renderSettings();
  }
  function refresh() {
    var key = refreshKey();
    if (lastRefresh && lastRefresh.key === key && Date.now() - lastRefresh.at < 60e3) return lastRefresh.p.then(redraw);
    var p = Promise.all([loadServer(), loadWeather(), loadLocal(), loadMyCal()]).then(redraw);
    lastRefresh = { key: key, at: Date.now(), p: p };
    return p;
  }

  /* ---------- Body: today's card, the picture, history and the doctor page ----------
     Every mark is kept on this phone only (T.Body, localStorage "tdz-body"). No line below builds a request. */
  var B = T.Body;
  var bodyMarks = B.load(store);
  var bodyView = 'front';
  var histRange = 30;
  var histMonth = null;   /* [year, month] shown in the calendar strip */
  var shownDay = B.dayKey();
  var SVGNS = 'http://www.w3.org/2000/svg';

  function today() { return B.dayKey(new Date()); }
  function keep() { B.save(store, bodyMarks); }
  function svgEl(tag, attrs, text) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  function names(kind, ids) { return ids.map(function (id) { return B.labelOf(kind, id, bodyMarks); }); }
  function shortList(list, most) {
    if (list.length <= most) return list.join(', ');
    return list.slice(0, most).join(', ') + ' and ' + (list.length - most) + ' more';
  }

  function renderBodyCard() {
    var d = B.dayOf(bodyMarks, today());
    var r = $('rough');
    r.setAttribute('aria-pressed', String(d.rough));
    r.textContent = d.rough ? '✓ Rough day' : 'Rough day';
    $('rough-hint').hidden = !d.rough;
    var all = names('spots', d.spots).concat(names('sym', d.sym));
    $('body-today').hidden = !all.length;
    $('body-today').textContent = all.length ? 'Marked today: ' + shortList(all, 4) + '.' : '';
  }
  $('rough').addEventListener('click', function () {
    B.toggleRough(bodyMarks, today()); keep(); renderBodyCard();
  });

  /* The picture: one outline per spot, each a button. */
  function drawFigure(side, opts) {
    var F = B.FIGURE;
    var svg = svgEl('svg', { viewBox: F.x0 + ' 0 ' + F.width + ' ' + F.height, class: 'body-svg', role: opts.tap ? 'group' : 'img',
      'aria-label': (side === 'front' ? 'Front' : 'Back') + ' of the body' });
    var near = F.nearSide[side], far = near === 'Right' ? 'Left' : 'Right';
    svg.appendChild(svgEl('text', { x: F.x0 + 2, y: 20, class: 'side', 'aria-hidden': 'true' }, near));
    svg.appendChild(svgEl('text', { x: F.x0 + F.width - 2, y: 20, class: 'side', 'text-anchor': 'end', 'aria-hidden': 'true' }, far));
    F[side].forEach(function (z) {
      var label = B.labelOf('spots', z.id);
      var g = svgEl('g', { class: 'zone', 'data-zone': z.id });
      g.appendChild(svgEl('path', { d: z.d }));
      if (opts.tap) {
        var on = opts.marked.indexOf(z.id) >= 0;
        g.setAttribute('role', 'button'); g.setAttribute('tabindex', '0');
        g.setAttribute('aria-label', label); g.setAttribute('aria-pressed', String(on));
        if (on) g.classList.add('on');
      } else {
        var n = opts.counts[z.id] || 0, s = B.shade(n, opts.max);
        g.classList.add('s' + s);
        if (n) g.appendChild(svgEl('text', { x: z.cx, y: z.cy + 6, class: 'n', 'text-anchor': 'middle' }, String(n)));
      }
      svg.appendChild(g);
    });
    return svg;
  }

  function chip(kind, item, on) {
    var own = item.id.indexOf('c-') === 0;
    var b = el('button', { type: 'button', class: 'btn chip' + (own ? ' own' : ''), 'aria-pressed': String(on), 'data-kind': kind, 'data-id': item.id });
    b.appendChild(el('span', { class: 'box', 'aria-hidden': 'true', text: on ? '✓' : '' }));
    b.appendChild(el('span', { class: 't', text: item.label }));
    return b;
  }

  /* The day being marked: today, or an earlier day opened from History (GD, 2026-12-14, Round 2: mark a day you missed). */
  var markDay = null;
  function workDay() { return markDay || today(); }
  function renderBody() {
    var k = workDay(), d = B.dayOf(bodyMarks, k);
    $('body-date').textContent = markDay ? 'Marking ' + B.dateWords(markDay, true) + ' (an earlier day)' : new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    $('body-rough').hidden = !markDay;
    $('body-rough').setAttribute('aria-pressed', String(d.rough));
    $('view-front').setAttribute('aria-pressed', String(bodyView === 'front'));
    $('view-back').setAttribute('aria-pressed', String(bodyView === 'back'));
    var fig = $('figure'); fig.textContent = '';
    fig.appendChild(drawFigure(bodyView, { tap: true, marked: d.spots }));
    $('spots-list').textContent = d.spots.length ? 'Marked: ' + names('spots', d.spots).join(', ') + '.' : 'No spots marked yet today.';
    var sc = $('sym-chips'); sc.textContent = '';
    B.chips(bodyMarks, 'sym').forEach(function (s) { sc.appendChild(chip('sym', s, d.sym.indexOf(s.id) >= 0)); });
    var hc = $('help-chips'); hc.textContent = '';
    B.chips(bodyMarks, 'help').forEach(function (s) { hc.appendChild(chip('help', s, d.help.indexOf(s.id) >= 0)); });
    $('own-hint').hidden = !B.customList(bodyMarks).length;
  }
  function tapZone(z) {
    B.toggleMark(bodyMarks, workDay(), 'spots', z.getAttribute('data-zone')); keep(); renderBody();
    var again = document.querySelector('#figure [data-zone="' + z.getAttribute('data-zone') + '"]');
    if (again) again.focus({ preventScroll: true });
  }
  $('figure').addEventListener('click', function (e) {
    var z = e.target.closest ? e.target.closest('[data-zone]') : null;
    if (z) tapZone(z);
  });
  $('figure').addEventListener('keydown', function (e) {
    var z = e.target.closest ? e.target.closest('[data-zone]') : null;
    if (z && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tapZone(z); }
  });
  function chipTap(e) {
    var c = e.target.closest ? e.target.closest('[data-kind]') : null;
    if (!c) return;
    if (held) { held = false; return; }  /* that was a long press, not a tap */
    B.toggleMark(bodyMarks, workDay(), c.getAttribute('data-kind'), c.getAttribute('data-id')); keep(); renderBody();
    var again = document.querySelector('[data-kind="' + c.getAttribute('data-kind') + '"][data-id="' + c.getAttribute('data-id') + '"]');
    if (again) again.focus({ preventScroll: true });
  }
  $('sym-chips').addEventListener('click', chipTap);
  $('help-chips').addEventListener('click', chipTap);

  /* "+ Add my own": his own words, typed once, kept on this phone only. */
  ['sym', 'help'].forEach(function (kind) {
    var form = $('add-' + kind), words = $('add-' + kind + '-words'), open = $('add-' + kind + '-open');
    function close() { form.hidden = true; open.hidden = false; words.value = ''; }
    open.addEventListener('click', function () { form.hidden = false; open.hidden = true; words.focus(); });
    $('add-' + kind + '-cancel').addEventListener('click', close);
    function saveOwn() {
      var id = B.addCustom(bodyMarks, kind, words.value);
      if (!id) { words.focus(); return; }
      keep(); close(); renderBody();
      var made = document.querySelector('[data-kind="' + kind + '"][data-id="' + id + '"]');
      if (made) made.focus();
    }
    $('add-' + kind + '-save').addEventListener('click', saveOwn);
    words.addEventListener('keydown', function (e) { if (e.key === 'Enter') saveOwn(); });
  });

  /* Hold one of his own chips down (about 0.7 seconds) to remove it. */
  var held = false, holdTimer = 0, removing = null, removeBack = 'body';
  function askRemove(kind, id, back) {
    removing = { kind: kind, id: id }; removeBack = back;
    $('own-remove-what').textContent = B.labelOf(kind, id, bodyMarks);
    note(''); show('own-remove');
  }
  function holdStart(e) {
    var c = e.target.closest ? e.target.closest('.chip.own') : null;
    if (!c) return;
    held = false;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(function () { held = true; askRemove(c.getAttribute('data-kind'), c.getAttribute('data-id'), 'body'); }, 700);
  }
  function holdEnd() { clearTimeout(holdTimer); }
  ['sym-chips', 'help-chips'].forEach(function (id) {
    var box = $(id);
    box.addEventListener('pointerdown', holdStart);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { box.addEventListener(ev, holdEnd); });
    box.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('.chip.own')) e.preventDefault(); });
  });
  $('own-remove-yes').addEventListener('click', function () {
    if (removing) { B.removeCustom(bodyMarks, removing.kind, removing.id); keep(); }
    removing = null; held = false; show(removeBack); note('Removed. Days already marked with it stay in History.');
  });
  window.addEventListener('popstate', function (e) { if (e.state && e.state.s) { note(''); show(e.state.s, true); } });
  $('own-remove-no').addEventListener('click', function () { removing = null; held = false; show(removeBack); });
  $('view-front').addEventListener('click', function () { bodyView = 'front'; renderBody(); });
  $('view-back').addEventListener('click', function () { bodyView = 'back'; renderBody(); });

  /* History: the month strip and plain counts. */
  function countList(title, list, unit) {
    var wrap = el('div', { class: 'counts' }, [el('h2', { text: title })]);
    if (!list.length) { wrap.appendChild(el('p', { class: 'dim', text: 'None marked.' })); return wrap; }
    var ol = el('ol', { class: 'countlist' });
    list.forEach(function (x) {
      ol.appendChild(el('li', {}, [el('span', { class: 'what', text: x.label }), el('span', { class: 'n', text: x.n + (x.n === 1 ? ' day' : ' days') })]));
    });
    wrap.appendChild(ol);
    return wrap;
  }
  function renderHistory() {
    var k = today();
    if (!histMonth) { var t = new Date(); histMonth = [t.getFullYear(), t.getMonth()]; }
    var m = B.monthCells(bodyMarks, histMonth[0], histMonth[1], k);
    $('month-name').textContent = m.title;
    var isNow = histMonth[0] === new Date().getFullYear() && histMonth[1] === new Date().getMonth();
    $('month-next').disabled = isNow;
    var ol = $('month'); ol.textContent = '';
    ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach(function (w) { ol.appendChild(el('li', { class: 'wd', 'aria-hidden': 'true', text: w })); });
    m.cells.forEach(function (c) {
      if (!c) { ol.appendChild(el('li', { class: 'blank', 'aria-hidden': 'true' })); return; }
      var words = B.dateWords(c.key) + ': ' + (c.marks ? c.marks + (c.marks === 1 ? ' mark' : ' marks') : 'no marks') + (c.rough ? ', rough day' : '');
      var inner = [el('span', { class: 'num', text: String(c.day) }), el('span', { class: 'dot d' + c.size, 'aria-hidden': 'true' })];
      if (c.future) { ol.appendChild(el('li', { class: 'day later', 'aria-label': words }, inner)); return; }
      var open = el('button', { type: 'button', 'aria-label': words + '. Tap to see or mark this day.' }, inner);
      open.addEventListener('click', function () { markDay = c.today ? null : c.key; note(''); show('body'); });
      ol.appendChild(el('li', { class: 'day' + (c.rough ? ' rough' : '') + (c.today ? ' now' : '') }, [open]));
    });
    $('range-30').setAttribute('aria-pressed', String(histRange === 30));
    $('range-90').setAttribute('aria-pressed', String(histRange === 90));
    var tl = B.tally(bodyMarks, k, histRange);
    var box = $('counts'); box.textContent = '';
    box.appendChild(el('p', { class: 'card big-count', text: 'Rough days: ' + tl.rough + ' of ' + histRange }));
    box.appendChild(countList('Where, most', tl.spots));
    box.appendChild(countList('What was there, most', tl.sym));
    box.appendChild(countList('What helped', tl.help));
    copyLine();
  }
  $('month-back').addEventListener('click', function () {
    histMonth = histMonth[1] === 0 ? [histMonth[0] - 1, 11] : [histMonth[0], histMonth[1] - 1]; renderHistory();
  });
  $('month-next').addEventListener('click', function () {
    histMonth = histMonth[1] === 11 ? [histMonth[0] + 1, 0] : [histMonth[0], histMonth[1] + 1]; renderHistory();
  });
  $('range-30').addEventListener('click', function () { histRange = 30; renderHistory(); });
  $('range-90').addEventListener('click', function () { histRange = 90; renderHistory(); });

  /* The doctor page: plain, printable, nothing interactive on paper. */
  function docTable(title, list) {
    var wrap = el('div', { class: 'doc-sec' }, [el('h2', { text: title })]);
    if (!list.length) { wrap.appendChild(el('p', { text: 'None marked.' })); return wrap; }
    var t = el('table', { class: 'doc-table' });
    list.forEach(function (x) {
      t.appendChild(el('tr', {}, [el('td', { text: x.label }), el('td', { class: 'n', text: x.n + (x.n === 1 ? ' day' : ' days') })]));
    });
    wrap.appendChild(t);
    return wrap;
  }
  function renderDoctor() {
    var k = today(), tl = B.tally(bodyMarks, k, histRange);
    $('doc-30').setAttribute('aria-pressed', String(histRange === 30));
    $('doc-90').setAttribute('aria-pressed', String(histRange === 90));
    $('doc-who').hidden = !setup.name;
    $('doc-who').textContent = setup.name ? 'Name: ' + setup.name : '';
    $('doc-range').textContent = 'Dates: ' + B.rangeWords(tl.from, tl.to) + ' (' + histRange + ' days). Days with marks: ' + tl.marked + '.';
    var figs = $('doc-figs'); figs.textContent = '';
    ['front', 'back'].forEach(function (side) {
      figs.appendChild(el('figure', { class: 'doc-fig' }, [drawFigure(side, { tap: false, counts: tl.spotCounts, max: tl.max }), el('figcaption', { text: side === 'front' ? 'Front' : 'Back' })]));
    });
    var dm = $('doc-meds'); dm.textContent = '';
    if (meds.length) {
      var ml = el('ul', { class: 'doc-list' });
      meds.forEach(function (m) { ml.appendChild(el('li', { text: m.name + ([m.dose, m.when].filter(Boolean).length ? ': ' + [m.dose, m.when].filter(Boolean).join(', ') : '') })); });
      dm.appendChild(el('div', { class: 'doc-sec' }, [el('h2', { text: 'Medicines I take' }), ml]));
    }
    var lists = $('doc-lists'); lists.textContent = '';
    lists.appendChild(el('div', { class: 'doc-sec' }, [el('h2', { text: 'Rough days' }), el('p', { class: 'doc-big', text: tl.rough + ' of ' + histRange + ' days' })]));
    lists.appendChild(docTable('Symptoms', tl.sym));
    lists.appendChild(docTable('Where', tl.spots));
    lists.appendChild(docTable('What helped', tl.help));
    $('doc-made').textContent = 'Made with TruDaze on ' + B.dateWords(k, true) + '. Kept on the phone only.';
  }
  $('doc-30').addEventListener('click', function () { histRange = 30; renderDoctor(); });
  $('doc-90').addEventListener('click', function () { histRange = 90; renderDoctor(); });
  $('print').addEventListener('click', function () { window.print(); });

  /* A new day starts at local midnight: whatever is on screen moves to it. */
  function dayCheck() {
    var k = today();
    if (k === shownDay) return;
    shownDay = k;
    if (current === 'today') renderBodyCard();
    if (current === 'body') renderBody();
    if (current === 'history') renderHistory();
    if (current === 'doctor') renderDoctor();
  }


  /* ---------- Keep a copy (GD, 2026-12-14: "a backup of my marks") ----------
     The copy is a small file he sends where he likes (Files, AirDrop, mail to himself). TruDaze never sees it. */
  var COPY_AT = 'tdz-body-copy';
  function copyLine() {
    var at = null; try { at = store.getItem(COPY_AT); } catch (e) { /* ignore */ }
    var has = Object.keys(bodyMarks.days).length > 0;
    $('copy-when').textContent = at ? 'Last copy saved ' + B.dateWords(at, true) + '.'
      : has ? 'No copy saved yet. Save one now, so your marks are safe.' : 'Nothing to save yet.';
  }
  function copySaved(k) { try { store.setItem(COPY_AT, k); } catch (e) { /* ignore */ } copyLine(); note('Copy saved. Keep it in Files, or email it to yourself.'); }

  /* A gentle reminder on Today, at most once a week: only when there are marks and no copy in 7 days. */
  var NUDGE_AT = 'tdz-copy-nudge';
  function daysSince(k) { if (!k) return 9999; return Math.round((B.dayKey ? (new Date(B.dayKey()) - new Date(k)) : 0) / 86400000); }
  function renderNudge() {
    var copyAt = null, nudgeAt = null;
    try { copyAt = store.getItem(COPY_AT); nudgeAt = store.getItem(NUDGE_AT); } catch (e) { /* ignore */ }
    var days = Object.keys(bodyMarks.days);
    var oldest = days.length ? days.sort()[0] : null;
    $('copy-nudge').hidden = !(days.length && daysSince(oldest) >= 7 && daysSince(copyAt) >= 7 && daysSince(nudgeAt) >= 7);
  }
  $('nudge-save').addEventListener('click', function () { show('history'); var c = $('copy-box'); if (c && c.scrollIntoView) c.scrollIntoView(); });
  $('nudge-later').addEventListener('click', function () { try { store.setItem(NUDGE_AT, B.dayKey()); } catch (e) { /* ignore */ } renderNudge(); });
  $('copy-save').addEventListener('click', function () {
    var k = B.dayKey(), text = B.copyText(bodyMarks, k, { meds: meds, bills: bills, income: income }), name = B.copyName(k), file = null;
    function download() {
      var url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      var a = el('a', { href: url, download: name }); document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
      copySaved(k);
    }
    try { file = new File([text], name, { type: 'application/json' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: name }).then(function () { copySaved(k); })
        .catch(function (e) { if (!e || e.name !== 'AbortError') download(); });
      return;
    }
    download();
  });
  $('copy-back').addEventListener('click', function () { $('copy-file').click(); });
  $('copy-file').addEventListener('change', function () {
    var f = this.files && this.files[0]; this.value = '';
    if (!f) return;
    f.text().then(function (text) {
      var n = B.mergeCopy(bodyMarks, text);
      if (n < 0) { note('That file is not a TruDaze copy. Nothing was changed.', true); return; }
      var x = B.copyExtras(text), have = function (list, it) { return list.some(function (z) { return z.name.toLowerCase() === String(it.name).toLowerCase(); }); };
      x.meds.forEach(function (m) { if (!have(meds, m)) meds.push(m); }); x.bills.forEach(function (b) { if (!have(bills, b)) bills.push(b); });
      x.income.forEach(function (v) { if (!have(income, v)) income.push(v); });
      saveList('tdz-meds', meds); saveList('tdz-bills', bills); saveList('tdz-income', income);
      B.save(store, bodyMarks); renderHistory();
      note('Brought back ' + n + (n === 1 ? ' day' : ' days') + '. Nothing already on this phone was changed.');
    }).catch(function () { note('That file could not be read. Nothing was changed.', true); });
  });


  /* ---------- Read my day to me (GD, 2026-12-14, Round 2: a showcase, made for double vision) ----------
     The phone's own voice reads the day aloud. Nothing is sent anywhere; the words never leave the phone. */
  var speaking = false;
  function dayWords() {
    var parts = [$('hello').textContent, $('date').textContent + '.'];
    var d = B.dayOf(bodyMarks, today());
    if (d.rough) parts.push('Today is marked a rough day.');
    if (weather && weather.w && weather.town === setup.town.label) {
      var w = weather.w;
      parts.push('The weather in ' + setup.town.label + ': ' + w.now + ' degrees and ' + w.word + '. High ' + w.today.high + ', low ' + w.today.low + '.');
      if (w.today.rain >= 30) parts.push('Chance of rain or snow, ' + w.today.rain + ' percent.');
    }
    var ev = (local && local.events || []).slice(0, 3);
    if (ev.length && !$('local-box').hidden) {
      parts.push('Around ' + local.name + ' this week:');
      ev.forEach(function (e) { parts.push(e.title + ', ' + e.day + ' at ' + e.time + '.'); });
    }
    return parts.join(' ');
  }
  $('read-day').addEventListener('click', function () {
    var S = window.speechSynthesis; if (!S) return;
    if (speaking) { S.cancel(); speaking = false; this.textContent = 'Read my day to me'; return; }
    var u = new SpeechSynthesisUtterance(dayWords()); u.rate = 0.9; u.lang = 'en-US';
    var b = this; u.onend = u.onerror = function () { speaking = false; b.textContent = 'Read my day to me'; };
    S.cancel(); S.speak(u); speaking = true; b.textContent = 'Stop reading';
  });

  /* ---------- Bigger text, kept on this phone ---------- */
  function applyBig(on) {
    document.documentElement.classList.toggle('bigtext', on);
    $('big-text').setAttribute('aria-pressed', String(on));
    $('big-text').textContent = on ? 'Normal text' : 'Bigger text';
  }
  var bigOn = false; try { bigOn = store.getItem('tdz-big') === '1'; } catch (e) { /* ignore */ }
  applyBig(bigOn);
  $('big-text').addEventListener('click', function () {
    bigOn = !bigOn; try { store.setItem('tdz-big', bigOn ? '1' : '0'); } catch (e) { /* ignore */ } applyBig(bigOn);
  });

  $('body-rough').addEventListener('click', function () { if (!markDay) return; B.toggleRough(bodyMarks, markDay); keep(); renderBody(); });


  /* ---------- Round 5 (GD, 2026-12-14): medicines, what I pay, phone help, set it up for someone ----------
     Medicines and the monthly list are kept on this phone only (like the body marks) and go into "Keep a copy". */
  function loadList(key) { try { var a = JSON.parse(store.getItem(key) || '[]'); return Array.isArray(a) ? a.filter(function (x) { return x && x.name; }).slice(0, 60) : []; } catch (e) { return []; } }
  function saveList(key, a) { try { store.setItem(key, JSON.stringify(a)); } catch (e) { /* ignore */ } }
  function clean(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); }
  var meds = loadList('tdz-meds'), bills = loadList('tdz-bills'), income = loadList('tdz-income');
  function delButton(onDel) { var b = el('button', { type: 'button', class: 'btn s row-del', text: 'Remove' }); b.addEventListener('click', onDel); return b; }
  function renderMeds() {
    var ol = $('med-list'); ol.textContent = '';
    if (!meds.length) ol.appendChild(el('li', { class: 'item' }, [el('p', { class: 'dim', text: 'No medicines yet. Add them below.' })]));
    meds.forEach(function (m, i) {
      ol.appendChild(el('li', { class: 'item' }, [el('div', { class: 'rowline' }, [
        el('p', { class: 'what', text: m.name }),
        delButton(function () { meds.splice(i, 1); saveList('tdz-meds', meds); renderMeds(); note('Removed.'); })
      ]), el('p', { class: 'where', text: [m.dose, m.when].filter(Boolean).join(', ') })]));
    });
  }
  $('med-add').addEventListener('click', function () {
    var m = { name: clean($('med-name').value, 60), dose: clean($('med-dose').value, 40), when: clean($('med-when').value, 40) };
    if (!m.name) { note('Type the medicine first.', true); $('med-name').focus(); return; }
    meds.push(m); saveList('tdz-meds', meds); ['med-name', 'med-dose', 'med-when'].forEach(function (id) { $(id).value = ''; });
    renderMeds(); note('Added. It will print on your doctor page.');
  });
  function money(n) { return '$' + (Math.round(n * 100) / 100).toFixed(2); }
  function monthKey() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1); }
  function renderBills() {
    var ol = $('bill-list'); ol.textContent = '';
    var total = bills.reduce(function (t, b) { return t + (Number(b.amount) || 0); }, 0);
    var inTotal = income.reduce(function (t, x) { return t + (Number(x.amount) || 0); }, 0);
    $('bill-total').textContent = !bills.length && !income.length ? 'Nothing listed yet.'
      : income.length ? 'Coming in ' + money(inTotal) + ' a month. Going out about ' + money(total) + '. Left about ' + money(inTotal - total) + ' a month.'
      : 'About ' + money(total) + ' a month, ' + money(total * 12) + ' a year';
    renderIncome();
    var checked = ''; try { checked = store.getItem('tdz-bills-checked') || ''; } catch (e) { /* ignore */ }
    $('bill-check').hidden = !bills.length || checked === monthKey();
    bills.slice().sort(function (a, b) { return (a.day || 99) - (b.day || 99); }).forEach(function (b) {
      var i = bills.indexOf(b);
      ol.appendChild(el('li', { class: 'item' }, [el('div', { class: 'rowline' }, [
        el('p', { class: 'what', text: b.name + ': ' + money(Number(b.amount) || 0) }),
        delButton(function () { bills.splice(i, 1); saveList('tdz-bills', bills); renderBills(); note('Removed from your list. Remember to cancel it with the company.'); })
      ]), b.day ? el('p', { class: 'where', text: 'Paid on the ' + b.day + (b.day % 10 === 1 && b.day !== 11 ? 'st' : b.day % 10 === 2 && b.day !== 12 ? 'nd' : b.day % 10 === 3 && b.day !== 13 ? 'rd' : 'th') }) : null]));
    });
  }
  $('bill-add').addEventListener('click', function () {
    var amt = parseFloat(String($('bill-amt').value).replace(/[^0-9.]/g, '')), day = parseInt($('bill-day').value, 10);
    var b = { name: clean($('bill-name').value, 60), amount: isFinite(amt) ? amt : 0, day: day >= 1 && day <= 31 ? day : 0 };
    if (!b.name) { note('Type what it is first.', true); $('bill-name').focus(); return; }
    bills.push(b); saveList('tdz-bills', bills); ['bill-name', 'bill-amt', 'bill-day'].forEach(function (id) { $(id).value = ''; });
    renderBills(); note('Added.');
  });
  /* Money coming in (GD, 2026-12-16: "It's a month by month, and it's going to be pretty much the same each month").
     On this phone only, like the list above, and in "Keep a copy". */
  var WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], NTH = ['', 'first', 'second', 'third', 'fourth'];
  function nextComing(x) {
    var now = new Date(), y = now.getFullYear(), m = now.getMonth();
    for (var k = 0; k < 2; k++) {
      var mm = (m + k) % 12, yy = y + Math.floor((m + k) / 12);
      var d = x.nth ? B.nthWeekday(yy, mm, x.nth, x.wd) : x.day;
      if (!d) return '';
      var when = new Date(yy, mm, d, 12);
      if (k === 1 || when >= new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0)) return when.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    }
    return '';
  }
  function renderIncome() {
    var ol = $('inc-list'); ol.textContent = '';
    income.forEach(function (x, i) {
      var how = x.nth ? 'Every ' + NTH[x.nth] + ' ' + WD[x.wd] : x.day ? 'On the ' + x.day + (x.day % 10 === 1 && x.day !== 11 ? 'st' : x.day % 10 === 2 && x.day !== 12 ? 'nd' : x.day % 10 === 3 && x.day !== 13 ? 'rd' : 'th') : '';
      var next = nextComing(x);
      ol.appendChild(el('li', { class: 'item' }, [el('div', { class: 'rowline' }, [
        el('p', { class: 'what', text: x.name + ': ' + money(Number(x.amount) || 0) }),
        delButton(function () { income.splice(i, 1); saveList('tdz-income', income); renderBills(); note('Removed.'); })
      ]), how ? el('p', { class: 'where', text: how + (next ? '. Next: ' + next : '') }) : null]));
    });
  }
  $('inc-add').addEventListener('click', function () {
    var amt = parseFloat(String($('inc-amt').value).replace(/[^0-9.]/g, '')), day = parseInt($('inc-day').value, 10), nth = parseInt($('inc-nth').value, 10) || 0;
    var x = { name: clean($('inc-name').value, 60), amount: isFinite(amt) ? amt : 0, day: !nth && day >= 1 && day <= 31 ? day : 0, nth: nth, wd: parseInt($('inc-wd').value, 10) || 0 };
    if (!x.name) { note('Type what it is first.', true); $('inc-name').focus(); return; }
    income.push(x); saveList('tdz-income', income); ['inc-name', 'inc-amt', 'inc-day'].forEach(function (id) { $(id).value = ''; }); $('inc-nth').value = '0';
    renderBills(); note('Added.');
  });
  $('bill-checked').addEventListener('click', function () { try { store.setItem('tdz-bills-checked', monthKey()); } catch (e) { /* ignore */ } renderBills(); note('Thank you. I will ask again next month.'); });

  /* Phone help: plain steps to the phone's own settings. TruDaze changes nothing on the phone. */
  var HELP = [
    { t: 'Make all text bigger', i: ['Settings', 'Display & Brightness', 'Text Size', 'drag the slider right'], a: ['Settings', 'Display', 'Font size', 'drag the slider right'] },
    { t: 'Make things easier to see', i: ['Settings', 'Accessibility', 'Display & Text Size', 'turn on Bold Text, Increase Contrast and Reduce Transparency'], a: ['Settings', 'Accessibility', 'turn on High contrast text'] },
    { t: 'Quiet a noisy app', i: ['Settings', 'Notifications', 'tap the app', 'turn off Allow Notifications'], a: ['Settings', 'Notifications', 'App notifications', 'turn the app off'] },
    { t: 'Block a caller', i: ['Phone', 'Recents', 'tap the (i) next to the number', 'Block this Caller'], a: ['Phone', 'Recents', 'press and hold the number', 'Block'] },
    { t: 'Silence unknown callers', i: ['Settings', 'Apps', 'Phone', 'turn on Silence Unknown Callers'], a: ['Phone', 'the three dots', 'Settings', 'Blocked numbers', 'turn on Unknown'] },
    { t: 'Find a lost phone', i: ['On another device, go to icloud.com/find', 'sign in', 'choose your phone'], a: ['On another device, go to google.com/android/find', 'sign in', 'choose your phone'] }
  ];
  function renderHelp() {
    var box = $('help-cards'); if (box.childNodes.length) return;
    HELP.forEach(function (h) {
      box.appendChild(el('div', { class: 'card calm' }, [
        el('p', { class: 'cardtitle', text: h.t }),
        el('p', { class: 'small', text: 'iPhone: ' + h.i.join(' → ') + '.' }),
        el('p', { class: 'small', text: 'Android: ' + h.a.join(' → ') + '. (Names can differ a little by phone.)' })
      ]));
    });
  }

  /* Set it up for someone: words to send, copied only when tapped. */
  var SHARE_WORDS = 'Here is TruDaze: one calm screen for your day. On your phone, open trudaze.com in Safari (iPhone) or Chrome (Android) and tap "Put TruDaze on your phone". It shows every step. Then open it and answer five short questions. Nothing to buy from an app store, and your information stays on your phone.';
  $('share-copy').addEventListener('click', function () {
    var done = function () { note('Copied. Paste it into a text or an email.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(SHARE_WORDS).then(done).catch(function () { note('Copy did not work here. Press and hold the words above to copy them.', true); });
    else note('Press and hold the words above to copy them.', true);
  });

  /* Settings: delete the body history. */
  $('ask-body-delete').addEventListener('click', function () { note(''); show('body-confirm'); });
  $('body-delete').addEventListener('click', function () {
    B.erase(store); bodyMarks = B.blank(); show('settings'); note('Your body history is deleted from this phone.');
  });

  /* ---------- Settings ---------- */
  function renderSettings() {
    renderLock();
    renderAppsSettings();
    renderAllow('allow-settings');
    var ul = $('accounts'); ul.textContent = '';
    var acct = msAccount();
    if (!acct) {
      ul.appendChild(el('li', {}, [el('span', { text: 'No accounts connected.' })]));
      if (ready()) ul.appendChild(el('li', {}, [connectLink('Connect Outlook')]));
    } else {
      /* The address is asked of Microsoft while Settings is open (api/_lib/today.js); TruDaze keeps it nowhere. */
      ul.appendChild(el('li', {}, [el('span', { class: 'who', text: acct.email ? 'Outlook: ' + acct.email : 'Outlook' })]));
    }
    $('ask-delete').hidden = !acct;
    $('mycal-state').textContent = myLink() ? 'Your calendar link is saved on this phone.' : 'Not added. Paste your Outlook calendar link once, and today’s events show on your Today screen.';
    $('mycal-open').textContent = myLink() ? 'Change or remove my calendar link' : 'Add my calendar by link';
    var own = B.customList(bodyMarks), ol = $('own-list'); ol.textContent = '';
    $('own-box').hidden = !own.length;
    own.forEach(function (x) {
      var rm = el('button', { type: 'button', class: 'btn s', text: 'Remove' });
      rm.addEventListener('click', function () { askRemove(x.kind, x.id, 'settings'); });
      ol.appendChild(el('li', {}, [el('span', { class: 'who', text: x.label + (x.kind === 'help' ? ' (what helped)' : '') }), rm]));
    });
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

  /* ---------- How your things stay private (GD, 2026-12-17): a calm pop-up, opened from Today and Settings,
     and shown once by itself at "You're set". Its words are fixed (PROMISES.md A8 to A12). ---------- */
  var privacyFrom = null;
  function openPrivacy(from) {
    var d = $('privacy');
    privacyFrom = from || null;
    if (typeof d.showModal === 'function') { if (!d.open) d.showModal(); } else d.setAttribute('open', '');
    $('privacy-close').focus();
  }
  function closePrivacy() {
    var d = $('privacy');
    if (typeof d.close === 'function' && d.open) d.close(); else d.removeAttribute('open');
  }
  function privacyOnce() {
    var seen = false;
    try { seen = store.getItem('tdz-privacy-seen') === '1'; store.setItem('tdz-privacy-seen', '1'); } catch (e) { /* show it anyway */ }
    if (!seen) openPrivacy(null);
  }
  $('privacy-close').addEventListener('click', closePrivacy);
  $('privacy').addEventListener('close', function () { if (privacyFrom && privacyFrom.focus) privacyFrom.focus(); privacyFrom = null; });
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-privacy]') : null;
    if (t) openPrivacy(t);
  });

  /* ---------- buttons that just change screen ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-go]') : null;
    if (!t) return;
    note('');
    show(t.getAttribute('data-go'));
  });

  /* Opening the app again later: fresh data, quietly. */
  /* Locked again after 5 minutes away, so a phone left on a table does not stay open. */
  var hiddenAt = 0;
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    if (document.visibilityState === 'visible' && lockId() && setup.done && current !== 'lock' && current !== 'needkey' && hiddenAt && Date.now() - hiddenAt > 5 * 60e3) { lockedNext = current; show('lock'); }
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') dayCheck();
    if (document.visibilityState === 'visible' && Date.now() - loadedAt > 10 * 60e3) refresh();
  });
  setInterval(function () { tick(); dayCheck(); }, 30000);


  /* ---------- Lock with your face or fingerprint (GD, 2026-12-14: "we use only bio") ----------
     A passkey made on this phone (WebAuthn, platform authenticator, user verification required). The phone checks the
     face or fingerprint; TruDaze only learns "yes". Nothing is sent anywhere: the passkey's id stays on this phone, and
     unlocking is checked here. It locks the screen; the marks themselves are in the phone's own storage. */
  var LOCK_KEY = 'tdz-lock';
  /* Up to two passkeys (GD, 2026-12-14: "One is primary, whichever they want, and one is backup, whichever they want").
     Kept on this phone as [{ id, name, role: 'primary' | 'backup' }]. The phone decides face or fingerprint; a backup can
     be this device or a security key / another phone. Older single-key locks are read as the primary. */
  function locks() {
    var raw = ''; try { raw = store.getItem(LOCK_KEY) || ''; } catch (e) { return []; }
    if (!raw) return [];
    if (raw.charAt(0) !== '[') return [{ id: raw, name: 'This phone', role: 'primary', kind: 'platform' }];
    try { return JSON.parse(raw).filter(function (k) { return k && k.id; }).slice(0, 2); } catch (e) { return []; }
  }
  function saveLocks(list) { try { if (list.length) store.setItem(LOCK_KEY, JSON.stringify(list)); else store.removeItem(LOCK_KEY); } catch (e) { /* ignore */ } }
  function lockId() { return locks().length ? 'on' : ''; }
  function b64(buf) { var s = ''; new Uint8Array(buf).forEach(function (x) { s += String.fromCharCode(x); }); return btoa(s); }
  function unb64(t) { var s = atob(t), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function rand(n) { var u = new Uint8Array(n); crypto.getRandomValues(u); return u; }
  function canLock() {
    if (!window.PublicKeyCredential || !PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) return Promise.resolve(false);
    return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(function () { return false; });
  }
  /* GD, 2026-12-19, after his iPhone showed "Scan QR Code ... sign in to trudaze.com" instead of Face ID: "It cannot be
     like this for others." TruDaze never puts its people through a sign-in runaround. So the lock asks ONLY for the key
     on this phone (transport 'internal', hint 'client-device', the RP ID of the site it runs on). It never names a key
     without its transport and never allows the cross-device (hybrid, QR) path. If this phone holds no TruDaze key, or
     the person cancels, they land on "This phone needs its key" (one tap, face or fingerprint) and never on a sign-in
     sheet. A security key or another phone is used only when the person chose that backup and taps for it. */
  var PHONE_ONLY = ['internal'];
  var OTHER_DEVICE = ['usb', 'nfc', 'ble'];
  function rpId() { return location.hostname; }
  function keyDesc(k) { return { type: 'public-key', id: unb64(k.id), transports: k.kind === 'cross-platform' ? OTHER_DEVICE : PHONE_ONLY }; }
  /* which: 'here' (default) asks only for this phone's key; 'backup' only for a security key the person chose. */
  function askFace(which) {
    var backup = which === 'backup';
    var list = locks().filter(function (k) { return backup ? k.kind === 'cross-platform' : k.kind !== 'cross-platform'; });
    if (!list.length) { var e = new Error('This phone holds no TruDaze key.'); e.name = 'NotAllowedError'; return Promise.reject(e); }
    return navigator.credentials.get({ publicKey: {
      challenge: rand(32), rpId: rpId(), allowCredentials: list.map(keyDesc), userVerification: 'required', timeout: 60000,
      hints: backup ? ['security-key'] : ['client-device']
    } });
  }
  /* One stable user id per phone, so making the key again replaces the old one in the phone's Passwords instead of
     piling up copies. Kept on this phone only. */
  function lockUser() {
    var u = ''; try { u = store.getItem('tdz-lock-user') || ''; } catch (e) { /* ignore */ }
    if (!u) { u = b64(rand(16)); try { store.setItem('tdz-lock-user', u); } catch (e) { /* ignore */ } }
    return unb64(u);
  }
  /* A passkey held by the phone itself (platform authenticator, discoverable: residentKey required), so on an iPhone it is
     kept by the phone's own Passwords (iCloud Keychain) and survives. exclude: false when making this phone's key again. */
  function makeKey(where, exclude) {
    var here = where === 'platform';
    return navigator.credentials.create({ publicKey: {
      challenge: rand(32), rp: { name: 'TruDaze', id: rpId() },
      user: { id: here ? lockUser() : rand(16), name: 'TruDaze on this phone', displayName: 'TruDaze' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      excludeCredentials: exclude === false ? [] : locks().map(keyDesc),
      authenticatorSelection: { authenticatorAttachment: where, userVerification: 'required', residentKey: 'required', requireResidentKey: true },
      hints: here ? ['client-device'] : ['security-key'], attestation: 'none', timeout: 60000
    } });
  }
  function renderLock() {
    canLock().then(function (ok) {
      var list = locks();
      $('lock-box').hidden = !ok && !list.length;
      $('lock-state').textContent = list.length ? 'On. TruDaze opens only with your face or fingerprint.' + (list.length < 2 ? ' Add a backup below.' : '') : 'Off. Turn it on, and TruDaze opens only with your face or fingerprint. No password, ever.';
      $('lock-on').hidden = list.length > 0;
      $('lock-add-backup').hidden = list.length !== 1;
      /* This device already holds the first passkey: a second one here would be the same lock, so offer only another device. */
      $('backup-here').hidden = list.some(function (k) { return k.kind !== 'cross-platform'; });
      var ul = $('lock-keys'); ul.textContent = '';
      list.forEach(function (k, i) {
        var li = el('li', {}, [el('span', { class: 'who', text: (k.role === 'primary' ? 'Primary: ' : 'Backup: ') + k.name })]);
        if (list.length === 2 && k.role !== 'primary') {
          var up = el('button', { type: 'button', class: 'btn s', text: 'Make this the primary' });
          up.addEventListener('click', function () { saveLocks(list.map(function (z, j) { return { id: z.id, name: z.name, kind: z.kind, role: j === i ? 'primary' : 'backup' }; })); renderLock(); note('Switched. ' + k.name + ' is now the primary.'); });
          li.appendChild(up);
        }
        if (list.length === 2) {
          var rm = el('button', { type: 'button', class: 'btn s', text: 'Remove' });
          rm.addEventListener('click', function () {
            askFace().then(function () { var rest = list.filter(function (z, j) { return j !== i; }); rest[0].role = 'primary'; saveLocks(rest); renderLock(); note('Removed. ' + rest[0].name + ' is the primary.'); })
              .catch(function () { note('Not changed.', true); });
          });
          li.appendChild(rm);
        }
        ul.appendChild(li);
      });
    });
  }
  function addKey(where, role, name) {
    makeKey(where).then(function (c) {
      var list = locks(); list.push({ id: b64(c.rawId), name: name, role: role, kind: where }); saveLocks(list);
      renderLock(); note(role === 'primary' ? 'Locked. From now on, TruDaze opens with your face or fingerprint. You can add a backup.' : 'Backup added: ' + name + '.');
    }).catch(function () { note('Nothing was added. Nothing changed.', true); });
  }
  $('lock-on').addEventListener('click', function () { addKey('platform', 'primary', 'Face or fingerprint on this device'); });
  $('backup-here').addEventListener('click', function () { addKey('platform', 'backup', 'This device (face or fingerprint)'); });
  $('backup-key').addEventListener('click', function () { addKey('cross-platform', 'backup', 'Security key or another phone'); });
  /* No "turn off the lock": GD, 2026-12-15, the lock is always on and is the only way in. */
  var mustLockNext = null;
  /* A phone or a computer? The words and the steps follow the device (GD's review, 2026-12-18): a computer is never
     told "this phone" or given only phone steps. */
  var KIND = T.deviceKind(navigator.userAgent, navigator.maxTouchPoints);
  var DEV = T.isComputer(KIND) ? 'computer' : (KIND === 'ipad' || KIND === 'android-tablet' ? 'tablet' : 'phone');
  function deviceSteps(box) {
    var pc = DEV === 'computer', one = KIND === 'windows' || KIND === 'mac';
    [].slice.call(box.querySelectorAll('[data-device]')).forEach(function (p) {
      var d = p.getAttribute('data-device');
      p.hidden = pc ? !(d === 'computer' || (one ? d === KIND : d === 'windows' || d === 'mac')) : !(d === 'phone' || d === 'android');
    });
  }
  function deviceWords() {
    [].slice.call(document.querySelectorAll('.dev-checks')).forEach(function (p) { p.textContent = 'Your ' + DEV + ' checks your face or fingerprint. TruDaze never sees it.'; });
    $('setup-nolock-title').textContent = 'This ' + DEV + ' has no face or fingerprint set up yet.';
    deviceSteps($('setup-nolock')); deviceSteps($('must-nolock')); deviceSteps($('needkey-nolock'));
  }
  /* GD, 2026-12-19, "Yes add that line": on an iPhone only (from the user agent), where to save the key, so it stays in
     the phone's own Passwords and Face ID finds it next time. */
  [].slice.call(document.querySelectorAll('.iphone-save')).forEach(function (p) { p.hidden = KIND !== 'iphone'; });
  deviceWords();
  function renderMustLock() {
    canLock().then(function (ok) {
      $('must-lock').hidden = !ok; $('must-nolock').hidden = ok;
      $('must-lock-why').textContent = ok ? 'Your ' + DEV + ' checks your face or fingerprint. TruDaze never sees it.'
        : DEV === 'computer' ? 'This computer has no face or fingerprint set up yet. Turn on Windows Hello or Touch ID in the computer\u2019s settings, then open TruDaze again.'
        : 'This ' + DEV + ' has no face or fingerprint set up yet. Turn on Face ID or fingerprint in your ' + DEV + '\u2019s Settings, then open TruDaze again.';
    });
  }
  $('must-lock-again').addEventListener('click', function () { renderMustLock(); });
  $('must-lock').addEventListener('click', function () {
    makeKey('platform').then(function (c) {
      saveLocks([{ id: b64(c.rawId), name: 'Face or fingerprint on this device', role: 'primary', kind: 'platform' }]);
      var n = mustLockNext || 'today'; mustLockNext = null; note('Locked. From now on, only your face or fingerprint opens TruDaze.'); show(n); if (n === 'today') refresh();
    }).catch(function () { note('Not locked yet. Tap the button to try again.', true); });
  });
  var lockedNext = null;
  function opened() { var n = lockedNext; lockedNext = null; note(''); show(n || 'today'); if (n === 'today') refresh(); }
  /* No key on this phone, or the person cancelled: never a dead end, never a sign-in sheet. */
  $('unlock').addEventListener('click', function () {
    askFace('here').then(opened).catch(function () { note(''); show('needkey'); });
  });
  function renderNeedKey() {
    $('needkey-title').textContent = 'This ' + DEV + ' needs its key.';
    $('needkey-backup').hidden = !locks().some(function (k) { return k.kind === 'cross-platform'; });
    /* No face or fingerprint on this phone at all: the recorded way (GD, 2026-12-15): how to turn it on, then Try again.
       The lock stays required, so there is a way through without a way around. */
    canLock().then(function (ok) { $('needkey-go').hidden = !ok; $('needkey-nolock').hidden = ok; });
  }
  /* Their marks are on the phone already: a new key for this phone replaces this phone's old one; nothing is lost. */
  $('needkey-go').addEventListener('click', function () {
    makeKey('platform', false).then(function (c) {
      var others = locks().filter(function (k) { return k.kind === 'cross-platform'; }).map(function (k) { return { id: k.id, name: k.name, kind: k.kind, role: 'backup' }; });
      saveLocks([{ id: b64(c.rawId), name: 'Face or fingerprint on this device', role: 'primary', kind: 'platform' }].concat(others).slice(0, 2));
      opened();
    }).catch(function () { note('Not set up yet. Tap the big button to try again.', true); });
  });
  $('needkey-backup').addEventListener('click', function () {
    askFace('backup').then(opened).catch(function () { note('Not opened. You can set up this ' + DEV + '\u2019s key with the big button.', true); });
  });
  $('needkey-again').addEventListener('click', function () {
    canLock().then(function (ok) { if (!ok) note('Still no face or fingerprint on this ' + DEV + '. Turn one on in ' + (DEV === 'computer' ? 'the computer\u2019s settings' : 'Settings') + ', then tap Try again.', true); else { note(''); renderNeedKey(); } });
  });

  /* ---------- Step 1 of setup: the lock first (GD, 2026-12-15). A phone with no face or fingerprint set up is
     told how to turn it on, then Try again; the lock stays required, so there is a way through without a way around. */
  function renderSetupLock() {
    var on = !!lockId();
    $('setup-locked').hidden = !on; $('lock-next').hidden = !on; $('setup-lock').hidden = on; $('setup-nolock').hidden = true;
    if (on) return;
    canLock().then(function (ok) { $('setup-lock').hidden = !ok; $('setup-nolock').hidden = ok; });
  }
  $('setup-lock').addEventListener('click', function () {
    makeKey('platform').then(function (c) {
      saveLocks([{ id: b64(c.rawId), name: 'Face or fingerprint on this device', role: 'primary', kind: 'platform' }]);
      note('Locked. From now on, only your face or fingerprint opens TruDaze.'); show('step2');
    }).catch(function () { note('Not locked yet. Tap the button to try again.', true); });
  });
  $('setup-lock-again').addEventListener('click', function () {
    canLock().then(function (ok) { if (!ok) note('Still no face or fingerprint on this ' + DEV + '. Turn one on in ' + (DEV === 'computer' ? 'the computer\u2019s settings' : 'Settings') + ', then tap Try again.', true); else { note(''); renderSetupLock(); } });
  });
  $('lock-next').addEventListener('click', function () { note(''); show('step2'); });

  /* ---------- start ---------- */
  var resume = T.takeResume(store);
  tick();
  var appsAgain = setup.done && !resume ? T.Apps.resume(apps) : '';
  if (lockId() && setup.done) { lockedNext = T.firstScreen(setup, resume); show('lock'); }
  else show(T.firstScreen(setup, resume));
  /* Opened again in the middle of "Your apps, one at a time" (a phone can reload the app while the person is in
     Calendar copying a link): back to the same card or link step, through the lock like everything else. */
  if (appsAgain) { if (current === 'lock' || current === 'needkey') lockedNext = appsAgain; else if (current === 'mustlock') mustLockNext = appsAgain; else show(appsAgain); }
  if (pending) note(pending[0], pending[1]);
  refresh().then(function () {
    if (justConnected && msAccount()) { setup.calendar = 'connected'; setup.email = 'connected'; save(); }
  });
  /* Works with no signal: the service worker keeps the app's own files (never anything personal). */
  if ('serviceWorker' in navigator) { try { navigator.serviceWorker.register('/sw.js'); } catch (e) { /* ignore */ } }
})();
