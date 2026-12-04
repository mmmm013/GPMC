import FindOneToSend from './FindOneToSend';
import type { GameElement } from '@/lib/games/meantsGame';

/* "Send this", at the end of a round: the shop's own buy button for the Element the player chose (k-kut's
   SendThisOn: the before-you-pay screen, then Apple Pay; paid only, LLBP-053), with its words. When it is not on
   sale right now, the store instead -- never a dead end. GD, 2026-12-04: "Give every game's screen a send this
   button and a way to store." */
export default function SendElement({ element }: { element: GameElement | null }) {
  if (!element?.buyUrl) return <FindOneToSend />;
  return (
    <>
      <a
        href={element.buyUrl}
        className="mt-6 block min-h-12 w-full rounded-2xl bg-[#FFD54F] px-4 py-3 text-center text-lg font-black text-black"
      >
        Send this to someone · ${element.priceUsd}
      </a>
      <a href="https://www.i-meant.com" className="mt-3 block min-h-12 w-full rounded-2xl border border-white/30 px-4 py-3 text-center font-bold">
        Find one to send
      </a>
    </>
  );
}
