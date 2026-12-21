const shapes: Record<string, string> = {
  replay: '<path d="M4 10a9 9 0 1 1 .5 6M3 4v6h6"/><path d="M11 9v6l5-3z" fill="currentColor"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M5 19l1.5-1.5"/>',
  mix: '<path d="M4 6h7m5 0h4M4 12h2m5 0h9M4 18h9m5 0h2"/><circle cx="13.5" cy="6" r="2"/><circle cx="8.5" cy="12" r="2"/><circle cx="15.5" cy="18" r="2"/>',
  wall: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  tapes:
    '<rect x="3" y="6" width="18" height="15" rx="3"/><circle cx="8" cy="13" r="2"/><circle cx="16" cy="13" r="2"/><path d="M8 15h8M6 3h12"/>',
  save: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  share: '<path d="m3 10 18-7-7 18-3-8-8-3zm8 3L21 3"/>',
  pen: '<path d="m4 16 12-12q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zm10-10 4 4"/>',
  undo: '<path d="M4 10h10c9 0 9 11 0 11H9M9 5l-5 5 5 5" transform="translate(0 -1)"/>',
  redo: '<path d="M20 10H10c-9 0-9 11 0 11h5m0-16 5 5-5 5" transform="translate(0 -1)"/>',
  dice: '<g transform="rotate(12 12 12)"><rect x="3" y="3" width="18" height="18" rx="4"/><path stroke-width="3" d="M8 8h.1M12 12h.1M16 16h.1"/></g>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 13q0 2 2 2h8q2 0 2-2l1-13M10 10v7m4-7v7"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 5 2.3Q12 12 12 14M12 17h.1"/>',
  x: '<path d="M6 6l12 12M6 18 18 6"/>',
  play: '<path fill="currentColor" d="M6 4q0-2 2-1l13 8q1.5 1 0 2L8 21q-2 1-2-1z"/>',
  pause: '<path stroke-width="5" d="M7 5v14M17 5v14"/>',
  sound: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q6 7 0 14"/>',
  mute: '<path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6"/>',
}
export const icon = (s: string) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round">' +
  shapes[s] +
  '</svg>'
