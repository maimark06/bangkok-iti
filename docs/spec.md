# Bangkok Trip App — Build Spec

Paste this whole file into Claude Code alongside `places.json`.

---

## 0. Context

Four friends, Bangkok, **Fri 14 Aug → Mon 17 Aug 2026**.
Base: **Maison Hotel Bangkok**, 18 Sukhumvit Soi 2 & 4, Khlong Toei — ~3 min walk to **BTS Nana**.
Arrive Fri 13:00 (flight lands). Depart Mon 15:00 (flight leaves).

Two Google Maps lists: `tham quan` (35 sights) and `măm` (63 food). **95 of 98 captured** in `places.json`. They will visit maybe 25.

### The time budget — the headline number

| Block | Usable hours | Why |
|---|---|---|
| Fri 14 | ~6h (16:00–22:00) | Land 13:00 → immigration + bags + 50 min transfer → hotel ~15:30 |
| Sat 15 | ~13h | Full day |
| Sun 16 | ~13h | Full day |
| Mon 17 | ~3h (08:00–11:00) | Must leave hotel ~11:30 for a 15:00 flight |
| **Total** | **~35h** | Minus heat breaks, transit and rest → **~24h of real activity** |

95 places at ~70 min average ≈ 110 hours of wants against ~24 hours of supply. **Show this ratio on the home screen.** That's the feature.

---

## 1. Stack

- Single-page **React + Vite + Tailwind**, TypeScript.
- **No backend, no API keys.** All data from local `places.json`.
- **PWA**: manifest + service worker, precache everything, fully offline (patchy roaming).
- **localStorage** for votes, itinerary state, "done" ticks. No accounts.
- **Responsive, two layouts** — see §1a. Mobile 375px is the primary target; desktop ≥1024px is a real second layout, not a centred column.
- Deploy static to **Vercel**. One URL all four open. See §10.

## 1a. Layout

**Mobile (<1024px)** — the primary case: one thumb, walking around, 34°C. Four-tab bottom bar, full-width cards, tap targets ≥44px.

**Desktop (≥1024px)** — a persistent two-pane split:

```
┌──────────────────┬───────────────────────┐
│ Plan Places Map  │                       │
│──────────────────│      ● Chinatown      │
│ CHINATOWN  (20)  │     ● ●                │
│  Nai Mong    4.3 │   ●   ★ hotel          │
│  Kuay Jab    4.5 │                       │
│  Ba Hao      4.3 │   ● Siam               │
│                  │                       │
│ SIAM       (20)  │        ● Old City      │
│  Go-Ang      4.2 │                       │
└──────────────────┴───────────────────────┘
```

- Left pane (~420px, scrolls): whichever of Plan / Places is selected. The tab bar moves to the top of this pane.
- Right pane (fills): the map, always visible, never a tab on desktop. The Map tab disappears from the bar at this breakpoint.
- **Hovering a row highlights its pin**; clicking a row pans and opens the place sheet. Clicking a pin scrolls the list to that row and highlights it. This two-way link is the whole point of the layout — build it properly, not as an afterthought.
- On the Plan tab, the map draws the day's stops in order with a numbered marker each, so a zig-zagging day is visible at a glance rather than something you infer from a warning badge.
- Use a single `useMediaQuery('(min-width: 1024px)')` and branch the shell. Do **not** fork the components — Places, Plan and the place sheet are the same components in both layouts, only the chrome differs.

---

## 2. Data

`places.json` is zone-tagged and ready. Three build-time tasks:

### 2a. Geocode
Only one record has coordinates. Write a one-off Node script: for each `name`, hit Nominatim (OpenStreetMap, no key, 1 req/sec) with `name + ", Bangkok, Thailand"`, write `lat`/`lng` back. Log anything that fails or lands >30 km from 13.75/100.52. **Commit the result — never geocode at runtime.**

### 2b. Verify hours
Every place needs `hours` and `closedDays`. Records carrying a `verify` field flag a known risk. The ones that will actually break the day:

- **Wattana Panich** — closes ~19:30 and sells out. Michelin beef noodle, and it's in the hotel's own zone (Ekkamai).
- **Rung Rueang Pork Noodles** — lunch trade, shuts mid-afternoon.
- **Jeh O Chula** — evening only, and the queue runs through the **QueQ app**. Join it before leaving the hotel, not on arrival.
- **Jodd Fairs Ratchada** — opens ~16:00. Useless before then.
- **Banthat Thong** — the group's own note: fills up around 18:30.
- **Chatuchak / Sicha @Chatuchak** — **weekends only**, so 15 or 16 Aug or never.
- **Thipsamai** — dinner only, opens ~17:00.
- **Song Wat / Talat Noi cafés (SCR, Wanjai)** — daytime; most shut by 18:00.
- **Nai Mong Fry Oyster** — frequently shut Mondays.
- **Trok Mor Morning Market** — very early morning only.
- **Rajadamnern Muay Thai** — fight nights only, not daily.

### 2c. Bad data to fix
- **Mookrathai is in Malaysia.** Prices are in MYR and the pin sits near Borneo. Their own note says *"doublecheck đi b"* — they were right. Swap for a Bangkok mookata place.
- **Siam Paragon** is pinned as "Permanently closed". Bad pin on a shop inside; the mall is open. Re-pin.
- **Central Park Bangkok vs Dusit Central Park** — almost certainly one complex. Dedupe.
- **Jurassic World: The Experience** — the pin (13.7044, 100.5022) puts it on the west bank, not central. Confirm the venue and that it's still running in Aug 2026.
- **Fish maw soup** — 5 reviews, vague pin. Confirm the actual stall.
- **8 places have no usable location**: Number One Massage, Hidden Bangkok Bistro, ART Space by MOCA, Sicha premium Thai tea, MATCHA & MORE, Tid Munz Buffet, Pa Nee Kung Chae Nam Pla, I love Thai Food. All tagged `zone: "unknown"`.
- **3 food entries never loaded** (Google's list view hard-stops at 60). Ask the user for those names.

---

## 3. Zones

Bangkok clusters cleanly. Inside a zone is walking or a sub-10-min Grab. Crossing zones costs 25–50 minutes each way. Zones are defined in `places.json`, keyed to the hotel at BTS Nana.

**Where their list actually is:**

| Zone | Places | From hotel |
|---|---|---|
| `chinatown` — Yaowarat / Song Wat / Talat Noi | **20** | 30 min |
| `siam` — Siam / Ratchaprasong / Pratunam | **20** | 12 min |
| `banthatthong` — Banthat Thong / Sam Yan | 8 | 25 min |
| `sukhumvit` — hotel zone, Nana → Ekkamai | 8 | 0 |
| `oldcity` — Rattanakosin | 8 | 40 min |
| `silom` | 5 | 20 min |
| everything else | 17 | 20–95 min |
| `unknown` | 9 | — |

**Chinatown and Siam hold 40 of 95 places between them.** That's the plan, more or less. Chinatown alone has 17 food entries — one evening there covers maybe five of them.

The trap zones:

- **`daytrip_east`** — Ancient City + Erawan Museum. Same direction, ~30 min apart, so they pair. Together: a full day.
- **`daytrip_west`** — Maeklong + Damnoen Saduak. Opposite direction. Also a full day.
- **`outer`** — Chocolate Ville, Safari World, Liabduan, Train Night Market. Grab-only, 45–75 min each way.

**They have room for exactly one.** The app must say so out loud.

---

## 4. Screens

**Three tabs: Plan, Places, Map.** (There's no "Me" tab — with no group voting there's no identity to manage. See §5.) On desktop, Map stops being a tab and becomes the right pane, leaving two.

### Tab 1 — Plan (default)

Top: the reality-check card.

```
  4 days · ~24h of real time
  95 places saved · ~110h of wants
  ████░░░░░░░░░░░░░░░░  22% will fit
```

Below: four day cards. Each shows its zone(s) as coloured chips, a timeline of slotted places, and a running **zone-hop counter**.

**Rules the planner enforces:**

- Max **2 zones per day**. A third turns the card amber: "3 zones = ~90 min in transit."
- A place slotted outside opening hours → red, with the real hours shown.
- A `daytrip_east` / `daytrip_west` / `outer` place → that day locks to that zone alone; every other zone chip greys out.
- Slotted duration > available hours → show the overflow in minutes.

Drag to reorder within a day, drag between days, long-press to remove.

### Tab 2 — Map

Leaflet + OpenStreetMap tiles (no key). Pins coloured by zone via the `color` field. Hotel is a distinct marker. Filters across the top: type (eat / visit / both), zone, priority, Michelin, ★ starred only. Hidden places never render. Tap a pin for the place sheet. A "fit to selection" button.

**On desktop this is not a tab** — it's the permanent right pane (§1a). Same component, same filters, mounted differently. Keep the map instance alive across tab switches so it doesn't re-tile every time.

### Tab 3 — Places

Full list **grouped by zone**, zones sorted by travel time from the hotel. Zone header shows count and from-hotel minutes. Each row: name, rating, price band, cuisine, the group's original note (**keep the Vietnamese verbatim — it's theirs and it's the most useful field in the dataset**), hours-warning dot, Michelin mark, and the ★ / ✕ controls (§5).

Sort within zone by starred first, then priority, then rating. Search filters name + note. The **Copy my shortlist** button lives in this tab's header.

**Handle `alternativeTo`.** Several entries are explicitly the same dish twice — their note on Guay Jub Ouan Pochana says *"ăn thay nai ek cx đc tại món y chang"* (works instead of Nai Ek, same dish). Pairs already tagged: Nai Ek ↔ Guay Jub Ouan, Lek ↔ T&K Seafood, Zeed Station ↔ Phed Mark, Ginger Farm ↔ I Love Thai Food. Render these linked with a "pick one" badge so the group doesn't burn two meals on the same bowl.

*(No fourth tab. The old "Me" tab existed to hold per-person votes; §5 removed those. Its two useful bits moved: **Copy my shortlist** to the Places header, **Export itinerary as text** to the Plan header.)*

---

## 5. Shortlist

**There is no group voting in this app.** With no backend, localStorage is per-device and per-browser, so anything presented as a group vote would show four people four different answers while looking authoritative. Group decisions happen in their chat. Don't build voting, don't build vote sync, don't add a "share your votes" button.

What replaces it is a **personal shortlist** — deliberately framed as *yours*, so there's no sync expectation to break.

Two states per place, both default off:

- **★ Starred** — I want this. Starred places get a filled marker on the map and float to the top of their zone group.
- **✕ Hidden** — not for me. Drops out of the default list view and off the map.

That's it. No third state, no scoring, no consensus badges.

**Why it earns its place:** 95 entries is too many to hold in your head. The job is filtering to ~20 you'd actually consider, then planning from those. Starring does that; a vote tally wouldn't have.

**UI:**
- Star and hide are the two trailing controls on every place row, and on the place sheet.
- A persistent filter chip row: **All / ★ Starred / Unrated**, plus a **Show hidden** toggle. Default is All-minus-hidden.
- Counter in the header: `★ 18 · hidden 31 · 46 left to sort`. That's the progress bar for the actual task.
- The **Plan** tab's "add a place" picker defaults to starred-only.
- Empty state on first run: *"Star what you want, hide what you don't. This is just for you — it stays on this device and isn't shared with anyone."* Say it once, plainly, and never imply otherwise anywhere else in the UI.

**Storage:** one localStorage key, `{ starred: string[], hidden: string[] }` of place ids. No person-picker, no identity — the app doesn't need to know which of the four you are.

**Export:** keep a single **Copy my shortlist** button that produces plain text (`★ Nai Mong Fry Oyster — Chinatown`, one per line, grouped by zone) to paste into the group chat. Plain text, not base64 — it's for humans to read in the chat, not for the app to re-import. There is no import.

---

## 6. Costs

Per-person THB estimate per place from `priceTHB`, rolled up to a daily per-person total. Add transit: ~150 THB/person/day on BTS+MRT, ~250 if the day includes a zone the train doesn't reach (`oldcity`, `thonburi`, `outer`, both day trips). Show a trip total. They just want to know if a day is a 600 THB day or a 2,500 THB day.

Note Copper Beyond Buffet at ฿2,000+/head is the single most expensive item on either list, and Mookrathai's prices are in MYR because the pin is wrong.

---

## 7. Seed itinerary

Ship this pre-loaded. It's geographically coherent and they can tear it up.

**Fri 14 — Sukhumvit + Ratchada.** Hotel ~15:30. **Terminal 21 Asok** (one BTS stop) for a cheap food-court dinner and a look around. Then MRT Sukhumvit → Thailand Cultural Centre for **Jodd Fairs Ratchada** (opens 16:00, good late). Low effort on a travel day.
*Swap option:* **Wattana Panich** in Ekkamai is Michelin beef noodle in their own zone — but it closes ~19:30, so it's Terminal 21 **or** Wattana Panich, not both.

**Sat 15 — Old City → Chinatown.** Out by 08:00 to beat the heat. **Wat Pho** at opening, cross-river ferry to **Wat Arun**, lunch in the Old City (**K. Panich** sticky rice). Grab 10 min to **Talat Noi** ~13:30 for the street art, then **Song Wat Rd** cafés (**SCR**, **Wanjai**) mid-afternoon while they're still open. Break, then **Yaowarat** from 18:00 — the zone has 17 food entries, so pick four: **Nai Mong Fry Oyster**, **Kuay Jab Mr. Joe**, **Ann Guay Tiew Kua Gai**, finish at **Ba Hao Tian Mi**. One 10-minute hop all day.

**Sun 16 — Siam → Banthat Thong.** BTS to Siam ~09:30. Malls through the worst of the heat: **Siam Paragon**, **Siam Square**, **centralwOrld**, **EVEANDBOY**, **Big C Ratchadamri**. Lunch at **Go-Ang Kaomunkai Pratunam**. **Erawan Shrine** (two minutes from centralwOrld). Around 17:00 move to **Banthat Thong** — one stop over — and eat from 18:30: **Here Duan**, **Baan Kook Kai**, **Chula 50**, **SOURI** for dessert.
**Set the QueQ queue for Jeh O Chula before leaving Siam** if they want it; the walk-up line is brutal.

**Mon 17 — short.** Breakfast near the hotel, a massage or a last Terminal 21 run, out by 11:30.

**What this cuts:** Ancient City, Erawan Museum, Maeklong, Floating Market, Chocolate Ville, Safari World, Train Night Market, Wat Paknam, ICONSIAM, the dinner cruise, Chatuchak, Khao San, Muay Thai, and roughly 13 Chinatown food entries. Present these as a visible **"Not this trip"** section rather than silently dropping them — seeing the list is what makes the tradeoff feel fair.

**The one real decision:** a day trip replaces Sunday entirely, and Siam + Banthat Thong both die. Build it as a toggle on the Sunday card — flipping it swaps the whole day and shows exactly what gets displaced.

---

## 8. Build order

1. Geocode script → `places.json` with coordinates
2. Data layer, zone grouping, `alternativeTo` links, localStorage schema
3. Places tab (the list is the core; get it right first)
4. Plan tab with seed itinerary and zone-hop rules
5. Map tab
6. **Desktop two-pane shell** (§1a) — including the two-way hover/click link between list and map
7. Shortlist: star / hide, filter chips, counter, copy-as-text
8. PWA shell, offline, install prompt, update toast
9. Costs
10. **Deploy to Vercel** (§9) — do this early enough that the group can open it on their phones and start starring while the rest is still being built
11. Verify hours for every `verify` record

---

## 9. Deployment

Static site, no backend, no env vars, no secrets. **Vercel.**

**Setup:** push the repo to GitHub, import it at vercel.com, accept the auto-detected Vite preset (`npm run build` → `dist`). Every push to `main` redeploys; every branch gets its own preview URL. Result is `bangkok-trip-<hash>.vercel.app` — unguessable enough for a trip app with no personal data in it. Add a custom domain later if you want something typeable.

Vercel's free Hobby plan covers this comfortably — 100 GB bandwidth and 1M edge requests a month against four people opening a ~2 MB app. Note Hobby is for personal, non-commercial projects, which this is. There's no overage billing; if a limit were somehow hit the project pauses rather than charging.

**Requirements that matter for this app:**

- **HTTPS is mandatory** for the service worker and PWA install. Vercel gives it automatically. This is also why a plain file:// or a LAN IP won't work.
- **Serve from the domain root**, not a subpath. Keeps the service worker scope at `/` and avoids the Vite `base` config fiddling that GitHub Pages would need. If you'd rather use GitHub Pages, set `base: '/<repo>/'` in `vite.config.ts` and scope the SW to match — it works, it's just more to get wrong.
- **SPA rewrite:** add `vercel.json` with `{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }` so deep links don't 404.
- **Cache headers:** let Vercel fingerprint the Vite assets (immutable, 1 year) but serve `index.html` and the service worker with `no-cache`, or people will be stuck on a stale build mid-trip.
- **Bust the SW on deploy.** Use `vite-plugin-pwa` with `registerType: 'autoUpdate'` and show a small "new version — reload" toast. Without this, someone who opened it once in August is still running the August build when you fix a wrong opening time.

**Alternatives, if you'd rather:** Netlify and Cloudflare Pages are equivalent for this — same free static hosting, HTTPS, git-connected. Pick on familiarity; nothing in this app depends on Vercel specifically.

**One thing to tell the group:** localStorage is per-device *and* per-browser, so your phone and your laptop hold separate shortlists. This is exactly why §5 dropped group voting rather than faking it — the app never claims to share anything. The one line in the shortlist empty state covers it; don't add reassurances elsewhere that contradict it.

---

## 10. Verification step

Before calling it done:

- Every place has a lat/lng inside greater Bangkok. Print outliers — Mookrathai will be one; it should have been replaced by then.
- Nothing sits in `zone: "unknown"` without a visible warning in the UI.
- The seed itinerary passes its own rules: no day over 2 zones, nothing scheduled outside opening hours.
- Every `alternativeTo` pair resolves to a real place ID in both directions.
- Load the deployed URL on an actual phone, turn on airplane mode, confirm it still works.
- Resize a desktop browser through the 1024px breakpoint and back — no lost state, no map that fails to re-tile, no duplicate map instances.
- Deep-link to a sub-route and hard-refresh: must not 404 (the `vercel.json` rewrite).
- Deploy twice and confirm the second deploy prompts a reload rather than serving stale, and that starring survives the update.
- Grep the finished UI for the words "vote", "everyone", "group", "we", "shared", "sync". Nothing should imply another person can see your stars.
- Sum the seed itinerary's durations per day against §0 and confirm nothing overflows.
