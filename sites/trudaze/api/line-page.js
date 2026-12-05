/* GET /l/<token>  (rewritten to /api/line-page?t=<token> in vercel.json)
   The friend's link opens their own page. Greg's link opens his side, which shows the page's contents only
   while the friend has invited him; otherwise it shows only that the page exists. Any other link is a 404.
   Not indexed, not linked from anywhere, no account, no password, no app.
   Every sentence here that promises something carries data-promise and is listed, with the test that proves
   it, in PROMISES.md. tests/promises.test.mjs fails if one is not. */
import { openFor, send, escapeHtml } from './_lib/line.js';

const NOT_FOUND = '<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>Not found</title><p style="font:18px system-ui;padding:24px">This page isn\'t here.</p>';

function shell(side, title, other, body) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<title>${title}</title>
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/line/line.css">
</head>
<body data-side="${side}" data-other="${other}">
<main class="wrap">
  <p class="brand">TruDaze</p>
${body}
</main>
<script src="/line/line.js" defer></script>
</body>
</html>`;
}

/* The friend's own page. It never shows a name it does not need: only "Greg".
   A solo page (the owner's own, with no second person) has no sharing and no "You and Greg". */
function friendPage(shared, solo) {
  const on = shared ? '' : ' hidden';
  const off = shared ? ' hidden' : '';
  return shell('friend', 'Just for you', solo ? '' : 'Greg', `  <h1>This page is yours.</h1>
  ${solo
    ? '<p class="lede" data-promise>Private to you. No other link opens this page.</p>'
    : '<p class="lede" data-promise>Private to you. Greg can&rsquo;t see it unless you invite him.</p>'}
${solo ? '' : `
  <section aria-labelledby="g-h" id="share" data-shared="${shared ? '1' : '0'}">
    <h2 id="g-h">Sharing with Greg</h2>
    <div class="when-off"${off}>
      <p class="sub" data-promise>Right now Greg can&rsquo;t see anything here.</p>
      <button class="btn p" id="g-invite" type="button">Invite Greg</button>
    </div>
    <div class="when-on"${on}>
      <p class="sub" data-promise>Greg can see this page now and can write to you in You and Greg. You can stop sharing with Greg any time.</p>
      <button class="btn s" id="g-stop" type="button">Stop sharing with Greg</button>
    </div>
    <p class="msg" id="g-msg" role="status" aria-live="polite"></p>
  </section>`}

  <section aria-labelledby="v-h">
    <h2 id="v-h">Your vision</h2>
    <p class="sub">Write your ideas here, in your own words, whenever you like.</p>
    <label class="sr" for="v-box">Your vision</label>
    <textarea id="v-box" rows="6" maxlength="4000" autocapitalize="sentences" spellcheck="true" placeholder="Start anywhere&hellip;"></textarea>
    <p class="hint" data-promise>Rather talk than type? Tap the box, then tap the microphone on your phone&rsquo;s keyboard. Your phone does the listening, the same way it does for a text message. This page never gets a recording, only the words.</p>
    <p class="hint" data-promise>No AI is used here. What you write is kept exactly as you wrote it.</p>
    <button class="btn p" id="v-save" type="button">Save</button>
    <p class="msg" id="v-msg" role="status" aria-live="polite"></p>
    <div id="v-list" class="list"></div>
  </section>

${solo ? '' : `
  <section aria-labelledby="l-h">
    <h2 id="l-h">You and Greg</h2>
    <p class="sub when-off" data-promise${off}>Greg can&rsquo;t see this until you invite him. What you write waits here.</p>
    <p class="sub when-on" data-promise${on}>Just the two of you. Greg&rsquo;s notes to you show up here too.</p>
    <div id="l-list" class="list"></div>
    <label class="sr" for="l-box">Write to Greg</label>
    <textarea id="l-box" rows="4" maxlength="4000" autocapitalize="sentences" spellcheck="true" placeholder="Write to Greg&hellip;"></textarea>
    <button class="btn p" id="l-send" type="button">Save for Greg</button>
    <p class="msg" id="l-msg" role="status" aria-live="polite"></p>
  </section>`}

  <section class="quiet">
    <h2>Quiet by design</h2>
    <p data-promise>It never pings you. No reminders, no emails, no texts.</p>
    ${solo ? '' : '<p>Greg&rsquo;s notes wait here until you look.</p>'}
    <p data-promise>Sealed before it&rsquo;s stored. Everything you write is encrypted before it reaches the database, so the stored copy can&rsquo;t be read as it sits there.</p>
    <p data-promise>No login, no app. This link is the only key, so please keep it to yourself: anyone who has it can open this page.</p>
    <p>To keep it handy, bookmark this page or add it to your home screen.</p>
  </section>

  <section class="quiet">
    <h2>Erase everything</h2>
    <p data-promise>Erase everything any time.</p>
    <button class="btn s" id="e-ask" type="button">Erase everything</button>
    <div id="e-confirm" hidden>
      ${solo
        ? '<p class="warn" data-promise>This erases everything on this page, for good. It can&rsquo;t be undone.</p>'
        : '<p class="warn" data-promise>This erases your vision and every note between you and Greg, for good, and stops sharing with Greg. It can&rsquo;t be undone.</p>'}
      <div class="row"><button class="btn danger" id="e-yes" type="button">Yes, erase everything</button><button class="btn s" id="e-no" type="button">Keep it</button></div>
    </div>
    <p class="msg" id="e-msg" role="status" aria-live="polite"></p>
  </section>`);
}

/* Greg's side. Not invited: only that the page exists. Invited: what is shared, and he can write in
   "You and <name>". */
function ownerPage(shared, rawName) {
  const name = escapeHtml(rawName || 'Your friend');
  if (!shared) {
    return shell('owner', `${name}&rsquo;s page`, name, `  <h1>${name}&rsquo;s page</h1>
  <p class="lede" data-promise>This page is private to ${name}. You can&rsquo;t see what&rsquo;s on it unless ${name} invites you.</p>
  <p class="sub">Keep this link to yourself.</p>`);
  }
  return shell('owner', `Your line with ${name}`, name, `  <h1>Your line with ${name}</h1>
  <p class="lede" data-promise>${name} invited you. You can read this page and write in You and ${name}. ${name} can stop sharing any time.</p>

  <section aria-labelledby="v-h">
    <h2 id="v-h">${name}&rsquo;s vision</h2>
    <p class="sub" data-promise>What ${name} has written. Only ${name} can add here.</p>
    <div id="v-list" class="list"></div>
  </section>

  <section aria-labelledby="l-h">
    <h2 id="l-h">You and ${name}</h2>
    <p class="sub">${name} sees your notes on their own link.</p>
    <div id="l-list" class="list"></div>
    <label class="sr" for="l-box">Write to ${name}</label>
    <textarea id="l-box" rows="4" maxlength="4000" autocapitalize="sentences" spellcheck="true" placeholder="Write to ${name}&hellip;"></textarea>
    <button class="btn p" id="l-send" type="button">Send to ${name}</button>
    <p class="msg" id="l-msg" role="status" aria-live="polite"></p>
  </section>`);
}

export function page(open) {
  return open.side === 'friend' ? friendPage(open.shared, open.solo === true) : ownerPage(open.shared, open.name);
}

export default async function handler(req, res) {
  const u = new URL(req.url, 'http://local');
  const fromPath = u.pathname.match(/^\/l\/([^/]+)$/);
  const t = (req.query && req.query.t) || u.searchParams.get('t') || (fromPath ? fromPath[1] : '');
  let open = null;
  try { open = await openFor(String(t)); } catch (e) { console.error('trudaze line page', String((e && e.message) || e).slice(0, 80)); }
  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  };
  if (!open) return send(res, 404, NOT_FOUND, headers);
  return send(res, 200, page(open), headers);
}
