# 03 · App Flow

```
index.html  (tabs: Letters · Map · Bucket)   header: lock status · sync status (tap = link phones)
  Letters
    24 cards, each with its own color, shape, size, topper and extras (js/decor.js + data/decor.json)
    card locked (date not reached)  -> toast "Opens in N days", card shakes
    admin (came from admin.html)    -> every card is ready; opening one does not mark it read
    admin, new tab                  -> tap any card -> type the admin PIN in the PIN box -> admin view
    card ready                      -> PIN dialog (once per visit)
                                       wrong PIN -> message, 5 misses -> wait 5 min
                                       right PIN -> envelope -> tap seal -> paper
    "+ Write a letter"              -> PIN dialog -> form -> sealed card in "Letters we wrote"
    opened letters                  -> "Our little archive" chips (open again, PIN already known)
  Map     spinning Earth video (plays only while this tab is open)
          Places: Globe (3D, first) | Flat map (Leaflet: Street | Satellite)
                  color legend = filter · tap map/globe or "Pin where I am" -> pin form (kind = color)
                  tap a pin -> its page: change color, edit note, delete
          Countries (tick off, search)
  Bucket  today's date idea (same on both phones, new at midnight) -> "Save to our bucket"
          chips · add idea · date roulette
  "Lock again" button (top right) forgets the PIN for this visit
  Sync dialog: Make a link code | type the other phone's code -> linked -> Sync now | Unlink

admin.html
  no vault.json  -> first run: choose admin PIN -> panel
  vault.json     -> login (admin PIN) -> panel
  panel: today's PIN + countdown · tomorrow's PIN · "Open the book as admin" · forget this browser
         edit a letter (pick day, change words, save) -> download letters.sealed.json
         card looks (day, topper, shape, color, extras, live preview) -> download decor.json
         seal letters (pick letters file, days) -> download 2 files
         change admin PIN -> new vault.json · log out
```
