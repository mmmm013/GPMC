import Link from 'next/link';

export const metadata = { robots: { index: false, follow: false } };

const WHY: Record<string, string> = {
  link: 'That sign-in link has expired or was already used.',
  taken: 'That email is already on a supervisor account. Sign in the way you did before.',
  checkout: 'We could not open your account from the checkout. Please write to us and we will sort it out.',
};

/* No password and no emailed code: a person gets in with a link they hold (lib/sync/session.ts). */
export default async function SyncSignIn({ searchParams }: { searchParams: Promise<{ why?: string }> }) {
  const sp = await searchParams;
  const why = sp.why ? WHY[sp.why] : null;
  return (
    <section className="mx-auto max-w-md px-4 pt-10">
      <h1 className="text-3xl font-black text-[#8B4513]">Sign in</h1>
      {why && <p className="mt-4 rounded-xl bg-[#FFE082] p-3 text-sm">{why}</p>}
      <div className="mt-6 space-y-4 rounded-3xl bg-white p-6 text-base">
        <p><strong>New here?</strong> <Link href="/sync#plans" className="font-bold underline">Start your free month</Link>. You are signed in when you finish.</p>
        <p><strong>On a team?</strong> Open the join link your team owner sent you.</p>
        <p><strong>New phone or computer?</strong> On a device where you are signed in, open Account and tap “Sign in on another device”. Open that link here.</p>
        <p className="text-sm text-[#5D4037]">Lost every device? Write to reachus@gputnammusic.com.</p>
      </div>
    </section>
  );
}
