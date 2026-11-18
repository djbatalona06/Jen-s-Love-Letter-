// How each advent letter card looks: its color, shape, size, little topper and tilt.
// Fixed per day (not random), so letter 5 always looks like letter 5.
// Colors live in css/tokens.css (--x-<color>-bg / -ink / -tint); shapes and sizes in css/letters.css.

// Small drawings that sit on a corner of a card. Each is a 64x64 SVG.
const TOPPERS = {
  'santa-hat':
    '<path d="M8 46C12 26 24 10 42 8c9-1 15 6 13 15-6-4-12-2-16 6l-4 17z" fill="#C8323F"/>' +
    '<path d="M42 8c9-1 15 6 13 15-3-2-6-2-9-1 0-6-1-11-4-14z" fill="#A12633"/>' +
    '<rect x="4" y="42" width="42" height="13" rx="6.5" fill="#fff" stroke="#E6E1D8" stroke-width="1.5"/>' +
    '<circle cx="55" cy="25" r="7" fill="#fff" stroke="#E6E1D8" stroke-width="1.5"/>',
  'candy-cane':
    '<path d="M40 60V24a11 11 0 0 0-22 0v3" fill="none" stroke="#7A1D25" stroke-width="12" stroke-linecap="round"/>' +
    '<path d="M40 60V24a11 11 0 0 0-22 0v3" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/>' +
    '<path d="M40 60V24a11 11 0 0 0-22 0v3" fill="none" stroke="#D2343F" stroke-width="9" stroke-dasharray="5 6"/>',
  holly:
    '<path d="M32 34C22 22 10 26 4 22c4 8 2 16 10 18 6 2 12-2 18-6z" fill="#2E7D4F" stroke="#1E5A37" stroke-width="1.5"/>' +
    '<path d="M32 34c10-12 22-8 28-12-4 8-2 16-10 18-6 2-12-2-18-6z" fill="#3A9460" stroke="#1E5A37" stroke-width="1.5"/>' +
    '<circle cx="27" cy="34" r="6" fill="#D2343F"/><circle cx="37" cy="34" r="6" fill="#C02A36"/><circle cx="32" cy="26" r="6" fill="#E04452"/>' +
    '<circle cx="30" cy="24" r="1.8" fill="#fff" opacity=".7"/>',
  bow:
    '<path d="M32 30C20 14 6 18 8 28s16 8 24 2z" fill="#D2343F" stroke="#9E1F2B" stroke-width="1.5"/>' +
    '<path d="M32 30c12-16 26-12 24-2s-16 8-24 2z" fill="#D2343F" stroke="#9E1F2B" stroke-width="1.5"/>' +
    '<path d="M29 32l-10 24 7-3 4 6 3-27zM35 32l10 24-7-3-4 6-3-27z" fill="#B82A36"/>' +
    '<rect x="26" y="24" width="12" height="13" rx="4" fill="#E9C46A" stroke="#B8902F" stroke-width="1.5"/>',
  star:
    '<path d="M32 4l8 18 19 2-14 13 4 19-17-10-17 10 4-19L5 24l19-2z" fill="#F2C94C" stroke="#C8962A" stroke-width="2" stroke-linejoin="round"/>' +
    '<path d="M32 14l4 10 10 1-8 7" fill="none" stroke="#FFF3C4" stroke-width="2" stroke-linecap="round"/>',
  bell:
    '<path d="M32 8c-11 0-16 9-16 20v10l-6 8h44l-6-8V28c0-11-5-20-16-20z" fill="#E9C46A" stroke="#B8902F" stroke-width="2" stroke-linejoin="round"/>' +
    '<circle cx="32" cy="51" r="5" fill="#B8902F"/><circle cx="32" cy="7" r="3.5" fill="#B8902F"/>' +
    '<path d="M22 26c1-7 4-11 9-12" fill="none" stroke="#FFF3C4" stroke-width="2.5" stroke-linecap="round"/>',
  ornament:
    '<path d="M32 2v8" stroke="#8C8C8C" stroke-width="2"/><rect x="26" y="9" width="12" height="7" rx="2" fill="#C9A74B"/>' +
    '<circle cx="32" cy="38" r="22" fill="#3B7FB8"/>' +
    '<path d="M11 34h42M11 42h42" stroke="#fff" stroke-width="3" stroke-dasharray="3 4" opacity=".85"/>' +
    '<circle cx="24" cy="30" r="5" fill="#fff" opacity=".35"/>',
  mitten:
    '<path d="M18 52V22c0-9 6-14 14-14s14 5 14 14v8l6-5c3-2 7 1 5 5l-11 14v8z" fill="#D2343F" stroke="#9E1F2B" stroke-width="1.5" stroke-linejoin="round"/>' +
    '<rect x="15" y="48" width="34" height="12" rx="4" fill="#fff" stroke="#E6E1D8" stroke-width="1.5"/>' +
    '<path d="M24 24l4 4 4-4 4 4 4-4" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>',
  snowflake:
    '<g stroke="#5B9BD5" stroke-width="3.5" stroke-linecap="round" fill="none">' +
    '<path d="M32 6v52M9.5 19l45 26M9.5 45l45-26"/>' +
    '<path d="M26 10l6 6 6-6M26 54l6-6 6 6M10 27l8-2-2-8M54 37l-8 2 2 8M10 37l8 2-2 8M54 27l-8-2 2-8"/></g>' +
    '<circle cx="32" cy="32" r="4" fill="#fff" stroke="#5B9BD5" stroke-width="2"/>',
  gingerbread:
    '<path d="M32 4a9 9 0 0 1 6 15l12 4c4 1 4 7 0 8l-10-1 2 12 8 10c2 4-2 7-5 5l-13-10-13 10c-3 2-7-1-5-5l8-10 2-12-10 1c-4-1-4-7 0-8l12-4a9 9 0 0 1 6-15z" fill="#B5733E" stroke="#8A5228" stroke-width="1.5" stroke-linejoin="round"/>' +
    '<circle cx="29" cy="12" r="1.6" fill="#fff"/><circle cx="35" cy="12" r="1.6" fill="#fff"/>' +
    '<path d="M29 16q3 2 6 0" stroke="#fff" stroke-width="1.5" fill="none" stroke-linecap="round"/>' +
    '<circle cx="32" cy="27" r="2" fill="#D2343F"/><circle cx="32" cy="34" r="2" fill="#3A9460"/>' +
    '<path d="M16 27q2 2 4 0M44 27q2 2 4 0" stroke="#fff" stroke-width="1.5" fill="none"/>',
  stocking:
    '<path d="M22 14h22v26l-4 6c-4 6-12 10-20 10-6 0-10-3-10-7s3-6 8-7l4-2z" fill="#D2343F" stroke="#9E1F2B" stroke-width="1.5" stroke-linejoin="round"/>' +
    '<rect x="19" y="6" width="28" height="12" rx="4" fill="#fff" stroke="#E6E1D8" stroke-width="1.5"/>' +
    '<path d="M24 28h16M24 34h14" stroke="#F2C94C" stroke-width="2.5" stroke-linecap="round"/>',
  wreath:
    '<circle cx="32" cy="32" r="20" fill="none" stroke="#2E7D4F" stroke-width="11"/>' +
    '<circle cx="32" cy="32" r="20" fill="none" stroke="#3A9460" stroke-width="5" stroke-dasharray="4 5"/>' +
    '<circle cx="18" cy="20" r="3" fill="#D2343F"/><circle cx="48" cy="24" r="3" fill="#D2343F"/><circle cx="46" cy="46" r="3" fill="#D2343F"/>' +
    '<path d="M32 50l-8-6 1 10zM32 50l8-6-1 10z" fill="#D2343F"/><circle cx="32" cy="50" r="3.5" fill="#B82A36"/>',
  present:
    '<rect x="8" y="24" width="48" height="34" rx="3" fill="#3A9460" stroke="#1E5A37" stroke-width="1.5"/>' +
    '<rect x="5" y="18" width="54" height="10" rx="2" fill="#2E7D4F" stroke="#1E5A37" stroke-width="1.5"/>' +
    '<rect x="28" y="18" width="8" height="40" fill="#F2C94C"/>' +
    '<path d="M32 18c-6-10-16-10-15-3 1 5 9 4 15 3zM32 18c6-10 16-10 15-3-1 5-9 4-15 3z" fill="#F2C94C" stroke="#C8962A" stroke-width="1.5"/>',
  mistletoe:
    '<path d="M32 4v14" stroke="#B82A36" stroke-width="3" stroke-linecap="round"/>' +
    '<path d="M32 18C20 14 10 22 8 32c10 2 20-4 24-14zM32 18c12-4 22 4 24 14-10 2-20-4-24-14z" fill="#5E8F57" stroke="#3E6A39" stroke-width="1.5"/>' +
    '<path d="M32 18c-8 8-10 20-6 30 8-6 10-18 6-30zM32 18c8 8 10 20 6 30-8-6-10-18-6-30z" fill="#4E7F48" stroke="#3E6A39" stroke-width="1.5"/>' +
    '<circle cx="28" cy="22" r="4" fill="#fff" stroke="#DDD" stroke-width="1"/><circle cx="36" cy="22" r="4" fill="#fff" stroke="#DDD" stroke-width="1"/><circle cx="32" cy="27" r="4" fill="#fff" stroke="#DDD" stroke-width="1"/>'
};

// color, shape, size (''=normal, 'wide', 'tall', 'big'), topper, where it sits, tilt in degrees
const DAYS = {
  1:  ['pine',       'card',    'big',  'santa-hat',   'tl', -1],
  2:  ['blush',      'tag',     '',     'candy-cane',  'tr', 1.5],
  3:  ['frost',      'stamp',   '',     'snowflake',   'tr', -1.2],
  4:  ['gold',       'scallop', 'wide', 'bow',         'top', 0.8],
  5:  ['cranberry',  'ticket',  '',     'holly',       'tl', -1.5],
  6:  ['peppermint', 'arch',    'tall', 'star',        'top', 0],
  7:  ['cocoa',      'card',    '',     'gingerbread', 'tr', 1.2],
  8:  ['plum',       'stamp',   '',     'ornament',    'tl', -0.8],
  9:  ['frost',      'tag',     'wide', 'mitten',      'tr', 1],
  10: ['pine',       'scallop', '',     'bell',        'tr', -1.4],
  11: ['blush',      'card',    '',     'present',     'tl', 1.6],
  12: ['gold',       'arch',    'tall', 'wreath',      'top', 0],
  13: ['cranberry',  'stamp',   '',     'snowflake',   'tr', -1],
  14: ['peppermint', 'ticket',  'wide', 'candy-cane',  'tl', 0.6],
  15: ['pine',       'tag',     '',     'star',        'tr', 1.3],
  16: ['cocoa',      'scallop', '',     'stocking',    'tl', -1.2],
  17: ['plum',       'card',    '',     'mistletoe',   'top', 0.9],
  18: ['frost',      'arch',    'tall', 'santa-hat',   'top', 0],
  19: ['gold',       'ticket',  '',     'holly',       'tr', -1.1],
  20: ['blush',      'stamp',   'wide', 'bell',        'tl', 1.2],
  21: ['cranberry',  'scallop', '',     'present',     'tr', -1.3],
  22: ['pine',       'card',    '',     'ornament',    'tl', -1.5],
  23: ['peppermint', 'tag',     '',     'gingerbread', 'tr', 1],
  24: ['plum',       'arch',    'big',  'star',        'top', 0]
};

const FALLBACK = ['pine', 'card', '', 'star', 'tr', 0];

export function decorFor(day) {
  const [color, shape, size, topper, pos, tilt] = DAYS[day] || FALLBACK;
  return { color, shape, size, topper, pos, tilt };
}

export function topperSVG(name) {
  return '<svg class="topper-svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false">' + (TOPPERS[name] || TOPPERS.star) + '</svg>';
}

// Colors for the envelope and wax seal when this letter is opened.
export function themeFor(day) {
  const c = decorFor(day).color;
  return { tint: 'var(--x-' + c + '-tint)', seal: 'var(--x-' + c + '-bg)' };
}
