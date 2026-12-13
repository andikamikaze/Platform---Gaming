/*
 * Picture artwork for Alphabet Match, ported from the inline SVGs in
 * Gaming/alphabet-match.js. Pure data: no Phaser, no DOM.
 */

export const PICTURE_VIEWBOX = "0 0 48 48";

/** Letter-picture icon bodies, keyed by word (stroke-only, 48x48 viewBox). */
export const PICTURE_ART: Record<string, string> = {
  apple:
    '<circle cx="24" cy="28" r="13"/><path d="M24 15c1-5 5-7 8-7-1 5-4 7-8 7z"/><path d="M24 15c-1-4-3-5-5-6"/>',
  ball: '<circle cx="24" cy="24" r="14"/><path d="M10 15c8 6 20 12 28 2M14 38c4-9 10-16 22-15M24 10v28"/>',
  cat: '<path d="M12 20l3-10 7 6M36 20l-3-10-7 6"/><circle cx="24" cy="27" r="12"/><circle cx="19" cy="26" r="1.6"/><circle cx="29" cy="26" r="1.6"/><path d="M22 31c1 1.4 3 1.4 4 0"/><path d="M24 29v3"/>',
  dog: '<path d="M12 14v14l6 8h12l6-8V14l-7 7H19z"/><circle cx="20" cy="25" r="1.6"/><circle cx="28" cy="25" r="1.6"/><path d="M24 30v3m-3 3c2 1.4 4 1.4 6 0"/>',
  egg: '<path d="M24 8c8 0 13 12 13 20a13 13 0 0 1-26 0c0-8 5-20 13-20z"/>',
  fish: '<path d="M8 24c6-8 14-11 22-8l8-6-2 9 2 9-8-6c-8 3-16 0-22-8z"/><circle cx="15" cy="22" r="1.4"/>',
  gift: '<rect x="10" y="20" width="28" height="18" rx="3"/><path d="M10 27h28M24 20v18"/><path d="M24 20c-8 0-10-8-5-9s5 9 5 9zm0 0c8 0 10-8 5-9s-5 9-5 9z"/>',
  hat: '<path d="M14 34c0-12 4-22 10-22s10 10 10 22"/><path d="M8 35h32"/>',
  icecream: '<path d="M16 18h16l-8 22z"/><path d="M16 18a8 8 0 0 1 16 0"/>',
  juice: '<path d="M15 14h18l-3 26H18z"/><path d="M17 22h14"/><path d="M30 8l4 4"/>',
  key: '<circle cx="17" cy="17" r="7"/><path d="M22 22l14 14m-5-1l4-4m-9 3l4-4"/>',
  lemon: '<ellipse cx="24" cy="24" rx="10" ry="14" transform="rotate(30 24 24)"/><path d="M36 12l3-3m0 6l3-1"/>',
  moon: '<path d="M30 8a14 14 0 1 0 10 24A16 16 0 0 1 30 8z"/>',
  nest: '<path d="M10 26c0 8 6 13 14 13s14-5 14-13c-4-3-9-5-14-5s-10 2-14 5z"/><path d="M14 27c6 2 14 2 20 0"/><circle cx="24" cy="20" r="4"/>',
  orange: '<circle cx="24" cy="24" r="13"/><path d="M24 11v-3"/><circle cx="24" cy="24" r="6"/>',
  pig: '<circle cx="24" cy="26" r="12"/><path d="M14 20l-5-4v8"/><path d="M34 20l5-4v8"/><ellipse cx="24" cy="28" rx="4" ry="3"/><circle cx="22.6" cy="28" r=".8"/><circle cx="25.4" cy="28" r=".8"/><circle cx="20" cy="23" r="1.2"/><circle cx="28" cy="23" r="1.2"/>',
  queen: '<path d="M12 34l-3-18 8 7 7-13 7 13 8-7-3 18z"/><path d="M12 34h24"/><circle cx="24" cy="12" r="2"/>',
  ring: '<circle cx="24" cy="28" r="10"/><path d="M20 12l4-4 4 4-4 6z"/>',
  sun: '<circle cx="24" cy="24" r="8"/><path d="M24 8v5m0 22v5M8 24h5m22 0h5M12 12l3.5 3.5m17 17l3.5 3.5m0-24l-3.5 3.5m-17 17L12 36"/>',
  tree: '<path d="M24 8l9 14h-5l8 13H12l8-13h-5z"/><path d="M24 35v6"/>',
  umbrella: '<path d="M8 24a16 16 0 0 1 32 0z"/><path d="M24 24v12a4 4 0 0 0 8 0"/>',
  violin: '<path d="M20 40l-4-4 4-4"/><path d="M20 32L34 10l4 4-16 22z"/><path d="M17 33c2 2 6 3 9 2"/>',
  water: '<path d="M24 8s10 12 10 19a10 10 0 0 1-20 0C14 20 24 8 24 8z"/><path d="M19 27a5 5 0 0 0 4 6"/>',
  xylophone:
    '<rect x="8" y="10" width="7" height="26" rx="2"/><rect x="17" y="12" width="7" height="22" rx="2"/><rect x="26" y="14" width="7" height="18" rx="2"/><rect x="35" y="16" width="7" height="14" rx="2"/><path d="M12 43l22-9"/><circle cx="36" cy="33" r="2.5"/>',
  yoyo: '<circle cx="24" cy="30" r="11"/><circle cx="24" cy="30" r="3.5"/><path d="M24 19c0-7 5-9 11-11"/>',
  zebra: '<path d="M14 12c0-4 20-4 20 0v18l-4 8h-3l2-8h-10l2 8h-3l-4-8z"/><path d="M18 18h12M18 24h12"/>',
};
