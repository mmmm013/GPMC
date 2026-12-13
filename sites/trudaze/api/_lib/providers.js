/* Microsoft 365 (Outlook mail and calendar, through Microsoft Graph). READ ONLY.
   TruDaze asks Microsoft only for permission to read: it cannot send, change or delete
   mail or calendar events. Mail is read when the Today screen opens and never kept: only
   the sender, subject, Microsoft's short preview and ids pass through, in memory, for
   that one request. */

export const MS_SCOPES = 'openid email profile offline_access User.Read Mail.Read Calendars.Read';

function msBase() { return `https://login.microsoftonline.com/${process.env.MS_TENANT || 'common'}/oauth2/v2.0`; }

export function providerReady(provider) {
  if ((process.env.TRUDAZE_SECRET || '').length < 32) return false;
  if (provider === 'microsoft') return Boolean(process.env.MS_CLIENT_ID && process.env.MS_CLIENT_SECRET);
  return false;
}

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
      const r = await api(access, `https://graph.microsoft.com/v1.0/me/calendarView?startDateTime=${start.toISOString()}&endDateTime=${end.toISOString()}&$top=30&$orderby=start/dateTime&$select=id,subject,start,end,isAllDay,organizer,attendees,location,isCancelled`, { Prefer: 'outlook.timezone="UTC"' });
      return (r.value || []).filter((e) => !e.isCancelled).map((e) => ({
        id: e.id, title: e.subject || 'Event', allDay: e.isAllDay,
        start: e.start?.dateTime ? new Date(e.start.dateTime + 'Z').toISOString() : null,
        where: e.location?.displayName || '',
        organizer: { name: e.organizer?.emailAddress?.name || '', email: (e.organizer?.emailAddress?.address || '').toLowerCase() },
        attendees: (e.attendees || []).map((a) => ({ name: a.emailAddress?.name || '', email: (a.emailAddress?.address || '').toLowerCase() })),
      }));
    },
  },
};

async function tokenCall(url, params) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null))) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) { const e = new Error(`token ${r.status} ${j.error || ''}`); e.code = j.error; throw e; }
  return j;
}

/* GET only: nothing in TruDaze writes to a mailbox or calendar. */
async function api(access, url, extraHeaders = {}) {
  const r = await fetch(url, { method: 'GET', headers: { Authorization: `Bearer ${access}`, ...extraHeaders } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`api ${r.status} ${j.error?.code || j.error?.message || ''}`.trim());
  return j;
}

export function parseAddress(s) {
  const m = String(s).match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim(), email: m[2].trim().toLowerCase() };
  return { name: '', email: String(s).trim().toLowerCase() };
}

/* Short-lived access, from the sealed refresh token. Microsoft hands back a new refresh
   token each time; the caller stores it. */
export async function accessFor(account) {
  const t = await PROVIDERS[account.provider].refresh(account.refresh());
  return { access: t.access_token, newRefresh: t.refresh_token && t.refresh_token !== account.refresh() ? t.refresh_token : null };
}
