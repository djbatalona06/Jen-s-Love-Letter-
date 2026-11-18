// The pin colors. One list, used by the flat map, the globe, the legend and the forms.
// Add a row here to add a new kind of pin.
export const PIN_CATS = {
  date:    { label: 'Date night', color: '#D9667E' },
  trip:    { label: 'Trip',       color: '#4F8FC0' },
  first:   { label: 'A first',    color: '#D9A62E' },
  home:    { label: 'Home',       color: '#5E8F57' },
  someday: { label: 'Someday',    color: '#8A63B5' }
};

export const catOf = (p) => (PIN_CATS[p.cat] ? p.cat : 'date');
export const colorOf = (p) => PIN_CATS[catOf(p)].color;
