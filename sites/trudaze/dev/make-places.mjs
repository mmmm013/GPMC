/* Makes src/app/places.json: every US town's name, state, middle point and size, so "Use where I am" can say
   the town's name on the phone itself, with no outside service asked (GD's review, 2026-12-18, fix 6).
   Source: the US Census Bureau's Gazetteer of places (public domain), e.g.
   https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_place_national.zip
   Run: node dev/make-places.mjs <path to 2024_Gaz_place_national.txt>
   Each row is [name, state, lat*100, lon*100, radius in tenths of a km]. */
import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2];
if (!src) { console.error('usage: node dev/make-places.mjs <Gazetteer places .txt>'); process.exit(1); }
const lines = readFileSync(src, 'utf8').split('\n').map((l) => l.split('\t').map((x) => x.trim()));
const head = lines.shift();
const col = (n) => head.indexOf(n);
const [ST, NAME, LAND, LAT, LON] = ['USPS', 'NAME', 'ALAND', 'INTPTLAT', 'INTPTLONG'].map(col);

/* "Normal town" -> "Normal", "Nashville-Davidson metropolitan government (balance)" -> "Nashville-Davidson".
   The Census adds the kind of place in lower-case words (or "CDP") after the name. */
export function plainName(n) {
  const words = n.replace(/\s*\([^)]*\)\s*$/, '').split(' ');
  while (words.length > 1 && (/^[a-z]/.test(words[words.length - 1]) || words[words.length - 1] === 'CDP')) words.pop();
  return words.join(' ');
}

const rows = [];
for (const r of lines) {
  if (r.length < head.length || !r[NAME]) continue;
  const lat = Number(r[LAT]), lon = Number(r[LON]), land = Number(r[LAND]);
  if (!isFinite(lat) || !isFinite(lon)) continue;
  const km = Math.sqrt(Math.max(land, 0) / Math.PI) / 1000;
  rows.push([plainName(r[NAME]), r[ST], Math.round(lat * 100), Math.round(lon * 100), Math.round(km * 10)]);
}
const out = new URL('../src/app/places.json', import.meta.url);
writeFileSync(out, JSON.stringify(rows));
console.log(`${rows.length} places written to src/app/places.json`);
