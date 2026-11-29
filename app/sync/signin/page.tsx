import SignInForm from '@/components/sync/SignInForm';

export const metadata = { robots: { index: false, follow: false } };

export default async function SyncSignIn({ searchParams }: { searchParams: Promise<{ next?: string; again?: string }> }) {
  const sp = await searchParams;
  const next = typeof sp.next === 'string' && sp.next.startsWith('/sync') ? sp.next : '/sync/catalog';
  return (
    <section className="mx-auto max-w-md px-4 pt-10">
      <h1 className="text-3xl font-black text-[#8B4513]">Sign in</h1>
      <p className="mt-2">For music supervisors at G Putnam Music.</p>
      <div className="mt-6">
        <SignInForm next={next} again={!!sp.again} />
      </div>
    </section>
  );
}
