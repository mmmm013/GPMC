import type { Metadata } from 'next';
import { shareCard } from '@/lib/shareCard';
import HeroesPage from './HeroesPage';

const description = 'We honor those who serve. We share their stories.';

export const metadata: Metadata = {
  title: 'Hero Recognition | G Putnam Music',
  description,
  ...shareCard('Hero Recognition · G Putnam Music', description, '/heroes'),
};

export default function Page() {
  return <HeroesPage />;
}
