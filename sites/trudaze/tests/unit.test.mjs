/* node --test tests/   (no network, no accounts) */
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.TRUDAZE_SECRET = 'unit-test-secret-unit-test-secret-0123456789';
process.env.TRUDAZE_OWNER_EMAILS = 'Owner@Business.example, owner.home@gmail.example';

const { sign, verify, seal, unseal } = await import('../api/_lib/crypto.js');
const { ownerKeyFor } = await import('../api/_lib/session.js');
const { parseRequest, findPerson, wordsToBody } = await import('../api/_lib/draft.js');
const { buildToday, looksLikeAPerson } = await import('../api/_lib/triage.js');
const { demoInbox, demoEvents } = await import('../api/_lib/demo.js');
const { mime, parseAddress } = await import('../api/_lib/providers.js');

test('sealed tokens round-trip and are not readable', () => {
  const s = seal('1//refresh-token-value');
  assert.ok(!s.includes('refresh-token-value'));
  assert.equal(unseal(s), '1//refresh-token-value');
});

test('a tampered or expired signed value is refused', () => {
  const t = sign({ o: 'x', exp: Date.now() + 1000 });
  assert.equal(verify(t).o, 'x');
  assert.equal(verify(t.slice(0, -2) + 'AA'), null);
  assert.equal(verify(sign({ o: 'x', exp: Date.now() - 1 })), null);
});

test('only listed addresses can sign in, and all of them are the same owner', () => {
  assert.ok(ownerKeyFor('owner@business.example'));
  assert.equal(ownerKeyFor('owner@business.example'), ownerKeyFor('OWNER.HOME@gmail.example'));
  assert.equal(ownerKeyFor('stranger@example.com'), null);
});

test('"Tell Caden yes, Wednesday at 9." is understood', () => {
  const r = parseRequest('Tell Caden yes, Wednesday at 9.');
  assert.equal(r.name, 'Caden');
  assert.equal(wordsToBody(r.said), 'Yes, Wednesday at 9.');
  assert.equal(wordsToBody('yes wednesday at 9'), 'Yes, Wednesday at 9.');
  assert.equal(wordsToBody("that I'll be late"), 'I will be late.');
});

test('newsletters, no-reply senders, and bills from machines are not people', () => {
  const inbox = demoInbox('microsoft');
  const people = inbox.filter(looksLikeAPerson).map((m) => m.fromName);
  assert.deepEqual(people, ['Caden Brooks', "Dr. Patel's Office"]);
});

test('Today groups mail and calendar by person, mail first', () => {
  const accounts = [
    { id: 'a', provider: 'microsoft', email: 'owner@business.example', mail: demoInbox('microsoft'), events: demoEvents('microsoft') },
    { id: 'b', provider: 'google', email: 'owner.home@gmail.example', mail: demoInbox('google'), events: demoEvents('google') },
  ];
  const t = buildToday(accounts, 'America/Chicago');
  const caden = t.find((p) => p.first === 'Caden');
  assert.equal(caden.items.length, 2); /* his email and the studio call */
  assert.equal(caden.items[0].kind, 'mail');
  assert.match(caden.items[0].need, /Wednesday\?/);
  assert.ok(t.find((p) => p.first === 'Jo'));
  assert.ok(!t.find((p) => /Big Store|City Water/.test(p.name)));
  assert.equal(findPerson(t, 'caden').key, 'caden@example.com');
  assert.equal(findPerson(t, 'Dr. Patel').email, 'frontdesk@patelclinic.example');
  assert.equal(findPerson(t, 'Nobody'), null);
});

test('replies are plain text with no header injection', () => {
  const raw = mime({ from: 'a@example.com', to: 'b@example.com\r\nBcc: evil@example.com', subject: 'Re: Hi', body: 'Yes.' });
  const text = Buffer.from(raw, 'base64url').toString('utf8');
  assert.ok(!/\r\nBcc:/i.test(text));
  assert.deepEqual(parseAddress('"Caden Brooks" <Caden@Example.com>'), { name: 'Caden Brooks', email: 'caden@example.com' });
});

test('the name the owner never wants does not appear in the panel', async () => {
  const { readFile, readdir } = await import('node:fs/promises');
  const root = new URL('../', import.meta.url);
  const files = ['src/app/index.html', 'src/app/app.js', 'src/app/app.css', ...(await readdir(new URL('api/_lib/', root))).map((f) => `api/_lib/${f}`)];
  for (const f of files) assert.ok(!/\bRay\b/.test(await readFile(new URL(f, root), 'utf8')), f);
});
