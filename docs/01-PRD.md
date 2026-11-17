# Spec: "Our Book" — Jen's Advent Calendar of Love

**Status:** Spec only. No building in this session.
**Reference:** https://sugarslove.framer.website/ (Framer build, used as the visual and copy source)
**Revision:** 2 (applies Jen's feedback: 3 tabs, Bucket defined, cloud save, 4-digit pin, 2026 copy, fresh phone layout)

## 1. Context

Jen's Advent calendar of love is a private, two-person web app: 24 letters, one per day of December, each in a sealed envelope. The Framer build is the visual reference. This spec describes a copy of its UI and copy, rebuilt as a standalone app, with these deliberate changes:

1. **No envelope can be opened before its December date.** Envelopes are locked with a countdown until then.
2. **Map is a real feature** (Leaflet, §6), not a placeholder.
3. **Bucket tab is defined** (ideas, places, dates, goals, §6).
4. **Us tab is removed.** The nav has three tabs.
5. **Saving is to the cloud**, not the device (§7).
6. **All Framer branding and Framer-specific code is removed.**

## 2. Global rules

| Rule | Detail |
|---|---|
| Today's date | Build as if today is Nov 17, 2026. All envelopes are locked until their date. |
| Date source | Viewer's local device date. Dec 1 unlocks at 00:00 local time on Dec 1. |
| Year | Copy and countdowns use 2026. Each envelope unlocks on Dec N of the current year. After Dec 31, all 24 stay unlocked. |
| Framer | No Framer badge, no `framer-*` classes, no `framer.website` generator tags, no Framer scripts. |

## 3. Visual system (from Framer build)

**Fonts**
- Lora (serif), fallback Georgia, serif. Headings, letter titles, body copy.
- Nunito (sans), fallback ui-rounded, system-ui, sans-serif. UI labels, buttons, tabs.

**Colors**

| Token | Hex | Use |
|---|---|---|
| bg-cream | #FFF9EB | Page background |
| card-bg | #FFFDF8 (rgb 255,254,250) | Letter cards |
| ink-green | #2E443B | Primary text, button text |
| tab-active | #365B48 (rgb 54,91,72) | Active tab text |
| sage-muted | #7D8779 | Muted text, inactive tabs, labels |
| sage-accent | #7C9970 | Accent |
| sage-tint | #D8E3CD | Soft fills |
| chip-selected | #E3EBCF | Selected filter chip |
| border | #DADFD5 (rgb 223,224,212) | Card and chip borders |
| pink | #EBCAD0 | Accent |
| butter | #F0E3AC | Accent |
| blue-tint | #CEDFE8 | Accent (Map, Bucket) |

**Shape and depth**
- Card: 1px border, 11px radius, padding 15px 17px 13px.
- Chips and buttons: 1px border #DADFD5, 9px radius, padding 8–9px 13px, weight 750.
- Shadows: `0 4px 8px #344A3910` (cards); `0 6px 25px rgba(0,0,0,0.133)` (lifted elements).
- Dots and markers: 50% radius, 5–6px and 26px.

**Type scale (observed on desktop)**
- 46px: hero heading.
- 25px, 21px, 15px, 14px: section and body.
- 19px: letter card titles (24 instances).
- 13px, 12px, 11px, 10px: labels and meta.
- 9px, 8px: tiny caps labels (DECEMBER NN, FOR YOU, OPEN ME), uppercase with letter-spacing.

**Layout**
- Desktop: 1200px container, matching the Framer build.
- Tablet: 810–1199.9px, same grid, fewer columns.
- **Phone (under 810px): fresh design** (Jen's choice). Uses the same colors, fonts, radii, and shadows from this section. Single column, 16px side gutters, no horizontal scroll. The tab bar becomes a bottom bar of three tabs.

## 4. Header, tabs, and Letters page

**Header**
- Brand: "Our Book." (bold), tagline "A little collection of us."
- Right side: status text **"Saved to the cloud"** and the **"Save our book"** button (bordered, #DADFD5, 9px radius).
  - The Framer build said "Saved on this device." It becomes "Saved to the cloud" to match the cloud save (§7). Confirm if you want the original wording.

**Tab bar (3 tabs, Nunito 750–800)**
- Letters (default, `aria-current="page"`), Map, Bucket.
- Active: #365B48, weight 800. Inactive: #7D8779, weight 600. Padding 17px 22px.

**Letters page, top to bottom**
1. **Hero**
   - Eyebrow: "JUST FOR THE TWO OF US"
   - H1 (46px Lora): "Twenty-four little reasons to smile."
   - Sub: "A letter a day. A little more us, every December."
   - Line: "you + me", then **"A little love, waiting to be opened."** (bold)
   - Note: "Originally written for December 2026. Ready whenever you are."
2. **Progress**
   - Counter: "0 / 24 opened"
   - Filter chips: **All letters** (default, selected) and **Ready to open**.
3. **Collection**
   - Label: "THE ADVENT COLLECTION · 01—24"
   - Grid of 24 envelope cards, Dec 1 to Dec 24.
4. **Archive**
   - Heading: "Our little archive"
   - Count: "0 letters to return to"
   - Copy: "Your opened letters will live here. A little lovelier with every page."
   - Footer lines: "Made of little moments.", "YOURS. MINE. OURS.", "24 little letters are ready for you."

## 5. Envelope cards (locked until date)

Each of the 24 cards has:

| Field | Value |
|---|---|
| Date label | "DECEMBER 01" … "DECEMBER 24" (8–9px caps) |
| Tag | "FOR YOU" |
| Title | Ember, Quiet, Pockets, Table, Laughter, Detour, Softness, Warmth, Rhythm, Rain, Wishes, Halfway, Notice, Mending, Windows, Stories, Unplanned, Everyday, Rest, Elsewhere, Solstice, Anticipation, Keepsakes, Home |
| Action | "OPEN ME" button with envelope icon (14px) |

**States**

| State | When | Card shows | Action |
|---|---|---|---|
| **Locked** | Before the card's December date. True for all 24 today (Nov 17, 2026). | Title, countdown "Opens in N days", greyed card, lock icon | **No "OPEN ME" button. Cannot open.** |
| **Ready** | On or after the card's date, not yet opened | Full color, "OPEN ME" button | Opens the letter |
| **Opened** | After the user opens it | Counted in the progress counter, letter readable | Re-read allowed |

- **Today, every envelope is Locked.** The counter stays at "0 / 24 opened". "Ready to open" shows zero cards.
- Countdown: "Opens in N days", where N is days from the viewer's local date to that card's December date. On Nov 17, Dec 1 reads "Opens in 14 days".
- Locks are enforced in the UI and on the server. Editing the URL, localStorage, or the DOM must not open a locked card.

## 6. Map and Bucket tabs

**Map (Leaflet)**
- Base map: Leaflet (https://leafletjs.com/).
- **Outline and color:** the user draws a rough outline on the map and picks a color for it, so places can be color-coded.
- **Sharing with a two-way pin code:** a shared map is linked to a **4-digit pin**. Both people enter the same pin to join. Both see the same outlines and colors. Changes sync both ways.
- Pin is 4 digits. Expiry and reset rules are not specified yet (§11).

**Bucket (ideas, places, dates, goals)**
- A shared list of things to do together.
- Four categories, each with its own chip and color from §3: **Ideas**, **Places**, **Dates**, **Goals**.
- Filter chips for the four categories plus **All**.
- Each item has a title, optional note, category, and a done checkbox.
- Add, edit, and delete items. Done items move to the bottom of the list.
- Items sync to the cloud, so both people see the same list.

## 7. Data and saving

- **Save to the cloud.** "Save our book" writes the whole book (letters opened, Map shapes and colors, Bucket items) to the cloud. Both people's data lives there.
- Letters: 24 records with `date` (Dec N), `title`, `body` (placeholder), `opened` (bool), `openedAt`.
- Map: shapes, colors, pin, and the two linked users.
- Bucket: items with `title`, `note`, `category`, `done`.
- The cloud store is shared between the two people. Reads and writes need a signed-in user (Jen and her partner), not device storage.
- Locks (§5) are checked on the server, not only in the page.

## 8. Letter text (placeholders)

Each letter body is `[Letter for Dec N: title]`. Jen will provide the 24 letter texts later. No invented copy ships with the app.

## 9. Framer removal checklist

- [ ] Remove the "Create a free website with Framer…" footer badge (`framer-…__badge`, `data-framer-name="Light"`).
- [ ] Remove `framer-*` class names and `data-framer-*` attributes.
- [ ] Remove Framer generator meta and body classes (`framer-release-stable`, `editorbar`, `notranslate`).
- [ ] No Framer scripts, fonts, or CDN references.

## 10. Acceptance criteria

1. On Nov 17, 2026, all 24 cards show **Locked** with a countdown. None can be opened.
2. Counter reads "0 / 24 opened". "Ready to open" is empty.
3. Each card unlocks only on its own December date, in the viewer's local time.
4. Nav has exactly three tabs: Letters, Map, Bucket. No Us tab anywhere.
5. Header, hero, archive, and copy match §4 word-for-word, with 2026 in the hero note.
6. Fonts, colors, radii, and shadows match §3 on desktop and tablet.
7. Phone layout is single column, 16px gutters, bottom tab bar, no horizontal scroll at 390px.
8. "Save our book" saves to the cloud, and both people see the same data after reload.
9. Map supports outline drawing, color, and sharing with a 4-digit pin.
10. Bucket supports the four categories, add/edit/delete, and done state.
11. No Framer branding or Framer code appears anywhere.

## 11. Remaining items to confirm (not blocking the spec)

1. **Status text:** "Saved to the cloud" replaces "Saved on this device" (my call from "save to the cloud"). Keep the old wording if you prefer.
2. **Pin rules:** Should a 4-digit pin expire, and can it be reset? (Default if no answer: no expiry, reset by either person.)
3. **Bucket item fields:** Title, note, category, done is my proposal. Add a due date or an owner if you want.

## 12. Verification (build phase, later)

- Mock the date to Nov 17, 2026: all 24 cards locked, counter 0/24, no OPEN ME action works.
- Mock Dec 1 and Dec 2: only the matching card unlocks each day.
- Compare header, hero, tabs, and archive text against §4 word-for-word.
- Save from one browser, reload from a second signed-in browser: data matches.
- Map: draw an outline, color it, create a 4-digit pin, join from a second browser, confirm both see it.
- Bucket: add items in each category, mark one done, confirm sort order and sync.
- Check at 390px: bottom tab bar, no horizontal scroll.
