# 04 · UI/UX Brief

Warm cream paper, sage greens, serif headings (Lora), friendly sans labels (Nunito). Quiet, small, lovely. Tokens live in `site/css/tokens.css` and come from the Framer reference (sugarslove.framer.website).

| Token | Value |
|---|---|
| page / card | `#FAF8F2` / `#FFFDF8` |
| ink / tab / muted | `#2E443B` / `#365B48` / `#7D8779` |
| sage / chip / chip border | `#7C9970` / `#E3EBCF` / `#BED0B5` |
| pink / butter / blue | `#EBCAD0` / `#F0E3AC` / `#CEDFE8` |
| radius | card 11px, button 9px |
| type | h1 46px, h2 21px, body 15px, base unit 4px |
| breakpoints | 1200px (4 to 3 columns), 810px (1 column, bottom tab bar) |

- **Cards:** locked = grey with lock and "Opens in N days"; ready = white with sage border and OPEN ME; opened = sage fill.
- **Bucket dots:** date = pink, trip = blue, country = butter, other = sage tint.
- **Reveal:** pink envelope, sage wax seal, cream paper that rises in.
- **Phone:** one column, 16px gutters, fixed bottom tab bar, no sideways scroll (checked at 390px).
- **Accessibility:** real buttons, `aria-current` on the tab, `aria-pressed` on chips, `aria-disabled` on locked cards, visible focus ring, native `<dialog>`, reduced-motion respected (no snow, no animation).
- **Words:** friendly and short. Wrong PIN says "That PIN does not open the letters."
