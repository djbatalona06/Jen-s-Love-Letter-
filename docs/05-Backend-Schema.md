# 05 · Backend Schema (Cloudflare D1)

Source of truth: `ourbook/migrations/0001_init.sql`.

| Table | Columns | Notes |
|---|---|---|
| `letters` | day 1–24 (PK), title, body, opened, opened_at, opened_by | Seeded with the 24 titles. Body is only sent after it is opened. |
| `bucket` | id, title, note, category (`ideas/places/dates/goals`), done, **author**, created_at | author = signed-in email |
| `map_pin` | id (always 1), pin (4 chars), created_by, created_at | one shared map, one pin |
| `map_members` | email (PK), joined_at | who joined with the pin |
| `map_shapes` | id, label, color `#rrggbb`, points JSON `[[lat,lng],…]`, **author**, created_at | 3–500 points |
| `pin_attempts` | email, at (ms) | wrong guesses, for the 5-per-hour limit |
| `meta` | k, v | `saved_at` stamp for "Save our book" |

Users are not stored: Cloudflare Access proves who someone is, and `ALLOWED_EMAILS` says who may come in.

## API (all need sign-in; writes need `x-ob: 1`)
| Call | Does |
|---|---|
| `GET /api/me` · `POST /api/save` | who I am · stamp the save |
| `GET /api/letters` · `POST /api/letters/:day/open` | states + countdowns · open if the date allows (else 403) |
| `GET/POST /api/bucket` · `PATCH/DELETE /api/bucket/:id` | list, add · tick done (anyone) or edit/delete (author) |
| `GET /api/map` · `POST /api/map/pin` · `POST /api/map/join` | state · make a pin · join with a pin |
| `POST /api/map/shapes` · `DELETE /api/map/shapes/:id` | add outline · remove (author) |
