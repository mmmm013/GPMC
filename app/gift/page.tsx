import type { Metadata } from 'next';
import { shareCard } from '@/lib/shareCard';
import GiftPage from './GiftPage';

const description = 'Tap to support. Get a Digital Mixed Bag of exclusive gifts.';

export const metadata: Metadata = {
  title: 'Heart-Tap | G Putnam Music',
  description,
  ...shareCard('Heart-Tap · G Putnam Music', description, '/gift'),
};

export default function Page() {
  return <GiftPage />;
}
