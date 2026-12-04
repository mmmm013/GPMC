/**
 * THE CHRISTMAS STRIP, first thing on the home page. GD, 2026-12-04, finding the Christmas page unlinked:
 * "that's got to be featured. That's got to be so findable ... Put at the very top of every front page ...
 * on all of them."
 *
 * The same strip k-kut.com draws (k-kut components/ChristmasBannerStrip.tsx): same words, same look, and it
 * goes to the Christmas page on k-kut.com. It keeps k-kut's window too (k-kut lib/seasonNow.ts, christmas:
 * 25 December with 35 lead days, read in UTC), because the page it points to closes on that same day; a
 * strip that outlived it would send a visitor to a page that has gone home.
 */
const CHRISTMAS_PAGE = 'https://www.k-kut.com/christmas';
const LEAD_DAYS = 35;
const DAY_MS = 86_400_000;

export function christmasStripOpen(now: Date = new Date()): boolean {
  const year = now.getUTCFullYear();
  const today = Date.UTC(year, now.getUTCMonth(), now.getUTCDate());
  let christmas = Date.UTC(year, 11, 25);
  if (christmas < today) christmas = Date.UTC(year + 1, 11, 25);
  return Math.round((christmas - today) / DAY_MS) <= LEAD_DAYS;
}

export default function ChristmasStrip() {
  if (!christmasStripOpen()) return null;
  return (
    <div className="px-5 py-3">
      <a
        href={CHRISTMAS_PAGE}
        data-christmas-strip
        className="relative mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-center gap-3 rounded-xl border border-[#FFD54F]/45 bg-gradient-to-r from-[#0d1f17] via-[#14402a] to-[#0d1f17] px-4 py-3 text-center text-sm font-black text-[#FFF3C4]"
      >
        <span aria-hidden="true">🎄</span>
        <span>Christmas: gifts never given before.</span>
        <span className="rounded-lg bg-[#FFD54F] px-3 py-2 text-[#0d1f17]">See how it works</span>
      </a>
    </div>
  );
}
