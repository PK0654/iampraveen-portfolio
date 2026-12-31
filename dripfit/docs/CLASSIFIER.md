# How DRIPFIT files a photo

Everything runs in the browser. No photo leaves the device.

1. **Cut-out.** A segmentation model finds the piece and an edge filter follows its real outline. The frame grows to hold the whole piece, keeps its own shape and is never squared off.
2. **Recognition.** An image model describes the photo and the cut-out. A small network trained for DRIPFIT turns that into one of 43 garment types. Each type belongs to one subcategory and one main category. Trousers and jeans are also checked for two legs, and skirts and dresses are ruled out when the wardrobe is menswear. Colour alone never decides.
3. **Confidence.** A piece is filed without asking only if its category scores at least 70% and leads the next by 25 points. Otherwise the owner picks, and the piece can't be saved until they do.

If the models can't load, the app says it is unsure and asks. It never guesses.

## Measured results

| Test | Result |
|---|---|
| 5,244 held-out crops, mostly clothes being worn | 85% right category, 71% right subcategory |
| The same, when the app is sure enough not to ask (78% of them) | 94% right |
| 40 hand-checked photos of loose garments, run through the full app | 30 right first time; it asked about 15; 2 were filed wrong without asking |

The held-out labels come from CLIP, limited by human box labels, so that score partly measures agreement with CLIP. The 40 photos were checked by eye and never used for training, but they were used to choose between two versions of the network.

Version 0.2 scored 33 of 40 with fewer, broader categories. Splitting Outerwear, Jackets and Formalwear made the job harder: 41% of held-out hoodies and knits were named as Outerwear.

The subcategory is filled in only when it is at least 60% sure (86% of those are right). Otherwise the app suggests one and asks for a look.

## Known weak spots

- **Outerwear, Jackets and Formalwear** are mixed up most, followed by thick shirts read as jackets.

- **Ethnic wear** had only 68 training photos. Expect the app to ask, or to get it wrong.
- **Trousers against jeans** when dark denim has no visible stitching.
- **Pattern** is measured from the pixels: plain, stripe, check, print or a chest graphic. No model is involved, and the owner can change it.
- Material and brand are not recognised.
