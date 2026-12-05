/* GET /l/<token>  (rewritten to /api/line-page?t=<token> in vercel.json)
   The friend's link opens his side; Greg's own link opens Greg's side. Any other link is a plain 404.
   Not indexed, not linked from anywhere, no account, no password, no app. */
import { sideFor, friendName, send, escapeHtml } from './_lib/line.js';

const NOT_FOUND = '<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>Not found</title><p style="font:18px system-ui;padding:24px">This page isn\'t here.</p>';

function page(side, name) {
  const friend = side === 'friend';
  const other = friend ? 'Greg' : escapeHtml(name);
  const visionTitle = friend ? 'Your vision' : `${other}&rsquo;s vision`;
  const lineTitle = friend ? 'You and Greg' : `You and ${other}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<title>${friend ? 'Just for you' : `Your line with ${other}`}</title>
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/line/line.css">
</head>
<body data-side="${side}" data-other="${other}">
<main class="wrap">
  <p class="brand">TruDaze</p>
  ${friend
    ? `<h1>This page is yours.</h1>
  <p class="lede">Only you and Greg can see it. Nothing here is due, and nothing is asked of you.</p>`
    : `<h1>Your line with ${other}</h1>
  <p class="lede">This is your side. Keep this link to yourself.</p>`}

  <section aria-labelledby="v-h">
    <h2 id="v-h">${visionTitle}</h2>
    ${friend
      ? `<p class="sub">Write your ideas here, in your own words, whenever you like. No deadlines. No reminders. No questions to answer.</p>
    <label class="sr" for="v-box">Your vision</label>
    <textarea id="v-box" rows="6" maxlength="4000" autocapitalize="sentences" spellcheck="true" placeholder="Start anywhere&hellip;"></textarea>
    <p class="hint">Rather talk than type? Tap the box, then tap the microphone on your phone&rsquo;s keyboard. Your phone does the listening, the same way it does for a text message. This page never gets a recording, only the words. No AI is used here.</p>
    <button class="btn p" id="v-save" type="button">Save</button>
    <p class="msg" id="v-msg" role="status" aria-live="polite"></p>`
      : `<p class="sub">What ${other} has written. Only ${other} can add here.</p>`}
    <div id="v-list" class="list"></div>
  </section>

  <section aria-labelledby="l-h">
    <h2 id="l-h">${lineTitle}</h2>
    <p class="sub">${friend
      ? 'Just the two of you. Write Greg anything, any time. His notes to you show up here too.'
      : `Just the two of you. ${other} sees your notes on his own link.`}</p>
    <div id="l-list" class="list"></div>
    <label class="sr" for="l-box">Write to ${other}</label>
    <textarea id="l-box" rows="4" maxlength="4000" autocapitalize="sentences" spellcheck="true" placeholder="Write to ${other}&hellip;"></textarea>
    <button class="btn p" id="l-send" type="button">Send to ${other}</button>
    <p class="msg" id="l-msg" role="status" aria-live="polite"></p>
  </section>

  ${friend
    ? `<section class="quiet">
    <h2>Quiet by design</h2>
    <p>This page never sends you anything. No reminders, no pings. Greg&rsquo;s notes wait here until you look.</p>
    <p>To keep it handy, bookmark this page or add it to your home screen. Please don&rsquo;t share the link: anyone who has it can open this page.</p>
  </section>

  <section class="quiet">
    <h2>Erase everything</h2>
    <p>You can wipe this page clean at any time.</p>
    <button class="btn s" id="e-ask" type="button">Erase everything</button>
    <div id="e-confirm" hidden>
      <p class="warn">This erases your vision and every note between you and Greg, for good. It can&rsquo;t be undone.</p>
      <div class="row"><button class="btn danger" id="e-yes" type="button">Yes, erase everything</button><button class="btn s" id="e-no" type="button">Keep it</button></div>
    </div>
    <p class="msg" id="e-msg" role="status" aria-live="polite"></p>
  </section>`
    : ''}
</main>
<script src="/line/line.js" defer></script>
</body>
</html>`;
}

export default async function handler(req, res) {
  const u = new URL(req.url, 'http://local');
  const fromPath = u.pathname.match(/^\/l\/([^/]+)$/);
  const t = (req.query && req.query.t) || u.searchParams.get('t') || (fromPath ? fromPath[1] : '');
  let side = null;
  try { side = await sideFor(String(t)); } catch (e) { console.error('trudaze line page', String((e && e.message) || e).slice(0, 80)); }
  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  };
  if (!side) return send(res, 404, NOT_FOUND, headers);
  return send(res, 200, page(side, friendName()), headers);
}
