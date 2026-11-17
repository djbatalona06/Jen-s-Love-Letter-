# 03 · App Flow

```
index.html  (tabs: Letters · Map · Bucket · Us)
  Letters
    card locked (date not reached)  -> toast "Opens in N days", card shakes
    card ready                      -> PIN dialog (once per visit)
                                       wrong PIN -> message, 5 misses -> wait 5 min
                                       right PIN -> envelope -> tap seal -> paper
    "+ Write a letter"              -> PIN dialog -> form -> sealed card in "Letters we wrote"
    opened letters                  -> "Our little archive" chips (open again, PIN already known)
  Map     Places (tap map or "Pin where I am") | Countries (tick off, search)
  Bucket  chips · add idea · date roulette
  Us      goals · achievements · save/open book · alerts · snow
  "Lock again" button (top right) forgets the PIN for this visit

admin.html
  no vault.json  -> first run: choose admin PIN -> panel
  vault.json     -> login (admin PIN) -> panel
  panel: today's PIN + countdown · tomorrow's PIN · "Open the book as admin"
         seal letters (pick letters file, days) -> download 2 files
         change admin PIN -> new vault.json · log out
```
