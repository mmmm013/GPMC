/* The store, at the end of every game: the same words and the same place as k-kut's SendThisOn
   (k-kut components/SendThisOn.tsx, lib/testerMonthWords.mjs GIFT_NEXT.findOwn). GD, 2026-12-04: "Give every
   game's screen a send this button and a way to store." */
export default function FindOneToSend({ className = '' }: { className?: string }) {
  return (
    <a
      href="https://www.i-meant.com"
      className={`mt-6 block min-h-12 w-full rounded-2xl bg-[#FFD54F] px-4 py-3 text-center text-lg font-black text-black ${className}`}
    >
      Find one to send
    </a>
  );
}
