/**
 * THE CHRISTMAS STRIP, first thing on the home page. GD, 2026-12-04, finding the Christmas page unlinked:
 * "that's got to be featured. That's got to be so findable ... Put at the very top of every front page ...
 * on all of them."
 *
 * The same strip k-kut.com draws (k-kut components/ChristmasBannerStrip.tsx): same words, same look, and it
 * goes to the Christmas page on k-kut.com. It keeps k-kut's window too, from
 * the one holiday calendar, because the page it points to closes on that same day; a strip that outlived it would
 * send a visitor to a page that has gone home. components/SeasonalTouch.tsx marks <html data-offer="christmas"> while
 * the window is open, and app/seasonal.css shows the strip only then. Used by server and client pages alike.
 */
const CHRISTMAS_PAGE = 'https://www.k-kut.com/christmas';

export default function ChristmasStrip() {
  return (
    <div className="gpm-christmas-strip px-5 py-3">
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
