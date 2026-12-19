/* TruDaze home-screen app: the plain rules, with no screen code, so the tests can check them.
   Loaded by /app/ before app.js. Everything typed in setup is kept on this phone only
   (localStorage, key "tdz-setup"); so are the body marks (key "tdz-body"). */
(function (root) {
  'use strict';

  var NORMAL = { label: 'Normal, Illinois', lat: 40.5142, lon: -88.9906 };
  var KEY = 'tdz-setup';
  var RESUME = 'tdz-resume';
  var STEPS = 5;

  function greeting(hour) {
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }

  function hello(hour, name) {
    var n = String(name || '').trim();
    return greeting(hour) + (n ? ', ' + n : '') + '.';
  }

  /* WMO weather codes (Open-Meteo), in plain words. */
  function weatherWord(code) {
    var c = Number(code);
    if (c === 0) return 'Clear';
    if (c === 1) return 'Mostly clear';
    if (c === 2) return 'Partly cloudy';
    if (c === 3) return 'Cloudy';
    if (c === 45 || c === 48) return 'Fog';
    if (c >= 51 && c <= 57) return 'Drizzle';
    if (c === 66 || c === 67) return 'Freezing rain';
    if ((c >= 61 && c <= 65) || (c >= 80 && c <= 82)) return 'Rain';
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'Snow';
    if (c >= 95 && c <= 99) return 'Thunderstorms';
    return '';
  }

  function round2(x) { return Math.round(Number(x) * 100) / 100; }

  /* The only thing sent for the weather: the town's map position. */
  function forecastUrl(town) {
    var t = town || NORMAL;
    return 'https://api.open-meteo.com/v1/forecast?latitude=' + Number(t.lat) + '&longitude=' + Number(t.lon) +
      '&current=temperature_2m,weather_code,is_day' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
      '&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=auto&forecast_days=4';
  }

  /* Finding a typed town: only the words typed in the town box are sent. */
  function geocodeUrl(words) {
    return 'https://geocoding-api.open-meteo.com/v1/search?count=4&language=en&format=json&name=' + encodeURIComponent(String(words || '').trim().slice(0, 80));
  }


  /* A town typed however a person types it: "Normal Illinois", "Normal, IL", "normal il". The weather service matches
     place names only, so the state is taken off the words and used to put that state's town first
     (GD, 2026-12-14, Round 1). Answers the searches to try, in order. */
  var STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
    DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
    KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan',
    MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire',
    NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
    OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee',
    TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', DC: 'District of Columbia' };
  function townTries(words) {
    var w = String(words || '').replace(/[.]/g, ' ').replace(/\s+/g, ' ').trim();
    var state = '', name = w;
    var parts = w.split(',');
    if (parts.length > 1) { name = parts[0].trim(); state = parts.slice(1).join(' ').trim(); }
    else {
      var lower = w.toLowerCase();
      Object.keys(STATES).forEach(function (ab) {
        var full = STATES[ab].toLowerCase();
        if (!state && lower.length > full.length + 1 && lower.slice(-full.length - 1) === ' ' + full) { state = STATES[ab]; name = w.slice(0, -full.length - 1).trim(); }
      });
      var m = !state && w.match(/^(.+)\s([A-Za-z]{2})$/);
      if (m && STATES[m[2].toUpperCase()]) { name = m[1].trim(); state = m[2]; }
    }
    if (state && STATES[state.toUpperCase()]) state = STATES[state.toUpperCase()];
    var out = [{ name: name, state: state }];
    if (name !== w) out.push({ name: w, state: '' });
    var first = name.split(' ')[0];
    if (first && first !== name) out.push({ name: first, state: state });
    return out;
  }
  function preferState(list, state) {
    if (!state) return list;
    var s = state.toLowerCase();
    return list.slice().sort(function (a, b) { return (String(b.admin1 || '').toLowerCase() === s) - (String(a.admin1 || '').toLowerCase() === s); });
  }
  function townFromPlace(p) {
    var where = [p.name, p.admin1].filter(Boolean).join(', ');
    if (p.country_code && p.country_code !== 'US' && p.country) where += ', ' + p.country;
    return { label: where, lat: round2(p.latitude), lon: round2(p.longitude) };
  }

  /* "Use where I am": the phone's position, rounded to about a kilometer before it is kept or sent. */
  function townFromPosition(lat, lon) {
    return { label: 'Where you are', lat: round2(lat), lon: round2(lon) };
  }

  /* "Use where I am", with the town's name (GD's review, 2026-12-18): the rounded position is matched on the phone
     against src/app/places.json (every US town from the Census, fetched whole from our own site, so nothing about
     where he is goes with it). Rows are [name, state, lat*100, lon*100, radius in tenths of a km]. The town he is
     in, or the nearest, counting each town's size; past 15 km it says "Near"; past 40 km, or outside the US, the
     position keeps the plain words "Where you are". */
  function townNear(places, lat, lon) {
    var here = townFromPosition(lat, lon), best = null, bestKm = Infinity;
    (places || []).forEach(function (r) {
      if (!r || Math.abs(r[2] / 100 - here.lat) > 1 || Math.abs(r[3] / 100 - here.lon) > 1.4) return;
      var km = distanceKm(here, { lat: r[2] / 100, lon: r[3] / 100 }) - (Number(r[4]) || 0) / 10;
      if (km < bestKm) { best = r; bestKm = km; }
    });
    if (!best || bestKm > 40) return here;
    var where = String(best[0]) + ', ' + (STATES[best[1]] || (best[1] === 'PR' ? 'Puerto Rico' : best[1]));
    return { label: (bestKm > 15 ? 'Near ' : '') + where, lat: here.lat, lon: here.lon };
  }

  /* What kind of device this is, so a screen says "this phone" or "this computer" and gives the right steps
     (GD's review, 2026-12-18). An iPad that calls itself a Mac is told apart by its touch screen. */
  function deviceKind(ua, touchPoints) {
    var u = String(ua || '');
    if (/iPhone|iPod/.test(u)) return 'iphone';
    if (/iPad/.test(u) || (/Macintosh/.test(u) && Number(touchPoints) > 1)) return 'ipad';
    if (/Android/.test(u)) return /Mobile/.test(u) ? 'android' : 'android-tablet';
    if (/Macintosh|Mac OS X/.test(u)) return 'mac';
    if (/Windows/.test(u)) return 'windows';
    if (/CrOS/.test(u)) return 'chromebook';
    return 'computer';
  }
  function isComputer(kind) { return ['mac', 'windows', 'chromebook', 'computer'].indexOf(kind) >= 0; }

  function distanceKm(a, b) {
    var R = 6371, rad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  /* Bloomington-Normal happenings only make sense for a town nearby. */
  function nearNormal(town) {
    if (!town || !isFinite(town.lat) || !isFinite(town.lon)) return false;
    return distanceKm(town, NORMAL) <= 30;
  }

  /* The towns whose own public calendar TruDaze reads (the same list as api/_lib/local.js AREAS;
     a test keeps the two the same). Town events show only for a town within 30 km of one of them.
     Anywhere else there is no town section, and no screen offers one. */
  var AREAS = [
    { id: 'normal', name: 'Bloomington-Normal', lat: 40.5142, lon: -88.9906, source: "the Town of Normal's public calendar" },
    { id: 'fairbury', name: 'Fairbury', lat: 40.7473, lon: -88.5131, source: "the City of Fairbury's public event calendar" }
  ];
  function areaFor(town) {
    if (!town || !isFinite(town.lat) || !isFinite(town.lon)) return null;
    var best = null, bestKm = 30;
    AREAS.forEach(function (a) { var km = distanceKm(town, a); if (km <= bestKm) { best = a; bestKm = km; } });
    return best;
  }

  /* Town events that are not over: a timed event from two hours before now, an all-day one through its own day
     (the same rule as api/_lib/local.js thisWeek, so a kept copy never shows what is already past). */
  function notOver(events, now) {
    var today = new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
    return (events || []).filter(function (e) {
      if (!e || !e.start) return true;
      if (e.time === 'All day') return String(e.start).slice(0, 10) >= today;
      return new Date(e.start).getTime() >= now - 2 * 36e5;
    });
  }

  /* Open-Meteo's answer, in the shape the screen shows. Nothing is filled in that it did not give. */
  function readWeather(j) {
    if (!j || !j.current || !j.daily || !j.daily.time) return null;
    var d = j.daily;
    var days = [];
    for (var i = 0; i < d.time.length && i < 4; i++) {
      days.push({ date: d.time[i], word: weatherWord(d.weather_code[i]), high: Math.round(d.temperature_2m_max[i]), low: Math.round(d.temperature_2m_min[i]), rain: d.precipitation_probability_max ? d.precipitation_probability_max[i] : null });
    }
    if (!days.length || !isFinite(j.current.temperature_2m)) return null;
    return { now: Math.round(j.current.temperature_2m), word: weatherWord(j.current.weather_code), today: days[0], next: days.slice(1, 4) };
  }

  function dayName(isoDate) {
    var p = String(isoDate).split('-');
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12));
    return d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  }

  /* What he allows TruDaze to use (GD, 2026-12-14, Round 3: one approval, he picks which). Town events are public and on by default. */
  function blankAllow() { return { events: true, calendar: false, mail: false }; }
  /* GD, 2026-12-15: the town starts blank; each person picks their own. NORMAL stays only as the fallback for the
     weather call, and townSet says whether this person has picked one. */
  function blankSetup() { return { name: '', town: NORMAL, townSet: false, calendar: '', email: '', done: false, allow: blankAllow() }; }

  function loadSetup(store) {
    try {
      var s = JSON.parse(store.getItem(KEY) || 'null');
      if (!s || typeof s !== 'object') return blankSetup();
      var b = blankSetup();
      return {
        name: typeof s.name === 'string' ? s.name.slice(0, 40) : b.name,
        town: s.town && isFinite(s.town.lat) && isFinite(s.town.lon) && s.town.label ? { label: String(s.town.label).slice(0, 80), lat: Number(s.town.lat), lon: Number(s.town.lon) } : b.town,
        townSet: s.townSet === true || s.done === true,
        calendar: s.calendar === 'connected' || s.calendar === 'skipped' ? s.calendar : '',
        email: s.email === 'connected' || s.email === 'skipped' ? s.email : '',
        done: s.done === true,
        doneAt: isFinite(s.doneAt) && s.doneAt > 0 ? Number(s.doneAt) : 0,
        weekAnswer: s.weekAnswer === 'keep' ? 'keep' : '',
        allow: s.allow && typeof s.allow === 'object' ? { events: s.allow.events !== false, calendar: s.allow.calendar === true, mail: s.allow.mail === true } : blankAllow()
      };
    } catch (e) { return blankSetup(); }
  }

  function saveSetup(store, s) {
    try { store.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private mode: setup simply asks again */ }
  }

  /* After Microsoft sends him back, setup carries on at the step after the one he left. */
  function setResume(store, step) { try { store.setItem(RESUME, String(step)); } catch (e) { /* ignore */ } }
  function takeResume(store) {
    try {
      var n = Number(store.getItem(RESUME));
      store.removeItem(RESUME);
      return n >= 1 && n <= STEPS ? n : 0;
    } catch (e) { return 0; }
  }

  function progress(step) { return 'Step ' + step + ' of ' + STEPS; }

  /* Where the app opens: setup the first time, the Today screen after that. */
  function firstScreen(setup, resume) {
    if (resume) return 'step' + resume;
    return setup.done ? 'today' : 'welcome';
  }

  /* ---------- My calendar by link (GD, 2026-12-19: "Build the calendar link") ----------
     The private ICS link Outlook gives when a calendar is published. Kept on this phone only (localStorage
     "tdz-mycal"); removing it here takes it off the phone. */
  var MYCAL_KEY = 'tdz-mycal';
  /* The link as pasted, or '' when it is not a calendar link TruDaze can read (https, or webcal read as https). */
  function cleanLink(raw) {
    var s = String(raw == null ? '' : raw).trim().replace(/^webcals?:\/\//i, 'https://');
    if (!s || s.length > 2000 || /\s/.test(s) || !/^https:\/\/[^\/?#]+\.[^\/?#]+/i.test(s)) return '';
    return s;
  }
  function loadLink(store) { try { return cleanLink(store.getItem(MYCAL_KEY) || ''); } catch (e) { return ''; } }
  function saveLink(store, link) { var s = cleanLink(link); if (!s) return false; try { store.setItem(MYCAL_KEY, s); return true; } catch (e) { return false; } }
  function eraseLink(store) { try { store.removeItem(MYCAL_KEY); } catch (e) { /* ignore */ } }
  /* Today's events from Outlook sign-in and from the calendar link, as one list: each once (same words, same start),
     whole-day events first, then by time. */
  function mergeEvents(a, b) {
    var seen = {}, out = [];
    (a || []).concat(b || []).forEach(function (e) {
      if (!e || !e.title || !e.start) return;
      var key = String(e.title).toLowerCase().replace(/\s+/g, ' ').trim() + '|' + (e.allDay ? 'day' + String(e.start).slice(0, 10) : new Date(e.start).getTime());
      if (seen[key]) return;
      seen[key] = true;
      out.push(e);
    });
    return out.sort(function (x, y) { return (y.allDay ? 1 : 0) - (x.allDay ? 1 : 0) || String(x.start).localeCompare(String(y.start)); });
  }
  var MyCal = { KEY: MYCAL_KEY, clean: cleanLink, load: loadLink, save: saveLink, erase: eraseLink, merge: mergeEvents };

  /* ---------- Your apps, one at a time (GD, 2026-12-19: "Yes, build the one-at-a-time setup") ----------
     GD: "why can't the phone identify all the different potential applications that are used commonly or even
     uncommonly and present them in order of priority and make it as simple as possible to go one by one?"
     A phone does not let a website see which apps are on it, so TruDaze asks, one app per screen, most common first
     for this kind of phone. Only apps a "Yes" can truly add are asked: calendars that give a link TruDaze reads
     (the "Add my calendar by link" flow). Contacts, Reminders, Health and mail apps are not asked: a phone lets no
     website into them, and Outlook mail needs the Microsoft sign-in, which is not switched on.
     Progress is kept on this phone only (localStorage "tdz-apps"), never sent. */
  var APPS_KEY = 'tdz-apps';
  var APPS = {
    apple: { id: 'apple', name: 'Apple Calendar', q: 'Do you use Apple Calendar?' },
    google: { id: 'google', name: 'Google Calendar', q: 'Do you use Google Calendar?' },
    outlook: { id: 'outlook', name: 'Outlook Calendar', q: 'Do you use Outlook Calendar?' },
    other: { id: 'other', name: 'another calendar', q: 'Do you follow another calendar?', more: 'A school, team, club or church calendar that offers a Subscribe or iCal link.' }
  };
  /* Most common first, for this kind of device (T.deviceKind). */
  function appsFor(kind) {
    if (kind === 'iphone' || kind === 'ipad' || kind === 'mac') return ['apple', 'google', 'outlook', 'other'];
    if (kind === 'android' || kind === 'android-tablet' || kind === 'chromebook') return ['google', 'outlook', 'other'];
    return ['outlook', 'google', 'other'];
  }
  function blankApps() { return { at: 0, ans: {}, open: false, link: '', done: false, hide: false }; }
  function loadApps(store) {
    var b = blankApps();
    try {
      var s = JSON.parse(store.getItem(APPS_KEY) || 'null');
      if (!s || typeof s !== 'object') return b;
      var ans = {};
      Object.keys(APPS).forEach(function (id) { var v = s.ans && s.ans[id]; if (v === 'yes' || v === 'skip') ans[id] = v; });
      return {
        at: Math.max(0, Math.min(9, Math.floor(Number(s.at)) || 0)), ans: ans, open: s.open === true,
        link: APPS[s.link] ? s.link : '', done: s.done === true, hide: s.hide === true
      };
    } catch (e) { return b; }
  }
  function saveApps(store, a) { try { store.setItem(APPS_KEY, JSON.stringify(a)); } catch (e) { /* private mode: it simply asks again */ } }
  /* Where to pick up when the app opens again in the middle (a phone can reload a home-screen app while the person
     is in Calendar copying a link): the link step, the card, or nowhere. */
  function appsResume(a) { return !a.open || a.done ? '' : a.link ? 'mycal' : 'apps'; }
  /* "2 of 4". */
  function appsStep(a, order) { return Math.min(a.at, order.length - 1) + 1 + ' of ' + order.length; }
  /* The exact short steps to get each calendar's link, for this kind of phone. Outlook's are the ones already on
     the "Add my calendar by link" screen. */
  function appSteps(id, kind) {
    var iphone = kind === 'iphone' || kind === 'ipad' || kind === 'mac', android = kind === 'android' || kind === 'android-tablet';
    if (id === 'apple') return {
      steps: ['On your iPhone, open the *Calendar* app. Tap *Calendars* at the bottom.',
        'Tap the *\u24D8* next to your calendar.',
        'Turn on *Public Calendar*. Tap *Share Link*, then *Copy*.',
        'Come back to TruDaze. Press and hold the box below, tap *Paste*, then *Save my calendar link*.'],
      note: 'No Public Calendar switch? That calendar is kept only on the phone, not in iCloud, and this way will not work for it.'
    };
    if (id === 'google') return {
      steps: [(iphone ? 'Open *Safari*' : android ? 'Open *Chrome*' : 'Open your web browser') + ', go to *calendar.google.com*, and sign in.',
        iphone ? 'In the address bar, tap the page menu (\u2261 or aA), then *Request Desktop Website*.' : android ? 'Tap the *three dots* (\u22EE), then *Desktop site*.' : '',
        'Tap the gear, then *Settings*. On the left, under *Settings for my calendars*, tap your calendar.',
        'Scroll to *Integrate calendar*. Copy the *Secret address in iCal format*.',
        'Come back to TruDaze. Press and hold the box below, tap *Paste*, then *Save my calendar link*.'].filter(Boolean),
      note: 'Easier on a computer: do these steps there, email the link to yourself, and copy it from that email on this phone. A work or school Google account may have this switched off.'
    };
    if (id === 'other') return {
      steps: ['On that calendar\u2019s website, find *Subscribe*, *iCal* or *ICS*.',
        android ? 'Press and hold that link, then tap *Copy link address*.' : 'Press and hold that link, then tap *Copy Link*.',
        'Come back to TruDaze. Press and hold the box below, tap *Paste*, then *Save my calendar link*.'],
      note: 'A link that starts with webcal:// works too.'
    };
    return null; /* outlook: the steps already on the screen */
  }
  var Apps = { KEY: APPS_KEY, LIST: APPS, order: appsFor, blank: blankApps, load: loadApps, save: saveApps, resume: appsResume, step: appsStep, steps: appSteps };

  /* ---------- Body: one day's marks, kept on this phone only (localStorage "tdz-body") ----------
     A day is the phone's own local date, so a new day starts at local midnight. Nothing here builds a
     request: the marks are read and written only through the store handed in. */
  var BODY_KEY = 'tdz-body';
  /* The approved body map (GD, 2026-12-15: "Yes, this is the level of detail I want.", k-kut
     docs/trudaze/BODY-MAP-APPROVED-2026-12-15.html): its names, front and back, each side-aware. Redrawn so every spot
     is 56 points or more each way on an iPhone (GD, 2026-12-19: "Wording yes redraw map"). A spot on both views
     (shoulder, upper arm, elbow, forearm, wrist, hand, ankle) is one spot: same mark on both. */
  var ZONES = [
    { id: 'head', label: 'Head' }, { id: 'face', label: 'Face (eyes, nose, mouth, jaw)' }, { id: 'neck', label: 'Neck' },
    { id: 'head-back', label: 'Back of head' }, { id: 'neck-back', label: 'Back of neck' },
    { id: 'shoulder-r', label: 'Right shoulder' }, { id: 'shoulder-l', label: 'Left shoulder' },
    { id: 'chest-r', label: 'Right chest' }, { id: 'chest-l', label: 'Left chest' },
    { id: 'shoulder-blade-l', label: 'Left shoulder blade' }, { id: 'shoulder-blade-r', label: 'Right shoulder blade' },
    { id: 'belly-upper', label: 'Upper belly' }, { id: 'belly-lower', label: 'Lower belly' },
    { id: 'middle-back', label: 'Middle back' }, { id: 'lower-back', label: 'Lower back' },
    { id: 'hip-r', label: 'Right hip' }, { id: 'hip-l', label: 'Left hip' }, { id: 'groin', label: 'Groin' },
    { id: 'buttock-l', label: 'Left buttock' }, { id: 'buttock-r', label: 'Right buttock' },
    { id: 'upper-arm-r', label: 'Right upper arm' }, { id: 'upper-arm-l', label: 'Left upper arm' },
    { id: 'elbow-r', label: 'Right elbow' }, { id: 'elbow-l', label: 'Left elbow' },
    { id: 'forearm-r', label: 'Right forearm' }, { id: 'forearm-l', label: 'Left forearm' },
    { id: 'wrist-r', label: 'Right wrist' }, { id: 'wrist-l', label: 'Left wrist' },
    { id: 'hand-r', label: 'Right hand and fingers' }, { id: 'hand-l', label: 'Left hand and fingers' },
    { id: 'thigh-r', label: 'Right thigh' }, { id: 'thigh-l', label: 'Left thigh' },
    { id: 'thigh-back-l', label: 'Left back of thigh' }, { id: 'thigh-back-r', label: 'Right back of thigh' },
    { id: 'knee-r', label: 'Right knee' }, { id: 'knee-l', label: 'Left knee' },
    { id: 'knee-back-l', label: 'Left back of knee' }, { id: 'knee-back-r', label: 'Right back of knee' },
    { id: 'shin-r', label: 'Right shin' }, { id: 'shin-l', label: 'Left shin' },
    { id: 'calf-l', label: 'Left calf' }, { id: 'calf-r', label: 'Right calf' },
    { id: 'ankle-r', label: 'Right ankle' }, { id: 'ankle-l', label: 'Left ankle' },
    { id: 'foot-r', label: 'Right foot and toes' }, { id: 'foot-l', label: 'Left foot and toes' },
    { id: 'heel-l', label: 'Left heel' }, { id: 'heel-r', label: 'Right heel' }
  ];
  /* Spots of the old 22-spot picture (2026-12-13 to 2026-12-19) that are not on the approved map by the same meaning.
     Days already marked with them keep them, under their old words, in History, on the doctor page and in a saved
     copy; they are not drawn and cannot be newly marked. Nothing a person marked is lost. */
  var OLD_ZONES = [
    { id: 'jaw', label: 'Jaw / teeth' }, { id: 'upper-back', label: 'Upper back' }, { id: 'chest', label: 'Chest' },
    { id: 'stomach', label: 'Stomach' }, { id: 'hips', label: 'Hips' }, { id: 'arm-l', label: 'Left arm' }, { id: 'arm-r', label: 'Right arm' }
  ];
  /* The ready-made chips are general labels on purpose (GD, 2026-12-14: "We don't see or use data ... general
     labels on the public site; your own words go in + Add my own on your phone only"). Anything that is one
     person's own is added on the phone with "+ Add my own" and kept there (b.custom), never in this file. */
  var SYMPTOMS = [
    { id: 'pain', label: 'Pain' }, { id: 'stiff', label: 'Stiffness' }, { id: 'tired', label: 'Tired' },
    { id: 'headache', label: 'Headache' }, { id: 'dizzy', label: 'Dizzy' }, { id: 'sleep', label: 'Bad sleep' },
    { id: 'stomach', label: 'Upset stomach' }, { id: 'restless', label: 'Restless' }
  ];
  var HELPED = [
    { id: 'rest', label: 'Rest' }, { id: 'meds', label: 'Medicine' }, { id: 'moved', label: 'Moved or stretched' },
    { id: 'food', label: 'Food or drink' }, { id: 'quiet', label: 'Quiet time' }
  ];
  var CUSTOM_MAX = 40, CUSTOM_ID = /^c-[a-z0-9]{4,24}$/;
  var KINDS = { spots: ZONES, sym: SYMPTOMS, help: HELPED };
  var DAY_RE = /^\d{4}-\d\d-\d\d$/;

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  /* The phone's local date, "2026-12-13". */
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  /* Noon, so a daylight-saving change never moves a day. */
  function keyDate(k) { var p = String(k).split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function addDays(k, n) { var d = keyDate(k); d.setDate(d.getDate() + n); return dayKey(d); }
  /* Every item of a kind: the ready-made ones, then his own (a removed one of his own still counts in history). */
  function items(b, kind) {
    var own = kind === 'spots' ? OLD_ZONES : b && b.custom && b.custom[kind] || [];
    return (KINDS[kind] || []).concat(own);
  }
  /* The chips to show: his own removed ones are left out. */
  function chips(b, kind) { return items(b, kind).filter(function (x) { return !x.gone; }); }
  function known(kind, id, b) { return items(b, kind).some(function (x) { return x.id === id; }); }
  function labelOf(kind, id, b) { var x = items(b, kind).filter(function (z) { return z.id === id; })[0]; return x ? x.label : ''; }

  function blankBody() { return { v: 1, days: {}, custom: { sym: [], help: [] } }; }
  function cleanList(kind, list, b) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (id) { if (known(kind, id, b) && out.indexOf(id) < 0) out.push(id); });
    return out;
  }
  function cleanLabel(words) { return String(words == null ? '' : words).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CUSTOM_MAX); }
  function newId() { return 'c-' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
  /* "+ Add my own": typed once, kept on this phone. The same words again bring back the same chip. Answers its id, or ''. */
  function addCustom(b, kind, words) {
    if (kind !== 'sym' && kind !== 'help') return '';
    var label = cleanLabel(words);
    if (!label) return '';
    var low = label.toLowerCase();
    var same = items(b, kind).filter(function (x) { return x.label.toLowerCase() === low; })[0];
    if (same) { if (same.gone) delete same.gone; return same.id; }
    var id = newId();
    while (known(kind, id, b)) id = newId();
    b.custom[kind].push({ id: id, label: label });
    return id;
  }
  /* Taken off the buttons. Days already marked with it stay in history, under its words. */
  function removeCustom(b, kind, id) {
    var x = (b.custom[kind] || []).filter(function (z) { return z.id === id; })[0];
    if (!x) return false;
    x.gone = true;
    return true;
  }
  function customList(b) {
    var out = [];
    ['sym', 'help'].forEach(function (kind) { b.custom[kind].forEach(function (x) { if (!x.gone) out.push({ kind: kind, id: x.id, label: x.label }); }); });
    return out;
  }
  function loadBody(store) {
    var b = blankBody();
    try {
      var s = JSON.parse(store.getItem(BODY_KEY) || 'null');
      if (!s || typeof s !== 'object' || !s.days || typeof s.days !== 'object') return b;
      ['sym', 'help'].forEach(function (kind) {
        var list = s.custom && Array.isArray(s.custom[kind]) ? s.custom[kind] : [];
        list.forEach(function (x) {
          var label = x && cleanLabel(x.label);
          if (!x || !CUSTOM_ID.test(String(x.id)) || !label || known(kind, x.id, b)) return;
          b.custom[kind].push(x.gone === true ? { id: x.id, label: label, gone: true } : { id: x.id, label: label });
        });
      });
      Object.keys(s.days).forEach(function (k) {
        var d = s.days[k];
        if (!DAY_RE.test(k) || !d || typeof d !== 'object') return;
        var day = { rough: d.rough === true, spots: cleanList('spots', d.spots, b), sym: cleanList('sym', d.sym, b), help: cleanList('help', d.help, b) };
        if (day.rough || day.spots.length || day.sym.length || day.help.length) b.days[k] = day;
      });
    } catch (e) { /* unreadable: start empty */ }
    return b;
  }
  function saveBody(store, b) { try { var o = { v: b.v, days: b.days, custom: b.custom }; store.setItem(BODY_KEY, JSON.stringify(o)); } catch (e) { /* private mode: kept until the app closes */ } }
  function deleteBody(store) { try { store.removeItem(BODY_KEY); } catch (e) { /* ignore */ } }

  function dayOf(b, k) {
    var d = b.days[k];
    return { rough: !!(d && d.rough), spots: d ? d.spots.slice() : [], sym: d ? d.sym.slice() : [], help: d ? d.help.slice() : [] };
  }
  function slot(b, k) { return b.days[k] || (b.days[k] = { rough: false, spots: [], sym: [], help: [] }); }
  function tidy(b, k) { var d = b.days[k]; if (d && !d.rough && !d.spots.length && !d.sym.length && !d.help.length) delete b.days[k]; }
  /* Tap once: marked. Tap again: cleared. Answers whether it is now marked. */
  function toggleMark(b, k, kind, id) {
    if (!known(kind, id, b) || !DAY_RE.test(k)) return false;
    var d = slot(b, k), i = d[kind].indexOf(id);
    if (i < 0 && kind === 'spots' && OLD_ZONES.some(function (z) { return z.id === id; })) { tidy(b, k); return false; }
    if (i < 0) d[kind].push(id); else d[kind].splice(i, 1);
    tidy(b, k);
    return i < 0;
  }
  function toggleRough(b, k) {
    if (!DAY_RE.test(k)) return false;
    var d = slot(b, k); d.rough = !d.rough;
    var on = d.rough; tidy(b, k);
    return on;
  }
  /* Marks on a day: spots and symptoms (what helped is not a mark). */
  function markCount(b, k) { var d = b.days[k]; return d ? d.spots.length + d.sym.length : 0; }
  function dotSize(n) { return n <= 0 ? 0 : n <= 2 ? 1 : n <= 5 ? 2 : 3; }

  function ranked(b, kind, counts) {
    return items(b, kind).filter(function (x) { return counts[x.id] > 0; })
      .map(function (x, i) { return { id: x.id, label: x.label, n: counts[x.id], i: i }; })
      .sort(function (a, c) { return c.n - a.n || a.i - c.i; })
      .map(function (x) { return { id: x.id, label: x.label, n: x.n }; });
  }
  /* The last `days` days up to and including `endKey`: how many days each thing was marked. */
  function tally(b, endKey, days) {
    var c = { spots: {}, sym: {}, help: {} }, rough = 0, marked = 0;
    for (var i = 0; i < days; i++) {
      var d = b.days[addDays(endKey, -i)];
      if (!d) continue;
      if (d.rough) rough++;
      if (d.spots.length || d.sym.length) marked++;
      ['spots', 'sym', 'help'].forEach(function (kind) { d[kind].forEach(function (id) { c[kind][id] = (c[kind][id] || 0) + 1; }); });
    }
    var spots = ranked(b, 'spots', c.spots);
    return { from: addDays(endKey, -(days - 1)), to: endKey, days: days, rough: rough, marked: marked,
      spots: spots, sym: ranked(b, 'sym', c.sym), help: ranked(b, 'help', c.help), spotCounts: c.spots, max: spots.length ? spots[0].n : 0 };
  }

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  /* One month for the calendar strip: blank cells before the 1st, then one cell a day. */
  function monthCells(b, year, month, todayK) {
    var first = new Date(year, month, 1, 12), n = new Date(year, month + 1, 0, 12).getDate(), cells = [];
    for (var i = 0; i < first.getDay(); i++) cells.push(null);
    for (var day = 1; day <= n; day++) {
      var k = year + '-' + pad2(month + 1) + '-' + pad2(day), m = markCount(b, k);
      cells.push({ day: day, key: k, marks: m, size: dotSize(m), rough: dayOf(b, k).rough, today: k === todayK, future: k > todayK });
    }
    return { title: MONTHS[month] + ' ' + year, cells: cells };
  }
  function dateWords(k, withYear) {
    var p = String(k).split('-');
    return MONTHS[+p[1] - 1] + ' ' + (+p[2]) + (withYear ? ', ' + p[0] : '');
  }
  function rangeWords(from, to) {
    var sameYear = from.slice(0, 4) === to.slice(0, 4);
    return dateWords(from, !sameYear) + ' to ' + dateWords(to, true);
  }

  /* The body picture: plain outlines, one shape per spot. The front is drawn as if facing him (his right is on
     the left of the screen); the back as if standing behind him. Same spot, same mark, on both views. */
  function rr(x, y, w, h, r) {
    return 'M' + (x + r) + ' ' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + r) + 'V' + (y + h - r) +
      'Q' + (x + w) + ' ' + (y + h) + ' ' + (x + w - r) + ' ' + (y + h) + 'H' + (x + r) + 'Q' + x + ' ' + (y + h) + ' ' + x + ' ' + (y + h - r) +
      'V' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'Z';
  }
  function box(id, x, y, w, h, r) { return { id: id, d: rr(x, y, w, h, r), cx: x + w / 2, cy: y + h / 2 }; }
  /* The far side is the near side mirrored about the middle (x 110). */
  function pair(base, near, far, x, y, w, h, r) { return [box(base + '-' + near, x, y, w, h, r), box(base + '-' + far, 220 - x - w, y, w, h, r)]; }
  var HEAD_TOP = 'M110 2C132 2 140 16 140 34V40H80V34C80 16 88 2 110 2Z';
  var FACE = 'M80 40H140V52C140 72 128 84 110 84C92 84 80 72 80 52Z';
  var HEAD_WHOLE = 'M110 2C132 2 140 16 140 34V52C140 72 128 84 110 84C92 84 80 72 80 52V34C80 16 88 2 110 2Z';
  /* The arms and what both views share. side: 'near' is the left of the screen. */
  function arms(near, far) {
    return [].concat(
      pair('shoulder', near, far, 16, 118, 56, 34, 16),
      pair('upper-arm', near, far, 16, 152, 36, 42, 12),
      pair('elbow', near, far, 16, 194, 36, 34, 14),
      pair('forearm', near, far, 16, 228, 36, 42, 12),
      pair('wrist', near, far, 16, 270, 36, 32, 12),
      pair('hand', near, far, 14, 302, 42, 46, 16),
      pair('ankle', near, far, 72, 432, 36, 32, 12));
  }
  var FIGURE = {
    /* The drawing spans x 14 to 206 and y 2 to 498; each spot is 32 units or more each way, which is 58 points or more
       on the narrowest iPhone sold today (375 points wide, the picture 351 of them). */
    x0: 14, width: 192, height: 500,
    front: [{ id: 'head', d: HEAD_TOP, cx: 110, cy: 26 }, { id: 'face', d: FACE, cx: 110, cy: 60 }, box('neck', 92, 84, 36, 34, 8)]
      .concat(pair('chest', 'r', 'l', 74, 118, 34, 52, 10), [box('belly-upper', 74, 170, 72, 36, 10), box('belly-lower', 74, 206, 72, 36, 10)],
        pair('hip', 'r', 'l', 56, 242, 36, 38, 12), [box('groin', 92, 242, 36, 38, 10)],
        pair('thigh', 'r', 'l', 72, 280, 36, 64, 12), pair('knee', 'r', 'l', 72, 344, 36, 36, 14), pair('shin', 'r', 'l', 72, 380, 36, 52, 12),
        pair('foot', 'r', 'l', 60, 464, 48, 34, 14), arms('r', 'l')),
    back: [{ id: 'head-back', d: HEAD_WHOLE, cx: 110, cy: 44 }, box('neck-back', 92, 84, 36, 34, 8)]
      .concat(pair('shoulder-blade', 'l', 'r', 74, 118, 34, 52, 10), [box('middle-back', 74, 170, 72, 36, 10), box('lower-back', 74, 206, 72, 36, 10)],
        pair('buttock', 'l', 'r', 72, 242, 36, 42, 16),
        pair('thigh-back', 'l', 'r', 72, 284, 36, 60, 12), pair('knee-back', 'l', 'r', 72, 344, 36, 36, 14), pair('calf', 'l', 'r', 72, 380, 36, 52, 12),
        pair('heel', 'l', 'r', 70, 464, 38, 34, 14), arms('l', 'r')),
    /* Which of his sides is on the left of the screen. */
    nearSide: { front: 'Right', back: 'Left' }
  };

  /* A COPY OF THE MARKS (GD, 2026-12-14: "a backup of my marks"). Removing the home-screen icon on an iPhone deletes
     what the app kept, so he can save a copy as a file (Files, AirDrop, mail to himself) and bring it back later.
     The copy goes only where he sends it; TruDaze never sees it. */
  var COPY_KIND = 'trudaze-body-marks';
  function copyText(b, todayK, extra) {
    var o = { kind: COPY_KIND, v: 1, saved: todayK || dayKey(), body: { v: b.v, days: b.days, custom: b.custom } };
    if (extra) { o.meds = extra.meds || []; o.bills = extra.bills || []; o.income = extra.income || []; }
    return JSON.stringify(o, null, 1);
  }
  /* The medicines and the monthly list in a copy (cleaned; anything odd is left out). */
  function copyExtras(text) {
    var o; try { o = JSON.parse(String(text)); } catch (e) { return { meds: [], bills: [], income: [] }; }
    var str = function (v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); };
    var meds = (Array.isArray(o && o.meds) ? o.meds : []).map(function (m) { return { name: str(m && m.name, 60), dose: str(m && m.dose, 40), when: str(m && m.when, 40) }; }).filter(function (m) { return m.name; }).slice(0, 60);
    var bills = (Array.isArray(o && o.bills) ? o.bills : []).map(function (b) { var a = Number(b && b.amount), d = Number(b && b.day); return { name: str(b && b.name, 60), amount: isFinite(a) && a >= 0 ? a : 0, day: d >= 1 && d <= 31 ? Math.floor(d) : 0 }; }).filter(function (b) { return b.name; }).slice(0, 60);
    var income = (Array.isArray(o && o.income) ? o.income : []).map(function (x) { var a = Number(x && x.amount), d = Number(x && x.day), n = Number(x && x.nth), w = Number(x && x.wd); return { name: str(x && x.name, 60), amount: isFinite(a) && a >= 0 ? a : 0, day: d >= 1 && d <= 31 ? Math.floor(d) : 0, nth: n >= 1 && n <= 4 ? Math.floor(n) : 0, wd: w >= 0 && w <= 6 ? Math.floor(w) : 0 }; }).filter(function (x) { return x.name; }).slice(0, 20);
    return { meds: meds, bills: bills, income: income };
  }
  /* Money coming in on, for example, "the third Wednesday" (GD, 2026-12-16: "on the third Wednesday of every month, I
     give a check for $2,000"). The date of the nth weekday (0 Sunday .. 6 Saturday) of a month. */
  function nthWeekday(year, month0, nth, wd) {
    var first = new Date(year, month0, 1, 12).getDay();
    return 1 + ((wd - first + 7) % 7) + (nth - 1) * 7;
  }
  function copyName(todayK) { return 'TruDaze marks ' + (todayK || dayKey()) + '.json'; }
  /* Reads a copy and adds it to the marks on this phone. Nothing on the phone is lost: a day marked in both keeps
     every mark from both. Answers the number of days the copy held, or -1 when the file is not a TruDaze copy. */
  function mergeCopy(b, text) {
    var o; try { o = JSON.parse(String(text)); } catch (e) { return -1; }
    if (!o || o.kind !== COPY_KIND || !o.body) return -1;
    var mem = { getItem: function () { return JSON.stringify(o.body); } };
    var c = loadBody(mem), map = { sym: {}, help: {} };
    ['sym', 'help'].forEach(function (kind) {
      c.custom[kind].forEach(function (x) {
        map[kind][x.id] = addCustom(b, kind, x.label);
      });
    });
    var n = 0;
    Object.keys(c.days).forEach(function (k) {
      var d = c.days[k], t = slot(b, k); n += 1;
      if (d.rough) t.rough = true;
      d.spots.forEach(function (id) { if (t.spots.indexOf(id) < 0) t.spots.push(id); });
      ['sym', 'help'].forEach(function (kind) {
        d[kind].forEach(function (id) { var j = map[kind][id] || id; if (known(kind, j, b) && t[kind].indexOf(j) < 0) t[kind].push(j); });
      });
      tidy(b, k);
    });
    return n;
  }
  /* Shading on the doctor page: 0 for never, then five steps up to the most-marked spot. */
  function shade(n, max) { return n > 0 && max > 0 ? Math.max(1, Math.ceil((n / max) * 5)) : 0; }

  var Body = {
    KEY: BODY_KEY, ZONES: ZONES, OLD_ZONES: OLD_ZONES, SYMPTOMS: SYMPTOMS, HELPED: HELPED, FIGURE: FIGURE,
    nthWeekday: nthWeekday, dayKey: dayKey, addDays: addDays, labelOf: labelOf, chips: chips, addCustom: addCustom, removeCustom: removeCustom, customList: customList, CUSTOM_MAX: CUSTOM_MAX, blank: blankBody, load: loadBody, save: saveBody, erase: deleteBody,
    dayOf: dayOf, toggleMark: toggleMark, toggleRough: toggleRough, markCount: markCount, dotSize: dotSize, tally: tally,
    monthCells: monthCells, dateWords: dateWords, rangeWords: rangeWords, shade: shade,
    copyText: copyText, copyName: copyName, mergeCopy: mergeCopy, copyExtras: copyExtras
  };

  root.TDZ = {
    NORMAL: NORMAL, KEY: KEY, STEPS: STEPS,
    greeting: greeting, hello: hello, weatherWord: weatherWord, forecastUrl: forecastUrl, geocodeUrl: geocodeUrl,
    townFromPlace: townFromPlace, townTries: townTries, preferState: preferState, townFromPosition: townFromPosition, townNear: townNear, deviceKind: deviceKind, isComputer: isComputer, distanceKm: distanceKm, nearNormal: nearNormal, AREAS: AREAS, areaFor: areaFor, notOver: notOver,
    readWeather: readWeather, dayName: dayName, blankSetup: blankSetup, loadSetup: loadSetup, saveSetup: saveSetup,
    setResume: setResume, takeResume: takeResume, progress: progress, firstScreen: firstScreen,
    MyCal: MyCal, Apps: Apps, Body: Body
  };
})(typeof self !== 'undefined' ? self : this);
