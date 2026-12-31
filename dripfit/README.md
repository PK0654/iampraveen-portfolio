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
| `src/screens/` | One file per area: onboarding, DNA, home, add, studio, planner, scene, you |
| `src/ui/` | Sheets, dialogs, tabs, coach marks, camera, cropper |
| `src/art/` | Drawn garments, the Twin and Stylo, all SVG |
| `src/lib/engine.ts` | Outfit building, Drip Score, gap finder, Stylo's rules |
| `src/lib/store.ts` | App state in `localStorage` |
| `src/lib/images.ts` | Photos in IndexedDB, cut-out, colour reading |
| `src/data/` | Colours, categories, basics, sample people, feature status |

Menswear is the default audience. Onboarding and Profile also offer women's and everyone; add categories and garment types in `src/data/taxonomy.ts`.

## More

- [What needs real AI or a backend](docs/AI-AND-BACKEND.md)
- [How the reference maps to DRIPFIT](docs/REFERENCE-BREAKDOWN.md)
