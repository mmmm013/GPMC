/*
 * GD'S ALL-HUMAN MARK, on every GPM audio item: "ah" with a small raised "c", in a thin rounded box -- the same
 * symbol this site's footer already carries ("ahᶜ — All Human Created", components/Footer.tsx).
 *
 * GD, 2026-12-04: "I think we should put that all human symbol that I created on every single audio element
 * from GPM." · "yes, and full songs too" · "put it on everything. we need to keep it small and ensure that it
 * has that box around it or a circle, whatever." · "This is just like trademarks, just like copyrights and all
 * that. Use it wisely. Don't overuse it."
 *
 * Used like a trademark sign: ONE per audio item, where it plays or is offered. No banner, no extra words; its
 * only words are "All Human Created", for a screen reader and on hover. Calm: no motion, no
 * flash. It takes the colour of the text around it. The ruling is recorded in the k-kut repository,
 * data/governance/ALL-HUMAN-MARK-EVERYWHERE-2026-12-04-V1.json. Held by scripts/audit-all-human-mark.mjs.
 */
export const ALL_HUMAN_WORDS = 'All Human Created';

/* SMALL, BOTTOM RIGHT, THE SAME PLACE EVERY TIME: its own line just below the player, at the right edge. It places and
 * sizes itself, so a page cannot move or enlarge it (className is for colour or side padding only). GD, 2026-12-25:
 * "It's like copyright's always at a certain place. I want the AHC small ... I wanted it on the bottom right ... It has
 * to stay in the same place all the" time. */
export default function AllHumanMark({ className = '' }: { className?: string }) {
  return (
    <span className={`mt-1.5 flex w-full justify-end ${className}`}>
      <span
        data-all-human-mark
        role="img"
        aria-label={ALL_HUMAN_WORDS}
        title={ALL_HUMAN_WORDS}
        className="inline-block select-none whitespace-nowrap rounded border border-current px-1 py-px align-middle text-[10px] font-semibold normal-case leading-none tracking-normal opacity-70"
      >
        <span aria-hidden="true">
          ah<sup>c</sup>
        </span>
      </span>
    </span>
  );
}
