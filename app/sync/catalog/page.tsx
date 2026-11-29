import SyncNav from '@/components/sync/SyncNav';
import Finder from '@/components/sync/Finder';
import { requireAccess } from '@/lib/sync/page';
import { TRACKS } from '@/lib/sync/catalog';
import { topMoods } from '@/lib/sync/match';

export const metadata = { robots: { index: false, follow: false } };

export default async function SyncCatalog() {
  const v = await requireAccess('/sync/catalog');
  return (
    <>
      <SyncNav here="catalog" plan={v.plan?.name} />
      <Finder moods={topMoods(TRACKS, 12)} findTheMoment={!!v.plan?.findTheMoment} />
    </>
  );
}
