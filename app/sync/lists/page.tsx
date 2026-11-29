import SyncNav from '@/components/sync/SyncNav';
import ListsView from '@/components/sync/ListsView';
import { requireAccess } from '@/lib/sync/page';

export const metadata = { robots: { index: false, follow: false } };

export default async function SyncLists() {
  const v = await requireAccess('/sync/lists');
  return (
    <>
      <SyncNav here="lists" plan={v.plan?.name} />
      <ListsView />
    </>
  );
}
