# 04 · UI/UX Brief

Look and feel: warm cream paper, sage greens, serif headings (Lora), friendly sans labels (Nunito). Quiet, small, lovely. Exact tokens (colors, radii, shadows, type scale, breakpoints) are in `01-PRD.md` §3 and live as CSS variables at the top of `ourbook/public/styles.css`.

- **Locked card:** greyed, lock icon, "Opens in N days", no button. **Ready:** white card, green border, OPEN ME. **Opened:** sage fill, "Read again".
- **Bucket categories:** Ideas = butter, Places = blue, Dates = pink, Goals = sage tint (dot beside each item).
- **Phone (under 810px):** one column, 16px gutters, tab bar fixed at the bottom, no sideways scroll (checked at 390px).
- **Accessibility:** real buttons, `aria-current="page"` on the active tab, `aria-pressed` on chips, visible focus ring, the letter is a native `<dialog>`.
- **Words:** all copy matches the PRD word for word; the status line says "Saved to the cloud". Letter text is a placeholder `[Letter for Dec N: Title]` until Jen writes the 24.
- **No Framer anywhere** (verified: the page source has no "framer" text).
