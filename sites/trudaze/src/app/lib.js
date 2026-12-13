/* TruDaze home-screen app: the plain rules, with no screen code, so the tests can check them.
   Loaded by /app/ before app.js. Everything typed in setup is kept on this phone only
   (localStorage, key "tdz-setup"). */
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

  function townFromPlace(p) {
    var where = [p.name, p.admin1].filter(Boolean).join(', ');
    if (p.country_code && p.country_code !== 'US' && p.country) where += ', ' + p.country;
    return { label: where, lat: round2(p.latitude), lon: round2(p.longitude) };
  }

  /* "Use where I am": the phone's position, rounded to about a kilometer before it is kept or sent. */
  function townFromPosition(lat, lon) {
    return { label: 'Where you are', lat: round2(lat), lon: round2(lon) };
  }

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

  function blankSetup() { return { name: '', town: NORMAL, calendar: '', email: '', done: false }; }

  function loadSetup(store) {
    try {
      var s = JSON.parse(store.getItem(KEY) || 'null');
      if (!s || typeof s !== 'object') return blankSetup();
      var b = blankSetup();
      return {
        name: typeof s.name === 'string' ? s.name.slice(0, 40) : b.name,
        town: s.town && isFinite(s.town.lat) && isFinite(s.town.lon) && s.town.label ? { label: String(s.town.label).slice(0, 80), lat: Number(s.town.lat), lon: Number(s.town.lon) } : b.town,
        calendar: s.calendar === 'connected' || s.calendar === 'skipped' ? s.calendar : '',
        email: s.email === 'connected' || s.email === 'skipped' ? s.email : '',
        done: s.done === true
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

  root.TDZ = {
    NORMAL: NORMAL, KEY: KEY, STEPS: STEPS,
    greeting: greeting, hello: hello, weatherWord: weatherWord, forecastUrl: forecastUrl, geocodeUrl: geocodeUrl,
    townFromPlace: townFromPlace, townFromPosition: townFromPosition, distanceKm: distanceKm, nearNormal: nearNormal,
    readWeather: readWeather, dayName: dayName, blankSetup: blankSetup, loadSetup: loadSetup, saveSetup: saveSetup,
    setResume: setResume, takeResume: takeResume, progress: progress, firstScreen: firstScreen
  };
})(typeof self !== 'undefined' ? self : this);
