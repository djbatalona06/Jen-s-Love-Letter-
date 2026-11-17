# 03 · App Flow

```
Open site ──► Cloudflare Access: enter email ──► 6-digit code in email ──► in
   │ (email not on the list: stopped at the door)
   ▼
LETTERS (default)  ◄── tabs: Letters · Map · Bucket (bottom bar on phones)
 ├ hero, "N / 24 opened", chips: All letters | Ready to open
 ├ 24 cards ── Locked: "Opens in N days", no button
 │           ├ Ready: OPEN ME ──► server checks date ──► letter dialog ──► Opened
 │           └ Opened: Read again
 └ Archive: opened letters as chips (tap to re-read)

MAP
 ├ not joined, nobody has a pin: [Make our pin] (4 digits, made on press)
 ├ not joined, pin exists: type the 4-digit pin ──► Join (5 misses/hour)
 └ joined: pin shown + [Make a new pin] · pick color + name ──► Draw outline
          (tap corners ─► Finish) ──► shared outline "added by …"; author can Remove

BUCKET
 ├ chips: All | Ideas | Places | Dates | Goals
 ├ add form: title, note, category ──► Add
 └ list: tick done (anyone; done sinks to bottom) · Edit/Delete (author only) · "added by …"

HEADER: [Save our book] ──► stamps the save, reloads from the cloud ──► "Saved to the cloud"
```
Locally you can fake things: `?as=jen@example.test` (who) and `?now=2026-12-01` (date). The real site ignores both.
