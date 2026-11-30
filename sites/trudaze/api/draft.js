/* POST /api/draft  { text, person?, tz? }  -> a preview card. Nothing is sent here.
   The card carries a signed ticket naming exactly what "Yes" will send, so what goes out
   is what he saw, to whom he saw, from the account he saw. */
import { currentOwner } from './_lib/session.js';
import { today } from './_lib/today.js';
import { parseRequest, findPerson, wordsToBody, polishWithClaude } from './_lib/draft.js';
import { sign } from './_lib/crypto.js';
import { jsonBody, send, sameSiteWrite, safeTz } from './_lib/http.js';

export default async function handler(req, res) {
  if (!sameSiteWrite(req)) return send(res, 403, { error: 'Not allowed.' });
  const owner = currentOwner(req);
  if (!owner) return send(res, 401, { error: 'Please sign in again.' });
  const b = await jsonBody(req);
  const text = String(b.text || '').slice(0, 1000).trim();
  if (!text) return send(res, 200, { ask: 'What do you want done? Say it or type it.' });

  const t = await today(owner, safeTz(b.tz));
  const parsed = parseRequest(text);
  const person = (b.person && t.people.find((p) => p.key === b.person)) || findPerson(t.people, parsed.name);
  if (!person) {
    return send(res, 200, {
      ask: parsed.name ? `I don't see ${parsed.name} in today's list. Who is it for?` : 'Who is it for?',
      choices: t.people.filter((p) => p.email).map((p) => ({ key: p.key, name: p.name })),
      said: parsed.name ? parsed.said : text,
    });
  }

  const said = b.person && !parsed.name ? text : parsed.said;
  const mail = person.items.find((i) => i.kind === 'mail');
  const event = person.items.find((i) => i.kind === 'event' && i.ref.to);
  const target = mail || event;
  if (!target) return send(res, 200, { ask: `${person.first} has no email address here, so I can't write to them.` });

  let body = wordsToBody(said);
  if (!body) return send(res, 200, { ask: `What do you want to tell ${person.first}?`, person: person.key });
  const polished = await polishWithClaude({ said, person: person.name, need: target.need });
  if (polished) body = polished;

  const acct = t.accounts.find((a) => a.id === target.ref.account);
  const subject = mail ? null : `About: ${target.need.split(',')[0]}`;
  const ticket = sign({
    o: owner, exp: Date.now() + 30 * 60e3,
    account: target.ref.account,
    mode: mail ? 'reply' : 'new',
    messageId: mail ? target.ref.messageId : null,
    threadId: mail ? target.ref.threadId : null,
    to: mail ? null : target.ref.to,
    subject, body,
  });
  return send(res, 200, {
    preview: {
      to: person.name, toEmail: person.email,
      from: acct ? `${acct.provider === 'microsoft' ? 'Your business email' : 'Your Gmail'} (${acct.email})` : '',
      about: mail ? `Reply to: ${target.need}` : subject,
      body,
    },
    ticket,
  });
}
