// One-off geocoder for places.json. Run: node scripts/geocode.mjs
// Queries Nominatim (OSM) at 1 req/sec, writes lat/lng back into places.json.
// Never runs at runtime — the app ships with committed coordinates.
//
// A hit is only accepted if it lands inside a plausibility circle for the
// place's tagged zone (zone assignments are high-confidence per the spec).
// A wrong pin is worse than no pin, so implausible hits become failures.
// Matches found only via location context (mall / road / district name)
// get `geoApprox: true` so the UI can show them as approximate.

import { readFile, writeFile } from 'node:fs/promises';

const FILE = new URL('../places.json', import.meta.url);
const CENTER = { lat: 13.75, lng: 100.52 };
const FAR_KM = 30;
const USER_AGENT = 'bangkok-trip-planner-geocoder/1.0 (one-off build script; minhmaithien@gmail.com)';

// Rough zone centroids + acceptance radius (km). Deliberately tight for the
// central zones: better to fail than to pin a Chinatown shop in Sathorn.
const ZONE_CHECK = {
  sukhumvit:    { lat: 13.7380, lng: 100.5608, km: 5.0 },
  siam:         { lat: 13.7463, lng: 100.5372, km: 2.0 },
  banthatthong: { lat: 13.7395, lng: 100.5240, km: 2.0 },
  chinatown:    { lat: 13.7390, lng: 100.5125, km: 2.0 },
  oldcity:      { lat: 13.7530, lng: 100.4960, km: 2.8 },
  silom:        { lat: 13.7265, lng: 100.5330, km: 2.2 },
  riverside:    { lat: 13.7270, lng: 100.5100, km: 2.5 },
  ratchada:     { lat: 13.7700, lng: 100.5730, km: 3.0 },
  chatuchak:    { lat: 13.7995, lng: 100.5510, km: 3.0 },
  thonburi:     { lat: 13.7400, lng: 100.4700, km: 6.5 },
  daytrip_east: { lat: 13.5700, lng: 100.6300, km: 12 },
  daytrip_west: { lat: 13.4500, lng: 100.0500, km: 40 },
  outer:        { lat: CENTER.lat, lng: CENTER.lng, km: 40 },
  unknown:      { lat: CENTER.lat, lng: CENTER.lng, km: 40 },
};
// Day-trip / outer places are outside Bangkok proper, so the ", Bangkok" suffix
// guarantees a miss — query those with ", Thailand" first.
const NON_BANGKOK = new Set(['daytrip_east', 'daytrip_west', 'outer']);

// The list name and the OSM name sometimes differ — known aliases, tried first.
const ALIASES = {
  thipsamai: ['Thip Samai'],
  'erawan-shrine': ['Erawan Shrine'],
  'lek-seafood': ['Lek & Rut Seafood', 'Rut and Lek Seafood'],
  'train-night-market': ['Talat Rot Fai Srinagarindra', 'Train Night Market Srinakarin'],
  'baan-kuay-tiew-ruathong': ['Baan Kuay Tiew Rua Thong', 'Ruathong Boat Noodle'],
  'after-you-chinatown': ['After You Yaowarat'],
  souri: ['Souri'],
  'zeed-station': ['Zeed Station'],
  'sicha-chatuchak': ['Sicha Chatuchak'],
};

// Shops inside a named venue (mall / road) whose own name Nominatim can't
// resolve: pin the venue instead, always marked geoApprox. For these ids the
// generic name variants are skipped — chain names match wrong branches across
// town, and a mall pin beats a confidently wrong one.
const VENUE_HINTS = {
  nextopia: 'Siam Paragon',
  eveandboy: 'Big C Supercenter', // zone check pins it to the Ratchadamri one
  yenlyyours: 'centralwOrld',
  'khiri-tea': 'centralwOrld',
  'easy-buddy': 'centralwOrld',
  'somboon-cw': 'centralwOrld',
  yoguruto: 'centralwOrld',
  'copper-buffet': 'Gaysorn Amarin',
  'kubkao-kubpla': 'Terminal 21 Asok',
  'scr-songwat': 'Song Wat Road',
  'wanjai-songwat': 'Song Wat Road',
  'baan-kook-kai': 'Banthat Thong Road',
  souri: 'Banthat Thong Road',
  'zeed-station': 'Banthat Thong Road',
  'after-you-chinatown': 'Yaowarat Road',
  'sicha-chatuchak': 'Chatuchak Weekend Market',
  'train-night-market': 'Seacon Square',
  thipsamai: 'Maha Chai Road',
};

// Never geocode these: the only Nominatim candidates are documented wrong
// matches, and the source list had no usable pin. They stay coordinate-less
// until a human confirms the real location.
const NO_GEOCODE = {
  'fish-maw-soup': 'vague 5-review pin; only candidate is a different stall in Talat Phlu',
  mookrathai: 'the saved place is in Malaysia — to be replaced, per spec §2c',
  'hidden-bangkok-bistro': 'only candidate is "The Hidden Khaosan X3", a different name',
  'art-space-moca': 'only candidate is "JWD Art Space", a different gallery',
  'matcha-and-more': 'only candidate is "SHINJI Matcha & Dojo", a different shop',
};

// Earlier passes accepted these hits, but manual review showed they are the
// wrong business or wrong branch — strip and re-resolve (or fail honestly).
const DROP_COORDS = {
  'somboon-cw': 'matched the Bantadthong branch, not Central World',
  yoguruto: 'matched the Silom branch, not Central World',
  'train-night-market': 'matched the defunct Ratchada rot fai market, wrong side of town',
  'matcha-and-more': 'matched "SHINJI Matcha & Dojo" — a different shop',
  'art-space-moca': 'matched "JWD Art Space" — a different gallery',
  'hidden-bangkok-bistro': 'matched "The Hidden Khaosan X3" — a different name',
};

// Earlier passes wrongly flagged these as approx — alias matches are exact.
const UNMARK_APPROX = {
  thipsamai: 'alias "Thip Samai" is the exact restaurant',
};

// Accepted hits that review showed are only neighbourhood-level: mark approx.
const FORCE_APPROX = {
  'kuay-jab-mr-joe': 'generic "Kuay Jab" query landed on Nai Ek\'s node — right block, not exact',
  'pratunam-market': 'district-level pin',
  'yaowarat-toasted-buns': 'road-level pin via "Yaowarat"',
  rajadamnern: 'pin is Ratchadamnoen-area, may be ~300m off the stadium',
  'chao-phraya-cruise': 'mid-river pin — no departure pier known',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function haversineKm(a, b) {
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

const plausible = (zone, pt) => {
  const c = ZONE_CHECK[zone] ?? ZONE_CHECK.unknown;
  return haversineKm(c, pt) <= c.km;
};

const coreName = (name) =>
  name
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s[@#].*$/, ' ')
    .replace(/\s-\s.*$/, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function variants(name) {
  const out = [];
  const push = (s) => {
    const t = s?.replace(/\s+/g, ' ').trim();
    if (t && t.length > 2 && !out.some((v) => v.toLowerCase() === t.toLowerCase())) out.push(t);
  };
  const core = coreName(name);
  push(name);
  push(name.replace(/[.'!’]/g, ''));
  push(core);
  push(core.replace(/^The\s+/i, ''));
  push(name.match(/\(([^)]+)\)/)?.[1]); // parenthetical content
  push(name.split(/\s-\s/)[1]); // after " - "
  const words = core.replace(/[.'!’]/g, '').split(' ');
  if (words.length > 2) {
    push(words.slice(0, -1).join(' '));
    push(words.slice(0, 2).join(' '));
  }
  push(core.replace(/[^\x20-\x7E]/g, ' ')); // ascii-only (CJK names)
  if (words[0]?.length >= 6) push(words[0]); // last resort: distinctive first word
  return out.slice(0, 7);
}

// A match is "approx" when the variant that hit shares no word with the core
// shop name — i.e. we only located its mall / road / district, not the shop.
function isApprox(name, matchedVariant) {
  const tokens = (s) =>
    s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 1);
  const core = new Set(tokens(coreName(name)));
  return !tokens(matchedVariant).some((w) => core.has(w));
}

async function query(q, suffix) {
  const url =
    'https://nominatim.openstreetmap.org/search?' +
    new URLSearchParams({ q: `${q}, ${suffix}`, format: 'jsonv2', limit: '1' });
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for "${q}"`);
  const hits = await res.json();
  if (!hits.length) return null;
  const { lat, lon, display_name } = hits[0];
  return { lat: Number(Number(lat).toFixed(7)), lng: Number(Number(lon).toFixed(7)), display_name };
}

// Keep the file's one-line-per-record layout so diffs stay readable.
function serialize(data) {
  const line = (o) => JSON.stringify(o).replace(/,"/g, ', "').replace(/":/g, '": ');
  return (
    '{\n  "_meta": ' +
    JSON.stringify(data._meta, null, 2).replace(/\n/g, '\n  ') +
    ',\n\n  "zones": [\n' +
    data.zones.map((z) => '    ' + line(z)).join(',\n') +
    '\n  ],\n\n  "places": [\n' +
    data.places.map((p) => '    ' + line(p)).join(',\n') +
    '\n  ]\n}\n'
  );
}

const data = JSON.parse(await readFile(FILE, 'utf8'));
const report = { resolved: [], approx: [], failed: [], far: [], lowConfidence: [], rejected: [] };

for (const place of data.places) {
  if (DROP_COORDS[place.id] && place.lat != null) {
    console.log(`RESET  ${place.name} — ${DROP_COORDS[place.id]}`);
    delete place.lat;
    delete place.lng;
    delete place.geoApprox;
  }
  if (FORCE_APPROX[place.id] && place.lat != null && !place.geoApprox) {
    place.geoApprox = true;
    report.approx.push({ place, variant: FORCE_APPROX[place.id] });
    console.log(`MARK   ${place.name} — approx: ${FORCE_APPROX[place.id]}`);
  }
  // An earlier pass flagged alias matches as approx; aliases are exact.
  if (UNMARK_APPROX[place.id] && place.geoApprox) {
    delete place.geoApprox;
    console.log(`UNMARK ${place.name} — ${UNMARK_APPROX[place.id]}`);
  }
  if (place.lat != null && place.lng != null) {
    console.log(`SKIP   ${place.name} (already has coordinates)`);
    continue;
  }
  if (NO_GEOCODE[place.id]) {
    report.failed.push(place);
    console.log(`NOGEO  ${place.name} — ${NO_GEOCODE[place.id]}`);
    continue;
  }

  const suffixes = NON_BANGKOK.has(place.zone)
    ? ['Thailand', 'Bangkok, Thailand']
    : ['Bangkok, Thailand', 'Thailand'];
  const venue = VENUE_HINTS[place.id];
  const aliasList = ALIASES[place.id] ?? [];
  // Venue-hinted ids skip the generic name variants (see VENUE_HINTS comment).
  const names = venue ? aliasList : [...aliasList, ...variants(place.name)];
  // Every variant with the primary suffix, then the top two with the fallback
  // suffix; the venue pin, if any, is the very last resort.
  const attempts = [
    ...names.map((n) => [n, suffixes[0], false]),
    ...names.slice(0, 2).map((n) => [n, suffixes[1], false]),
  ].slice(0, 8);
  if (venue) attempts.push([venue, suffixes[0], true]);

  let accepted = null;
  let matchedVariant = null;
  let venueMatch = false;
  for (const [q, suffix, isVenue] of attempts) {
    await sleep(1100); // Nominatim absolute max: 1 req/sec
    let hit;
    try {
      hit = await query(q, suffix);
    } catch (e) {
      console.log(`ERR    ${place.name}: ${e.message}`);
      continue;
    }
    if (!hit) continue;
    if (!plausible(place.zone, hit)) {
      report.rejected.push({ place, q, hit });
      console.log(`REJ    ${place.name}: "${q}" -> ${hit.lat}, ${hit.lng} (outside ${place.zone} zone)`);
      continue;
    }
    accepted = hit;
    matchedVariant = q;
    venueMatch = isVenue;
    break;
  }

  if (!accepted) {
    report.failed.push(place);
    console.log(`FAIL   ${place.name}`);
    continue;
  }

  place.lat = accepted.lat;
  place.lng = accepted.lng;
  // Hand-curated aliases are exact names for the place; venue pins never are.
  const approx = venueMatch || (!aliasList.includes(matchedVariant) && isApprox(place.name, matchedVariant));
  if (approx) place.geoApprox = true;
  report.resolved.push(place);
  if (approx) report.approx.push({ place, variant: matchedVariant, display_name: accepted.display_name });
  const km = haversineKm(CENTER, accepted);
  if (km > FAR_KM) report.far.push({ place, km, display_name: accepted.display_name });
  if (place.zone === 'unknown') report.lowConfidence.push({ place, display_name: accepted.display_name });
  console.log(
    `OK     ${place.name} -> ${accepted.lat}, ${accepted.lng} (${km.toFixed(1)} km)` +
      (matchedVariant !== place.name ? ` [via "${matchedVariant}"]` : '') +
      (approx ? ' [APPROX]' : '')
  );
}

await writeFile(FILE, serialize(data));

const total = data.places.length;
const had = data.places.filter((p) => p.lat != null).length;
console.log('\n================ GEOCODE REPORT ================');
console.log(`Total places: ${total}`);
console.log(`With coordinates now: ${had} (${report.resolved.length} newly resolved, ${report.approx.length} of those approximate)`);
console.log(`\nFAILED (${report.failed.length}) — no plausible Nominatim result, left without coordinates:`);
for (const p of report.failed) console.log(`  - ${p.name} [zone: ${p.zone}]`);
console.log(`\nAPPROX (${report.approx.length}) — located via mall/road/district only, geoApprox:true written:`);
for (const { place, variant } of report.approx) console.log(`  - ${place.name} [via "${variant}"]`);
console.log(`\nREJECTED candidates (${report.rejected.length}) — hits outside their zone, NOT written:`);
for (const { place, q, hit } of report.rejected)
  console.log(`  - ${place.name}: "${q}" -> ${hit.display_name}`);
console.log(`\n>${FAR_KM} km from ${CENTER.lat}/${CENTER.lng} (${report.far.length}) — legit day trips OR bad pins, review:`);
for (const { place, km, display_name } of report.far)
  console.log(`  - ${place.name} [zone: ${place.zone}] ${km.toFixed(1)} km -> ${display_name}`);
console.log(`\nzone:"unknown" places that geocoded anyway (${report.lowConfidence.length}) — treat as LOW CONFIDENCE, the source list had no usable pin:`);
for (const { place, display_name } of report.lowConfidence)
  console.log(`  - ${place.name} -> ${display_name}`);
console.log('================================================');
