# How DRIPFIT files a photo

Everything runs in the browser. No photo leaves the device.

1. **Cut-out.** A segmentation model finds the piece and an edge filter follows its real outline. The frame grows to hold the whole piece, keeps its own shape and is never squared off.
2. **Recognition.** An image model describes the photo and the cut-out. A small network trained for DRIPFIT turns that into one of 43 garment types, which belong to the twelve categories. Colour alone never decides.
3. **Confidence.** A piece is filed without asking only if its category scores at least 70% and leads the next by 25 points. Otherwise the owner picks, and the piece can't be saved until they do.

If the models can't load, the app says it is unsure and asks. It never guesses.

## Measured results

| Test | Result |
|---|---|
| 5,244 held-out crops, mostly clothes being worn | 86% right category |
| The same, when the app is sure enough not to ask (79% of them) | 94% right |
| 40 hand-checked photos of loose garments, run through the full app | 33 right first time; it asked about 11; 2 were filed wrong without asking |

The held-out labels come from CLIP, limited by human box labels, so that score partly measures agreement with CLIP. The 40 photos were checked by eye and never used for training, but they were used to choose between two versions of the network.

## Known weak spots

- **Ethnic wear** had only 68 training photos. Expect the app to ask, or to get it wrong.
- **Tops against T-shirts and light jackets** is the most common mix-up: a thin knit can look like either.
- **Trousers against jeans** when dark denim has no visible stitching.
- Pattern, material and brand are not recognised.
