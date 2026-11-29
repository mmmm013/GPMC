#!/usr/bin/env node
/**
 * For a supervisor who lost every signed-in device (they write to reachus@gputnammusic.com).
 * Needs no secret key: prints a one-time sign-in link and the one SQL statement that makes it work.
 * Run the SQL in the Supabase SQL editor (or through the Supabase connector), then send the link.
 * The link works once, for 24 hours, and only for an email already on a supervisor account.
 *
 *   node scripts/sync/issue-sign-in-link.mjs you@studio.com
 */
import crypto from 'node:crypto';

const email = String(process.argv[2] || '').trim().toLowerCase();
if (!/^[^\s@']+@[^\s@']+\.[^\s@']{2,}$/.test(email)) { console.error('usage: node scripts/sync/issue-sign-in-link.mjs you@studio.com'); process.exit(2); }
const token = crypto.randomBytes(24).toString('base64url');
const hash = crypto.createHash('sha256').update(token).digest('hex'); // the same as lib/sync/session.ts hashToken
console.log(`-- 1. Run this SQL:
insert into public.sync_sign_in_links (token_hash, kind, email, account_id, created_by, expires_at)
select '${hash}', 'recovery', m.email, m.account_id, 'reachus recovery', now() + interval '24 hours'
from public.sync_members m where m.email = '${email}';
-- It must say "INSERT 0 1". "INSERT 0 0" means that email is not on any supervisor account.

-- 2. Then send them this link:
https://www.gputnammusic.com/sync/go/${token}`);
