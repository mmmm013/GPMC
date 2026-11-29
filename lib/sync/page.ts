/* Server only. For /sync pages behind a plan: signed in and on an open plan, or sent where they can be. */
import { redirect } from 'next/navigation';
import { viewer, type Viewer } from './access';

export async function requireAccess(here: string): Promise<Viewer> {
  const v = await viewer();
  if (!v) redirect(`/sync/signin?next=${encodeURIComponent(here)}`);
  if (!v.hasAccess) redirect('/sync/account');
  return v;
}
