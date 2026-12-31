// ════════════════════════════════════════════════════════════════════════════
//  ICONS
//  One stroke family, 24-unit grid, 1.75 stroke, round caps — drawn for this
//  game rather than borrowed, so every tool reads as part of one set. Each is
//  a pictogram of the physical act, not an abstraction: a ripper tine, a bund
//  on the contour, a stump with a new shoot.
// ════════════════════════════════════════════════════════════════════════════

const P = {
  // treatments
  seed:      '<path d="M12 20v-7"/><path d="M12 13c0-3.5 2.5-6 6-6 0 3.5-2.5 6-6 6Z"/><path d="M12 15c0-3-2.2-5-5-5 0 3 2.2 5 5 5Z"/><path d="M5 20h14"/>',
  plant:     '<path d="M12 21v-6"/><path d="M12 15c-3.9 0-6-2.3-6-5.5C6 6 8.7 3 12 3s6 3 6 6.5c0 3.2-2.1 5.5-6 5.5Z"/><path d="M9 21h6"/>',
  bund:      '<path d="M3 17c3-2 6-2 9 0s6 2 9 0"/><path d="M3 12c3-2 6-2 9 0s6 2 9 0"/><path d="M5 7h3M11 7h3M17 7h2"/>',
  rip:       '<path d="M4 6h16"/><path d="M7 6v9l-1.5 3"/><path d="M12 6v9l-1.5 3"/><path d="M17 6v9l-1.5 3"/><path d="M3 21h18"/>',
  fence:     '<path d="M5 21V6l1.5-2L8 6v15"/><path d="M16 21V6l1.5-2L19 6v15"/><path d="M8 9h8M8 16h8"/>',
  burn:      '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6 0-4 3.5-5.7 4-10 2.7 1.8 4.4 4.3 4.3 7 1-.6 1.6-1.6 1.8-2.7 1.9 1.6 2.9 3.6 2.9 5.7 0 3.4-2.6 6-6.5 6Z"/>',
  pond:      '<path d="M3 13c2.5 0 3.5 6 9 6s6.5-6 9-6"/><path d="M12 4c-1.6 2-3 3.6-3 5.2a3 3 0 0 0 6 0C15 7.6 13.6 6 12 4Z"/>',
  propagule: '<path d="M12 3v10"/><path d="M12 13c-2 1.5-3 4-3 8"/><path d="M12 13c2 1.5 3 4 3 8"/><path d="M12 13v8"/><path d="M4 18c2.7-1 5.3-1 8 0s5.3 1 8 0"/>',
  clear:     '<circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/><path d="M8.3 15.7 18 4"/><path d="M15.7 15.7 6 4"/>',
  weed:      '<path d="M5 20c0-7 5-12 14-14-1.5 8-6.5 13-14 14Z"/><path d="M5 20 13 12"/>',
  channel:   '<path d="M7 3c0 4 4 4 4 9s-4 5-4 9"/><path d="M17 3c0 4-4 4-4 9s4 5 4 9"/>',
  firebreak: '<path d="M12 3v18"/><path d="M7 15c-1.8 0-3-1.2-3-2.8 0-1.9 1.6-2.7 1.9-4.7 1.3.8 2.1 2 2 3.3"/><path d="M17 15c1.8 0 3-1.2 3-2.8 0-1.9-1.6-2.7-1.9-4.7-1.3.8-2.1 2-2 3.3"/>',
  agree:     '<path d="M3 11.5 7 8l3.5 2 3-1.5L21 11.5"/><path d="M7 8 3 11.5V15l4 2"/><path d="M21 11.5V15l-6 4-3.5-2.2"/><path d="M10.5 10l3.5 3.2a1.4 1.4 0 0 1-2 2L9.5 13"/>',
  fmnr:      '<path d="M6 21v-5h12v5"/><path d="M6 16c0-1.1 2.7-2 6-2s6 .9 6 2"/><path d="M12 14V8"/><path d="M12 8c0-2.8 2-4.5 5-4.5 0 2.8-2 4.5-5 4.5Z"/><path d="M12 10c0-2-1.6-3.4-4-3.4 0 2 1.6 3.4 4 3.4Z"/>',
  protect:   '<path d="M12 3 5 6v5c0 4.4 3 8.3 7 9.5 4-1.2 7-5.1 7-9.5V6l-7-3Z"/><path d="M9.5 12.5c1-1.6 4-1.6 5 0"/><path d="M9.5 10.5h.01M14.5 10.5h.01"/>',
  lime:      '<path d="M6 10h12l-1.5 10h-9L6 10Z"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="10" cy="15" r=".7"/><circle cx="14" cy="14" r=".7"/><circle cx="12" cy="17" r=".7"/>',
  rewet:     '<path d="M3 15c2.5 0 3.5 2 6 2s3.5-2 6-2 3.5 2 6 2"/><path d="M3 11h18"/><path d="M8 11V6h8v5"/>',
  herd:      '<path d="M4 15c0-3 2-5 5-5h5c2.5 0 4 1.5 4 3.5V15"/><path d="M18 11.5 21 9"/><path d="M6 15v4M9 15v4M14 15v4M17 15v4"/><path d="M9 10V8"/>',
  thermo:    '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0Z"/><path d="M12 9v8"/>',
  snow:      '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.5 4.5 12 6l2.5-1.5M9.5 19.5 12 18l2.5 1.5"/>',

  // vitals and resources
  cover:     '<path d="M4 20c1-6 4-9 8-9s7 3 8 9"/><path d="M12 11V4"/><path d="M12 7c-2-2.5-4-3-6-2.5"/><path d="M12 7c2-2.5 4-3 6-2.5"/>',
  moist:     '<path d="M12 3c-3 4-6 7.2-6 10.5a6 6 0 0 0 12 0C18 10.2 15 7 12 3Z"/>',
  soil:      '<path d="M3 8h18"/><path d="M3 13h18"/><path d="M3 18h18"/><circle cx="7" cy="10.5" r=".6"/><circle cx="15" cy="15.5" r=".6"/>',
  bio:       '<path d="M4 14c3-6 13-6 16 0-3 4-13 4-16 0Z"/><circle cx="14.5" cy="13" r="1"/><path d="M4 14 2 11.5M4 14l-2 2.5"/>',
  funds:     '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-.9-1.6-1.5-2.8-1.5-1.6 0-2.8.9-2.8 2.1 0 2.9 5.6 1.5 5.6 4.4 0 1.2-1.2 2.1-2.8 2.1-1.2 0-2.3-.6-2.8-1.5M12 6v1.7M12 16.3V18"/>',
  water:     '<path d="M12 3c-3 4-6 7.2-6 10.5a6 6 0 0 0 12 0C18 10.2 15 7 12 3Z"/><path d="M9 14a3 3 0 0 0 3 3"/>',
  labour:    '<path d="M14.5 4.5 19.5 9.5"/><path d="M17 7 6 18l-1.5 1.5"/><path d="M13 3.5c2-1 4.5-.5 6 1"/>',
  pressure:  '<path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4.5"/><circle cx="12" cy="17.2" r=".7"/>',
  clock:     '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  rain:      '<path d="M7 15a4 4 0 0 1-.6-8 5.5 5.5 0 0 1 10.7 1.5A3.3 3.3 0 0 1 17 15H7Z"/><path d="M8 18.5 7 21M12 18.5 11 21M16 18.5l-1 2.5"/>',
  pause:     '<path d="M9 6v12M15 6v12"/>',
  sound:     '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4v-5Z"/><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5"/><path d="M18 7a7 7 0 0 1 0 10"/>',
  mute:      '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4v-5Z"/><path d="m16 10 4 4M20 10l-4 4"/>',
  play:      '<path d="M8 5.5v13l10-6.5-10-6.5Z"/>',
  forward:   '<path d="M4 6v12l7.5-6L4 6Z"/><path d="M12.5 6v12L20 12l-7.5-6Z"/>',
  close:     '<path d="M6 6l12 12M18 6 6 18"/>',
  pin:       '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/>',
};

export function icon(name, cls = '') {
  const body = P[name] || P.seed;
  return `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" ` +
    `stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(n => {
    if (!n.querySelector('svg')) n.insertAdjacentHTML('afterbegin', icon(n.dataset.icon));
  });
}
