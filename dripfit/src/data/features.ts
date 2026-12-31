/** Single source of truth for what is real today and what needs a service. Drives Settings, the "Needs AI service" sheets and docs. */
export type Feature = { id: string; title: string; now: string; needs: string; kind: 'AI service' | 'Backend' };
export const FEATURES: Feature[] = [
  { id: 'studio-redraw', title: 'Studio redraw and automatic garment detection', kind: 'AI service', now: 'On-device cut-out for plain backgrounds, plus boxes you draw yourself.', needs: 'A segmentation model to find garments and an image model to redraw them, called from a server function.' },
  { id: 'photo-tryon', title: 'Photoreal try-on', kind: 'AI service', now: 'An illustrated Twin that wears drawn pieces and shows your photo pieces in position.', needs: 'A virtual try-on model, image storage and consent handling for body photos.' },
  { id: 'stylo-ai', title: 'Open-ended chat with Stylo', kind: 'AI service', now: 'Stylo reads occasion, weather, colours and garment words, then ranks real outfits with styling rules.', needs: 'A language model behind a server function, with your closet as context and the current rules as guardrails.' },
  { id: 'auto-tag', title: 'Automatic tagging', kind: 'AI service', now: 'Colour is read from the photo and the folder is guessed from its shape. You confirm the rest.', needs: 'A vision model that returns category, pattern, material and brand.' },
  { id: 'visual-search', title: 'Find a piece from a photo', kind: 'AI service', now: 'Gap finder ranks what to buy and opens shop searches.', needs: 'A visual search or product feed service.' },
  { id: 'weather', title: 'Live weather', kind: 'Backend', now: 'You set the weather yourself.', needs: 'A weather service and location permission.' },
  { id: 'accounts', title: 'Accounts and sync', kind: 'Backend', now: 'Everything is saved in this browser. Back up and restore with a file.', needs: 'Sign-in, a database and image storage.' },
  { id: 'social', title: 'Real friends, feed, messages and marketplace', kind: 'Backend', now: 'Sample profiles, and listings that stay on your device.', needs: 'Accounts, a social database, moderation and reporting tools, and payments for the marketplace.' },
  { id: 'push', title: 'Morning outfit notifications', kind: 'Backend', now: 'Today’s plan is waiting in the Planner when you open DRIPFIT.', needs: 'Push notifications sent from a server.' },
];
