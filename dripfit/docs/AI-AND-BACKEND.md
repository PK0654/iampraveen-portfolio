# What needs real AI, 3D or a backend

The app never pretends one of these is working. The same list is in **You > Settings > What's real, what needs AI**, and comes from `src/data/features.ts`; update this table when that file changes.

| Feature | Needs | Works today | To make it real |
|---|---|---|---|
| Your exact garment in 3D | 3D service | Your Twin wears a fitted 3D garment of the same type, in your piece’s colour, pattern and fabric. A chest graphic is copied from your photo. It is labelled approximate everywhere. | A photo-to-3D garment service, or a 3D artist, that returns a GLB fitted to the DRIPFIT body. The Twin loads garments by file, so finished models drop straight in. |
| Try-on with your own photo | AI service | Try outfits on your 3D Twin, with your build, skin and hair. | A virtual try-on image model behind a server function, image storage, and consent handling for body photos. |
| Your own face on the Twin | 3D service | You choose skin, hair, eyes and facial hair. The face itself is a general one. | A selfie-to-3D-head service, with consent and deletion of face data. |
| Studio redraw and automatic garment detection | AI service | Garments are cut out on your device. For photos with many pieces, you box each one. You can correct any cut-out by hand. | A model that finds every garment in a photo, and an image model to redraw creased or hidden parts, called from a server function. |
| Brand, material and finer tagging | AI service | Category, subcategory, colour and pattern are read on your device, and you confirm when it is unsure. Material and brand are yours to set. | A vision model that returns pattern, material and brand. |
| Open-ended chat with Stylo | AI service | Stylo reads occasion, weather, colours and garment words, then ranks real outfits with styling rules. | A language model behind a server function, with your wardrobe as context and the current rules as guardrails. |
| Find a piece from a photo | AI service | Gap finder ranks what to buy and opens shop searches. | A visual search or product feed service. |
| Live weather | Backend | The usual weather for your part of India and the month, which you can change. | A weather service and location permission. |
| Accounts and sync | Backend | Everything is saved in this browser. Back up and restore with a file. | Sign-in, a database and image storage. |
| Real friends, feed, messages and marketplace | Backend | Sample profiles, and listings that stay on your device. | Accounts, a social database, moderation and reporting tools, and payments for the marketplace. |
| Morning outfit notifications | Backend | Today’s outfit is waiting on the Today screen when you open DRIPFIT. | Push notifications sent from a server. |

The last social row is switched off with the Scene tab.

## Where each one plugs in

- **Your exact garment in 3D:** `src/twin/assets.ts` loads one GLB per garment type. Each item can carry its own `model` address, and `registerItemModel()` sets it. Build the file as in `tools/README.md`; the Twin then wears it and stops calling that piece approximate.
- **Your own face:** replace the head in `public/twin/<sex>/body.glb`, or load a person's head as one more part in `src/twin/engine.ts`.
- **Tagging:** `detect()` in `src/lib/vision.ts` returns garment types with probabilities. A server model can return the same shape.
- **Stylo:** `understand()` and `reply()` in `src/lib/engine.ts`. Keep `build()` as the ranker, so a language model can only suggest clothes the person owns.
- **Drip DNA:** `readFace()` in `src/lib/images.ts` samples pixels and `readDna()` in `src/lib/dna.ts` applies seasonal colour rules. No model is involved, and lighting affects the result.
- **Accounts and sync:** `src/lib/store.ts` is the only code that saves app data; photos go through `putImage` and `getImage` in `src/lib/images.ts`.

Keep provider keys in Vercel server functions, never in browser code. Vite puts every `VITE_*` variable in the public bundle.
