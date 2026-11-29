/**
 * THE SWITCH. The music supervisor tool stays OFF until GD has seen it and says so.
 *
 * It is on only when the deployment's environment has SYNC_TOOL=on. Nothing else turns it on: no
 * default, no preview exception, no query string. Off, every /sync page and /api/sync route answers
 * 404 as if it did not exist. Guard: scripts/sync/audit-sync.mjs ("the switch is off by default").
 *
 * To turn it on, after GD's yes: Vercel, project gputnam-music-final-site (it serves www.gputnammusic.com), Settings, Environment
 * Variables, add SYNC_TOOL = on for Production, then redeploy.
 */
export function syncIsOn(): boolean {
  return process.env.SYNC_TOOL === 'on';
}
