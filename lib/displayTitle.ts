/* The title a listener sees. Display only: the stored title is never changed.
   GD, 2026-12-12: show each song by its SSOT title, the STL title of its track number ("their SSOT titles"),
   so versions stay apart: "CHRISTMAS STAR - Indie" and "CHRISTMAS STAR - MOD", "DARK CLOUD - 2 - Cello",
   "EVEN IF I TRIED - F". This replaces the 2026-11-28 rule that cut everything after the first " - ".
   The one note never shown is "Exclusive to SpiderCues" (GD, 2026-09-25). */
const NEVER_SHOWN = / - Exclusive to SpiderCues$/i;

export function displayTitle(title: string): string {
  const clean = title.replace(NEVER_SHOWN, '').replace(/\s{2,}/g, ' ').trim();
  return clean || title.trim();
}

/** The same track with its title cleaned for display; id, artist and stream are untouched. */
export function withDisplayTitle<T extends { title: string }>(track: T): T {
  return { ...track, title: displayTitle(track.title) };
}
