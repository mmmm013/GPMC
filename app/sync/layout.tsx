import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import SyncPlayer from '@/components/sync/SyncPlayer';
import { syncIsOn } from '@/lib/sync/switch';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'For Music Supervisors | G Putnam Music',
  description: 'Songs written and sung by people. Search by mood, feel, moment and length. Start with a free month.',
};

/* The switch (lib/sync/switch.ts): off, every /sync page is a 404. */
export default function SyncLayout({ children }: { children: ReactNode }) {
  if (!syncIsOn()) notFound();
  return (
    <main className="min-h-screen bg-[#F5E6D3] text-[#2C2418]">
      <Header />
      <SyncPlayer>
        <div className="pb-24">{children}</div>
      </SyncPlayer>
      <Footer />
    </main>
  );
}
