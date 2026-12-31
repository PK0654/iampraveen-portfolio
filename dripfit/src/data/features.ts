import { FLAGS } from './flags';
/** Single source of truth for what is real today and what needs a service. Drives Settings, the "needs a service" sheets and docs. */
export type Feature = { id: string; title: string; now: string; needs: string; kind: 'AI service' | '3D service' | 'Backend' };
const ALL: (Feature & { scene?: boolean })[] = [
  { id: 'photo-3d', title: 'Your exact garment in 3D', kind: '3D service', now: 'Your Twin wears a fitted 3D garment of the same type, in your piece’s real colour, pattern type and fabric.', needs: 'A photo-to-3D garment service, or a 3D artist, that returns a GLB fitted to the DRIPFIT body. The Twin loads garments by file, so finished models drop straight in.' },
  { id: 'photo-tryon', title: 'Try-on with your own photo', kind: 'AI service', now: 'Try outfits on your 3D Twin, with your build, skin and hair.', needs: 'A virtual try-on image model behind a server function, image storage, and consent handling for body photos.' },
  { id: 'face-scan', title: 'Your own face on the Twin', kind: '3D service', now: 'You choose skin, hair, eyes and facial hair. The face itself is a general one.', needs: 'A selfie-to-3D-head service, with consent and deletion of face data.' },
  { id: 'studio-redraw', title: 'Studio redraw and automatic garment detection', kind: 'AI service', now: 'Garments are cut out on your device. For photos with many pieces, you box each one. You can correct any cut-out by hand.', needs: 'A model that finds every garment in a photo, and an image model to redraw creased or hidden parts, called from a server function.' },
  { id: 'auto-tag', title: 'Brand, material and finer tagging', kind: 'AI service', now: 'The type of piece and its main colour are recognised on your device, and you confirm when it is unsure. Pattern, material and brand are yours to set.', needs: 'A vision model that returns pattern, material and brand.' },
  { id: 'stylo-ai', title: 'Open-ended chat with Stylo', kind: 'AI service', now: 'Stylo reads occasion, weather, colours and garment words, then ranks real outfits with styling rules.', needs: 'A language model behind a server function, with your wardrobe as context and the current rules as guardrails.' },
  { id: 'visual-search', title: 'Find a piece from a photo', kind: 'AI service', now: 'Gap finder ranks what to buy and opens shop searches.', needs: 'A visual search or product feed service.' },
  { id: 'weather', title: 'Live weather', kind: 'Backend', now: 'You set the weather yourself.', needs: 'A weather service and location permission.' },
  { id: 'accounts', title: 'Accounts and sync', kind: 'Backend', now: 'Everything is saved in this browser. Back up and restore with a file.', needs: 'Sign-in, a database and image storage.' },
  { id: 'social', title: 'Real friends, feed, messages and marketplace', kind: 'Backend', scene: true, now: 'Sample profiles, and listings that stay on your device.', needs: 'Accounts, a social database, moderation and reporting tools, and payments for the marketplace.' },
  { id: 'push', title: 'Morning outfit notifications', kind: 'Backend', now: 'Today’s outfit is waiting on the Today screen when you open DRIPFIT.', needs: 'Push notifications sent from a server.' },
];
export const FEATURES: Feature[] = ALL.filter((f) => !f.scene || FLAGS.scene);
