# DRIPFIT

AI Wardrobe & Personal Stylist. A mobile-first web app: put your clothes in, and Stylo builds outfits from what you own. Data stays in the browser. There are no paid APIs, keys or accounts.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # outfit engine, Stylo, colour and saved-state tests
npm run build    # type-check and build to dist/
```

Needs Node 20 or newer. The camera needs HTTPS or localhost.

## Deploy on Vercel

Import the repository and set **Root Directory** to `dripfit`. `vercel.json` sets the rest. There are no environment variables.

## Where things are

| Path | What it holds |
|---|---|
| `src/screens/` | One file per area: onboarding, DNA, today, wardrobe, swipe, add, studio, planner, you. `Scene.tsx` is switched off |
| `src/twin/` | The 3D Twin: renderer, materials, model loading, customiser |
| `src/ui/` | Sheets, dialogs, coach marks, camera, cut-out editor, score gauge |
| `src/art/` | Drawn garments for the Basics Rack, and Stylo |
| `src/lib/vision.ts` | Cut-out and garment recognition, on the device |
| `src/lib/engine.ts` | Outfit building, Drip Score, gap finder, Stylo's rules |
| `src/lib/store.ts` | App state in `localStorage` |
| `src/lib/images.ts` | Photos in IndexedDB, colour reading |
| `src/data/` | Colours, categories, basics, sample people, feature status, feature switches |
| `public/twin/`, `public/vision/` | 3D models (29 MB, loaded one at a time) and vision models (28 MB, loaded when you add a photo) |
| `tools/` | Scripts that rebuild those two folders |

To bring the Scene tab back, set `scene: true` in `src/data/flags.ts`.

Menswear is the default audience. Onboarding and Profile also offer women's and everyone; add categories and garment types in `src/data/taxonomy.ts`.

## More

- [What needs real AI or a backend](docs/AI-AND-BACKEND.md)
- [How the reference maps to DRIPFIT](docs/REFERENCE-BREAKDOWN.md)
- [How photos are recognised, and how well](docs/CLASSIFIER.md)
- [Third-party parts and licences](docs/CREDITS.md)
