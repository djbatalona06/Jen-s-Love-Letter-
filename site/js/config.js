// Things you might want to change. Words of the letters are NOT here: they are sealed
// (see data/letters.sealed.json) and written with the admin page.
export const CONFIG = {
  recipient: 'Jen',
  from: 'Your love',
  year: 2026,                    // the December the doors open in
  tz: 'America/New_York',        // time zone that decides when "today" changes
  total: 24,                     // number of advent letters
  lockoutTries: 5,               // wrong PINs allowed ...
  lockoutMinutes: 5              // ... before waiting this long
};
