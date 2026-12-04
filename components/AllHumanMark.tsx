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
 * only words are "All Human Created", for a screen reader and on hover. Calm (GD has a TBI): no motion, no
 * flash. It takes the colour of the text around it. The ruling is recorded in the k-kut repository,
 * data/governance/ALL-HUMAN-MARK-EVERYWHERE-2026-12-04-V1.json. Held by scripts/audit-all-human-mark.mjs.
 */
export const ALL_HUMAN_WORDS = 'All Human Created';

export default function AllHumanMark({ under = false, className = '' }: { under?: boolean; className?: string }) {
  const mark = (
    <span
      data-all-human-mark
      role="img"
      aria-label={ALL_HUMAN_WORDS}
      title={ALL_HUMAN_WORDS}
      className={`inline-block select-none whitespace-nowrap rounded border border-current px-1 py-px align-middle text-[10px] font-semibold normal-case leading-none tracking-normal opacity-70 ${under ? '' : className}`}
    >
      <span aria-hidden="true">
        ah<sup>c</sup>
      </span>
    </span>
  );
  /* `under`: its own quiet line just below a player, at the right. */
  return under ? <span className={`mt-1.5 flex justify-end ${className}`}>{mark}</span> : mark;
}
