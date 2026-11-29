import Link from 'next/link';

/* The tool's own small menu, under the site header. */
export default function SyncNav({ here, plan }: { here: 'catalog' | 'lists' | 'license' | 'account'; plan?: string }) {
  const link = (key: typeof here, href: string, label: string) => (
    <Link
      href={href}
      className={`rounded-full px-4 py-2 text-sm font-bold ${here === key ? 'bg-[#8B4513] text-[#F5E6D3]' : 'bg-white/70 text-[#5D4037] hover:bg-white'}`}
    >
      {label}
    </Link>
  );
  return (
    <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 pt-6" aria-label="Music supervisor tool">
      {link('catalog', '/sync/catalog', 'Find music')}
      {link('lists', '/sync/lists', 'Saved lists')}
      {link('license', '/sync/license', 'Request a license')}
      {link('account', '/sync/account', 'Account')}
      {plan && <span className="ml-auto text-xs font-bold uppercase tracking-[0.2em] text-[#5D4037]">{plan} plan</span>}
    </nav>
  );
}
