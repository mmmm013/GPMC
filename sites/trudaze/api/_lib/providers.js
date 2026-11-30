/* Microsoft 365 (Outlook mail + calendar, through Microsoft Graph) and Google (Gmail +
   Calendar). Mail is read when the panel opens and never kept: only sender, subject,
   the provider's short preview, and ids pass through, in memory, for that one request. */

const MS_SCOPES = 'openid email profile offline_access User.Read Mail.Read Mail.Send Calendars.Read';
const G_SCOPES = 'openid email profile https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/calendar.readonly';

function msBase() { return `https://login.microsoftonline.com/${process.env.MS_TENANT || 'common'}/oauth2/v2.0`; }

export const PROVIDERS = {
  microsoft: {
    label: 'Microsoft 365',
    authorizeUrl({ redirectUri, state, challenge, hint }) {
      const p = new URLSearchParams({ client_id: process.env.MS_CLIENT_ID || '', response_type: 'code', redirect_uri: redirectUri, response_mode: 'query', scope: MS_SCOPES, state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account' });
      if (hint) p.set('login_hint', hint);
      return `${msBase()}/authorize?${p}`;
    },
    async exchange({ code, redirectUri, verifier }) {
      return tokenCall(`${msBase()}/token`, { client_id: process.env.MS_CLIENT_ID, client_secret: process.env.MS_CLIENT_SECRET, grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier, scope: MS_SCOPES });
    },
    async refresh(refreshToken) {
      return tokenCall(`${msBase()}/token`, { client_id: process.env.MS_CLIENT_ID, client_secret: process.env.MS_CLIENT_SECRET, grant_type: 'refresh_token', refresh_token: refreshToken, scope: MS_SCOPES });
    },
    async whoami(access) {
      const me = await api(access, 'https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName,displayName');
      return { email: (me.mail || me.userPrincipalName || '').toLowerCase(), name: me.displayName || '' };
    },
    async revoke() { /* Microsoft has no per-app token revoke for a user; deleting the sealed token ends our access. */ },
    async inbox(access, self) {
      const since = new Date(Date.now() - 3 * 864e5).toISOString();
      const sel = 'id,conversationId,subject,bodyPreview,from,receivedDateTime,isRead,inferenceClassification,internetMessageHeaders';
      const r = await api(access, `https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?$top=40&$orderby=receivedDateTime desc&$filter=receivedDateTime ge ${since}&$select=${sel}`);
      return (r.value || []).map((m) => ({
        id: m.id, thread: m.conversationId, subject: m.subject || '', preview: m.bodyPreview || '',
        fromName: m.from?.emailAddress?.name || '', fromEmail: (m.from?.emailAddress?.address || '').toLowerCase(),
        when: m.receivedDateTime, unread: !m.isRead, other: m.inferenceClassification === 'other',
        headers: Object.fromEntries((m.internetMessageHeaders || []).map((h) => [h.name.toLowerCase(), h.value])),
      })).filter((m) => m.fromEmail && m.fromEmail !== self);
    },
    async events(access, start, end) {
      const r = await api(access, `https://graph.microsoft.com/v1.0/me/calendarView?startDateTime=${start.toISOString()}&endDateTime=${end.toISOString()}&$top=30&$orderby=start/dateTime&$select=id,subject,start,end,isAllDay,organizer,attendees,location,isCancelled,responseStatus`, { Prefer: 'outlook.timezone="UTC"' });
      return (r.value || []).filter((e) => !e.isCancelled).map((e) => ({
        id: e.id, title: e.subject || 'Event', allDay: e.isAllDay,
        start: e.start?.dateTime ? new Date(e.start.dateTime + 'Z').toISOString() : null,
        where: e.location?.displayName || '',
        organizer: { name: e.organizer?.emailAddress?.name || '', email: (e.organizer?.emailAddress?.address || '').toLowerCase() },
        attendees: (e.attendees || []).map((a) => ({ name: a.emailAddress?.name || '', email: (a.emailAddress?.address || '').toLowerCase() })),
      }));
    },
    async reply(access, { messageId, body }) {
      await api(access, `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(messageId)}/reply`, {}, { comment: body });
    },
    async sendNew(access, { to, subject, body }) {
      await api(access, 'https://graph.microsoft.com/v1.0/me/sendMail', {}, { message: { subject, body: { contentType: 'Text', content: body }, toRecipients: [{ emailAddress: { address: to } }] }, saveToSentItems: true });
    },
    async original(access, messageId) {
      const m = await api(access, `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(messageId)}?$select=subject,from`);
      return { subject: m.subject || '', fromEmail: (m.from?.emailAddress?.address || '').toLowerCase(), fromName: m.from?.emailAddress?.name || '' };
    },
  },

  google: {
    label: 'Google',
    authorizeUrl({ redirectUri, state, challenge, hint }) {
      const p = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID || '', response_type: 'code', redirect_uri: redirectUri, scope: G_SCOPES, state, code_challenge: challenge, code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent select_account', include_granted_scopes: 'true' });
      if (hint) p.set('login_hint', hint);
      return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
    },
    async exchange({ code, redirectUri, verifier }) {
      return tokenCall('https://oauth2.googleapis.com/token', { client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier });
    },
    async refresh(refreshToken) {
      return tokenCall('https://oauth2.googleapis.com/token', { client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, grant_type: 'refresh_token', refresh_token: refreshToken });
    },
    async whoami(access) {
      const me = await api(access, 'https://openidconnect.googleapis.com/v1/userinfo');
      return { email: (me.email || '').toLowerCase(), name: me.name || '' };
    },
    async revoke(refreshToken) {
      try { await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refreshToken)}`, { method: 'POST' }); } catch { /* best effort */ }
    },
    async inbox(access, self) {
      const q = 'in:inbox newer_than:3d -from:me -category:promotions -category:social -category:updates -category:forums';
      const list = await api(access, `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=30&q=${encodeURIComponent(q)}`);
      const ids = (list.messages || []).map((m) => m.id);
      const hdrs = ['From', 'Subject', 'Date', 'List-Unsubscribe', 'List-Id', 'Precedence', 'Auto-Submitted'].map((h) => `metadataHeaders=${h}`).join('&');
      const out = await Promise.all(ids.map((id) => api(access, `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&${hdrs}`).catch(() => null)));
      return out.filter(Boolean).map((m) => {
        const h = Object.fromEntries((m.payload?.headers || []).map((x) => [x.name.toLowerCase(), x.value]));
        const from = parseAddress(h.from || '');
        return { id: m.id, thread: m.threadId, subject: h.subject || '', preview: decodeEntities(m.snippet || ''), fromName: from.name, fromEmail: from.email, when: new Date(Number(m.internalDate)).toISOString(), unread: (m.labelIds || []).includes('UNREAD'), other: false, headers: h };
      }).filter((m) => m.fromEmail && m.fromEmail !== self);
    },
    async events(access, start, end) {
      const r = await api(access, `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=30&timeMin=${start.toISOString()}&timeMax=${end.toISOString()}`);
      return (r.items || []).filter((e) => e.status !== 'cancelled').map((e) => ({
        id: e.id, title: e.summary || 'Event', allDay: !!e.start?.date,
        start: e.start?.dateTime ? new Date(e.start.dateTime).toISOString() : (e.start?.date ? `${e.start.date}T12:00:00.000Z` : null),
        where: e.location || '',
        organizer: { name: e.organizer?.displayName || '', email: (e.organizer?.email || '').toLowerCase(), self: !!e.organizer?.self },
        attendees: (e.attendees || []).filter((a) => !a.self && !a.resource).map((a) => ({ name: a.displayName || '', email: (a.email || '').toLowerCase() })),
      }));
    },
    async reply(access, { messageId, threadId, body, self }) {
      const m = await api(access, `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}?format=metadata&metadataHeaders=From&metadataHeaders=Reply-To&metadataHeaders=Subject&metadataHeaders=Message-ID&metadataHeaders=References`);
      const h = Object.fromEntries((m.payload?.headers || []).map((x) => [x.name.toLowerCase(), x.value]));
      const to = h['reply-to'] || h.from;
      const subject = /^re:/i.test(h.subject || '') ? h.subject : `Re: ${h.subject || ''}`;
      const refs = [h.references, h['message-id']].filter(Boolean).join(' ');
      const raw = mime({ from: self, to, subject, body, inReplyTo: h['message-id'], references: refs });
      await api(access, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {}, { raw, threadId: threadId || m.threadId });
    },
    async sendNew(access, { to, subject, body, self }) {
      await api(access, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {}, { raw: mime({ from: self, to, subject, body }) });
    },
    async original(access, messageId) {
      const m = await api(access, `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`);
      const h = Object.fromEntries((m.payload?.headers || []).map((x) => [x.name.toLowerCase(), x.value]));
      const from = parseAddress(h.from || '');
      return { subject: h.subject || '', fromEmail: from.email, fromName: from.name };
    },
  },
};

async function tokenCall(url, params) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null))) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) { const e = new Error(`token ${r.status} ${j.error || ''}`); e.code = j.error; throw e; }
  return j;
}

async function api(access, url, extraHeaders = {}, body) {
  const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${access}`, ...(body ? { 'Content-Type': 'application/json' } : {}), ...extraHeaders }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 202 || r.status === 204) return {};
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`api ${r.status} ${j.error?.code || j.error?.message || ''}`.trim());
  return j;
}

export function parseAddress(s) {
  const m = String(s).match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim(), email: m[2].trim().toLowerCase() };
  return { name: '', email: String(s).trim().toLowerCase() };
}

function decodeEntities(s) {
  return s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

function encodeHeader(v) {
  return /^[\x20-\x7e]*$/.test(v) ? v : `=?UTF-8?B?${Buffer.from(v, 'utf8').toString('base64')}?=`;
}

export function mime({ from, to, subject, body, inReplyTo, references }) {
  const clean = (v) => String(v || '').replace(/[\r\n]+/g, ' ');
  const lines = [`From: ${clean(from)}`, `To: ${clean(to)}`, `Subject: ${encodeHeader(clean(subject))}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: base64'];
  if (inReplyTo) lines.push(`In-Reply-To: ${clean(inReplyTo)}`);
  if (references) lines.push(`References: ${clean(references)}`);
  const msg = `${lines.join('\r\n')}\r\n\r\n${Buffer.from(String(body), 'utf8').toString('base64')}`;
  return Buffer.from(msg, 'utf8').toString('base64url');
}

/* Short-lived access, from the sealed refresh token. Microsoft hands back a new refresh
   token each time; the caller stores it. */
export async function accessFor(account) {
  const t = await PROVIDERS[account.provider].refresh(account.refresh());
  return { access: t.access_token, newRefresh: t.refresh_token && t.refresh_token !== account.refresh() ? t.refresh_token : null };
}
