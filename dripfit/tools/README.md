# Asset tools

These rebuild the two generated asset folders. The app doesn't need them to run.

## `twin/` makes `public/twin`

1. `body.py` builds the two bodies and their five builds from the MakeHuman base mesh (CC0).
2. `garments.py <male|female> <kind…>` shapes each garment around the body and settles it with a cloth simulation (`cloth.py`). Tops, trousers, skirts and outerwear also get two sets of photo coordinates per point (`_PA`, `_PB`, made by `panels()`): where that point sits on the flat garment. The app uses them to lay the owner's photo on the model. `SHAPES` lists extra cuts of a kind, such as `shirt-short` or `jeans-wide`; `tailor()` in `src/twin/assets.ts` chooses between them.
3. `face.py` turns a head-and-shoulders portrait, rendered to line up with our own head, into an even-lit face texture on the head's second UV set. It also writes the beard overlays and the pore map. The portraits are synthetic.
4. `skin.py <male|female> [hair style…]` paints skin and grows hair and beards.
5. `node pack.mjs <in> <out>` compresses the GLB files.

To add a garment, write `public/twin/<sex>/<kind>.glb` with the same axes, scale (metres, feet at y = 0) and the morph targets `slim`, `athletic`, `broad`, `big` and `under` (tucked under a jacket), then list the kind in `src/data/taxonomy.ts` and `src/twin/assets.ts`. Height and proportions need no extra targets: `warp()` in `src/twin/shape.ts` bends body, hair and clothes alike.

The per-vertex `_MAT` holds part and distance to the nearest seam (x), then ambient shade and hem data. `src/twin/materials.ts` uses it for stitching, fades and folds. Fabric maps are in `public/twin/fabric`.

A garment from a 3D artist or a photo-to-3D service goes in the same way.

## `classifier/` makes `public/vision/garments.json`

Training photos are Open Images crops, listed in `oi/pick.csv`. `label.py` scores them with CLIP, `pick.py` keeps those that agree with the human box label, `emb.py <part> <parts>` runs the image model the app ships, and `train.py` trains the last two layers and prints held-out accuracy. See `docs/CLASSIFIER.md`.
