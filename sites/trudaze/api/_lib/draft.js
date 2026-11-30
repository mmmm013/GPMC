/* "Say what you want done" -> a drafted reply. By default this is plain rules, run here,
   and nothing leaves the server. Only when TRUDAZE_AI=on and ANTHROPIC_API_KEY are both
   set does the wording step ask Claude (business tooling, never music) to tidy the words;
   the person, the account, and the yes stay with the owner. */

const VERBS = /^(?:please\s+)?(?:tell|reply to|answer|email|write(?: to)?|let|text|send(?: a note to)?|message)\s+/i;

export function parseRequest(text) {
  const t = String(text || '').trim().replace(/\s+/g, ' ');
  const m = t.replace(VERBS, '');
  if (m === t) return { name: null, said: t };
  const nm = m.match(/^((?:dr\.?\s+)?[A-Za-z][A-Za-z'-]*)(?:'s office)?\s*(?:,|that|know that|know|:)?\s*(.*)$/i);
  if (!nm) return { name: null, said: t };
  return { name: nm[1].replace(/\.$/, ''), said: nm[2] || '' };
}

export function findPerson(people, name) {
  if (!name) return null;
  const n = name.toLowerCase().replace(/^dr\.?\s+/, '');
  const words = (s) => String(s).toLowerCase().replace(/['’]s\b/g, '').replace(/^dr\.?\s+/, '').split(/\s+/);
  return people.find((p) => words(p.first)[0] === n)
    || people.find((p) => words(p.name).includes(n))
    || people.find((p) => (p.email || '').toLowerCase().startsWith(n))
    || null;
}

/* Turn what he said into what goes in the email: his words, tidied, never added to. */
export function wordsToBody(said) {
  let s = String(said || '').trim();
  s = s.replace(/^(that|know that)\s+/i, '');
  s = s.replace(/\bI['’]ll\b/g, 'I will').replace(/^i\b/, 'I');
  s = s.replace(/^(yes|no|ok|okay|sure)\b[,]?\s*/i, (w, a) => `${a[0].toUpperCase()}${a.slice(1).toLowerCase()}, `).replace(/,\s*$/, '');
  if (!s) return '';
  s = s.replace(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|june|july|august|september|october|november|december)\b/gi, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
  s = s[0].toUpperCase() + s.slice(1);
  if (!/[.!?]$/.test(s)) s += '.';
  return s;
}

export async function polishWithClaude({ said, person, need }) {
  if (process.env.TRUDAZE_AI !== 'on' || !process.env.ANTHROPIC_API_KEY) return null;
  try {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    const client = new Anthropic();
    const r = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 400,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system: 'You turn what a person said out loud into a short, plain email reply in their own voice. Keep every fact they gave (yes/no, days, times, names) exactly. Add nothing they did not say: no new facts, promises, or apologies. One to three short sentences. No greeting line, no sign-off. Reply with the email text only.',
      messages: [{ role: 'user', content: `Replying to ${person}. What they asked: ${need || '(not known)'}\nWhat I said: ${said}` }],
    });
    if (r.stop_reason === 'refusal') return null;
    const text = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
    return text || null;
  } catch {
    return null; /* the plain-rules draft stands */
  }
}
