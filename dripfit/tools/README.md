# Asset tools

These rebuild the two generated asset folders. The app doesn't need them to run.

## `twin/` makes `public/twin`

1. `body.py` builds the two bodies and their five builds from the MakeHuman base mesh (CC0).
2. `garments.py <male|female> <kind…>` shapes each garment around the body and settles it with a cloth simulation (`cloth.py`).
3. `skin.py <male|female> [hair style…]` paints skin and grows hair.
4. `node pack.mjs <in> <out>` compresses the GLB files.

To add a garment, write `public/twin/<sex>/<kind>.glb` with the same axes, scale (metres, feet at y = 0) and the four build morph targets, then list the kind in `src/data/taxonomy.ts` and `src/twin/assets.ts`. A garment from a 3D artist or a photo-to-3D service goes in the same way.

## `classifier/` makes `public/vision/garments.json`

Training photos are Open Images crops, listed in `oi/pick.csv`. `label.py` scores them with CLIP, `pick.py` keeps those that agree with the human box label, `emb.py <part> <parts>` runs the image model the app ships, and `train.py` trains the last two layers and prints held-out accuracy. See `docs/CLASSIFIER.md`.
