# What needs real AI or a backend

The app never pretends one of these is working. Each has a labelled "Needs AI service" or "Backend" note in the interface, and the full list is in **You > Settings > What's real, what needs AI**. The in-app copy lives in `src/data/features.ts`; update this table when that file changes.

| Feature | Needs | Works today | To make it real |
|---|---|---|---|
| Studio redraw and automatic garment detection | AI service | On-device cut-out for plain backgrounds, plus boxes you draw yourself. | A segmentation model to find garments and an image model to redraw them, called from a server function. |
| Photoreal try-on | AI service | An illustrated Twin that wears drawn pieces and shows your photo pieces in position. | A virtual try-on model, image storage and consent handling for body photos. |
| Open-ended chat with Stylo | AI service | Stylo reads occasion, weather, colours and garment words, then ranks real outfits with styling rules. | A language model behind a server function, with your closet as context and the current rules as guardrails. |
| Automatic tagging | AI service | Colour is read from the photo and the folder is guessed from its shape. You confirm the rest. | A vision model that returns category, pattern, material and brand. |
| Find a piece from a photo | AI service | Gap finder ranks what to buy and opens shop searches. | A visual search or product feed service. |
| Live weather | Backend | You set the weather yourself. | A weather service and location permission. |
| Accounts and sync | Backend | Everything is saved in this browser. Back up and restore with a file. | Sign-in, a database and image storage. |
| Real friends, feed, messages and marketplace | Backend | Sample profiles, and listings that stay on your device. | Accounts, a social database, moderation and reporting tools, and payments for the marketplace. |
| Morning outfit notifications | Backend | Today’s plan is waiting in the Planner when you open DRIPFIT. | Push notifications sent from a server. |

## Where each one plugs in

- **Stylo:** `understand()` and `reply()` in `src/lib/engine.ts`. Keep `build()` as the ranker, so a language model can only suggest clothes the person owns.
- **Cut-out and tagging:** `cutOut()` and `mainColor()` in `src/lib/images.ts`, called from `src/screens/Add.tsx`.
- **Drip DNA:** `readFace()` in `src/lib/images.ts` samples pixels and `readDna()` in `src/lib/dna.ts` applies seasonal colour rules. No model is involved, and lighting affects the result.
- **Accounts and sync:** `src/lib/store.ts` is the only code that saves app data; photos go through `putImage`/`getImage` in `src/lib/images.ts`.

Keep provider keys in Vercel server functions, never in browser code. Vite puts every `VITE_*` variable in the public bundle.
