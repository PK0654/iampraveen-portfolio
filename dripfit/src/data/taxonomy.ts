export type Slot = 'outer' | 'top' | 'bottom' | 'shoes' | 'full' | 'extra';
export type Audience = 'men' | 'women' | 'all';
export type Kind =
  | 'bomber' | 'blazer' | 'denimjacket' | 'overshirt' | 'coat' | 'puffer' | 'gilet'
  | 'tee' | 'polo' | 'shirt' | 'camp' | 'knit' | 'turtleneck' | 'hoodie' | 'tank'
  | 'jeans' | 'chinos' | 'trousers' | 'cargos' | 'shorts' | 'joggers' | 'skirt'
  | 'sneakers' | 'hightops' | 'loafers' | 'derbies' | 'boots' | 'sandals'
  | 'kurta' | 'dress'
  | 'watch' | 'backpack' | 'tote' | 'crossbody' | 'glasses' | 'belt'
  | 'cap' | 'beanie' | 'bucket' | 'ring' | 'bracelet' | 'necklace' | 'tie' | 'scarf' | 'other';

export type Category = { id: string; label: string; one: string; icon: Kind; slot: Slot; kinds: Kind[]; for?: Audience };

/**
 * The twelve wardrobe categories. Order here is the default folder order. A category is where a piece is filed;
 * how it is worn (its slot) is decided by its kind, so a hoodie can live in Outerwear and still go under a coat.
 * `slot` is only the fallback for pieces of kind "other". `for` hides a folder from the other audience until it holds a piece.
 */
export const CATEGORIES: Category[] = [
  { id: 'tops', label: 'Tops', one: 'top', icon: 'polo', slot: 'top', kinds: ['polo', 'knit', 'turtleneck', 'tank'] },
  { id: 'shirts', label: 'Shirts', one: 'shirt', icon: 'shirt', slot: 'top', kinds: ['shirt', 'camp'] },
  { id: 'tshirts', label: 'T-shirts', one: 'T-shirt', icon: 'tee', slot: 'top', kinds: ['tee'] },
  { id: 'trousers', label: 'Trousers', one: 'pair of trousers', icon: 'chinos', slot: 'bottom', kinds: ['chinos', 'trousers', 'cargos', 'joggers'] },
  { id: 'jeans', label: 'Jeans', one: 'pair of jeans', icon: 'jeans', slot: 'bottom', kinds: ['jeans'] },
  { id: 'shorts', label: 'Shorts', one: 'pair of shorts', icon: 'shorts', slot: 'bottom', kinds: ['shorts'] },
  { id: 'footwear', label: 'Footwear', one: 'pair of shoes', icon: 'sneakers', slot: 'shoes', kinds: ['sneakers', 'hightops', 'loafers', 'derbies', 'boots', 'sandals'] },
  { id: 'outerwear', label: 'Outerwear', one: 'layer', icon: 'bomber', slot: 'outer', kinds: ['hoodie', 'bomber', 'blazer', 'denimjacket', 'overshirt', 'coat', 'puffer', 'gilet'] },
  { id: 'ethnic', label: 'Ethnic wear', one: 'ethnic piece', icon: 'kurta', slot: 'top', kinds: ['kurta'] },
  { id: 'dresses', label: 'Dresses', one: 'dress or skirt', icon: 'dress', slot: 'full', kinds: ['dress', 'skirt'], for: 'women' },
  { id: 'accessories', label: 'Accessories', one: 'accessory', icon: 'watch', slot: 'extra', kinds: ['watch', 'belt', 'glasses', 'cap', 'beanie', 'bucket', 'backpack', 'tote', 'crossbody', 'tie', 'scarf', 'necklace', 'bracelet', 'ring'] },
  { id: 'others', label: 'Others', one: 'piece', icon: 'other', slot: 'extra', kinds: ['other'] },
];
const WORN: [Slot, Kind[]][] = [
  ['outer', ['bomber', 'blazer', 'denimjacket', 'overshirt', 'coat', 'puffer', 'gilet']], ['top', ['tee', 'polo', 'shirt', 'camp', 'knit', 'turtleneck', 'hoodie', 'tank', 'kurta']],
  ['bottom', ['jeans', 'chinos', 'trousers', 'cargos', 'shorts', 'joggers', 'skirt']], ['shoes', ['sneakers', 'hightops', 'loafers', 'derbies', 'boots', 'sandals']], ['full', ['dress']],
];
/** How a kind is worn. */
export const slotOfKind = (k: Kind): Slot | undefined => (k === 'other' ? undefined : WORN.find(([, l]) => l.includes(k))?.[0] ?? 'extra');
/** Accessories that share a place on the body, so an outfit never gets two hats. */
export const groupOf = (k: Kind) => ({ cap: 'hat', beanie: 'hat', bucket: 'hat', backpack: 'bag', tote: 'bag', crossbody: 'bag', tie: 'neck', scarf: 'neck' } as Partial<Record<Kind, string>>)[k] ?? k;
/** Folder ids used before the twelve categories, for wardrobes saved by earlier versions. */
export const OLD_CATS: Record<string, string> = { jackets: 'outerwear', bottoms: 'trousers', shoes: 'footwear', kurtas: 'ethnic', watches: 'accessories', bags: 'accessories', belts: 'accessories', glasses: 'accessories', hats: 'accessories', neckwear: 'accessories', necklaces: 'accessories', bracelets: 'accessories', rings: 'accessories', other: 'others' };

/** label, formality 1 (gym) to 5 (black tie), warmth 0 to 5 */
export const KINDS: Record<Kind, [string, number, number]> = {
  bomber: ['Bomber jacket', 2, 3], blazer: ['Blazer', 4, 3], denimjacket: ['Denim jacket', 2, 3], overshirt: ['Overshirt', 2.5, 2.5],
  coat: ['Overcoat', 4, 5], puffer: ['Puffer', 1.5, 5], gilet: ['Gilet', 2.5, 2],
  tee: ['T-shirt', 1.5, 1], polo: ['Polo', 2.5, 1], shirt: ['Shirt', 3.5, 1.5], camp: ['Camp collar shirt', 2, 1], knit: ['Crew knit', 3, 3],
  turtleneck: ['Roll neck', 3.5, 4], hoodie: ['Hoodie', 1, 3], tank: ['Tank', 1, 0],
  jeans: ['Jeans', 2, 2.5], chinos: ['Chinos', 3, 2], trousers: ['Tailored trousers', 4, 2], cargos: ['Cargos', 1.5, 2], shorts: ['Shorts', 1.5, 0.5], joggers: ['Joggers', 1, 2], skirt: ['Skirt', 3, 1],
  sneakers: ['Sneakers', 2, 2], hightops: ['High-tops', 1.5, 2], loafers: ['Loafers', 3.5, 2], derbies: ['Derbies', 4.2, 2], boots: ['Chelsea boots', 3.2, 3], sandals: ['Sandals', 1.2, 0],
  kurta: ['Kurta', 3.5, 1], dress: ['Dress', 3.5, 1],
  watch: ['Watch', 3, 0], backpack: ['Backpack', 2, 0], tote: ['Tote', 2.5, 0], crossbody: ['Crossbody', 2, 0], glasses: ['Glasses', 2.5, 0], belt: ['Belt', 3, 0],
  cap: ['Cap', 1.5, 0], beanie: ['Beanie', 1.5, 2], bucket: ['Bucket hat', 1.5, 0], ring: ['Ring', 3, 0], bracelet: ['Bracelet', 2.5, 0], necklace: ['Chain', 2, 0], tie: ['Tie', 5, 0], scarf: ['Scarf', 3, 2], other: ['Other', 2.5, 0],
};
export const PATTERNS = ['plain', 'stripe', 'pinstripe', 'check', 'gingham', 'dot', 'camo', 'print'] as const;
export type Pattern = (typeof PATTERNS)[number];
export const MATERIALS = ['Cotton', 'Linen', 'Denim', 'Wool', 'Knit', 'Leather', 'Suede', 'Corduroy', 'Polyester', 'Silk', 'Metal', 'Canvas'];

export type Occasion = { id: string; label: string; formality: number; words: RegExp; line: string };
export const OCCASIONS: Occasion[] = [
  { id: 'everyday', label: 'Everyday', formality: 2.1, words: /every ?day|casual|errand|chill|normal|simple|weekend|college|campus/i, line: 'easy and put together' },
  { id: 'office', label: 'Office', formality: 3.4, words: /office|work|meeting|interview|client|presentation|business/i, line: 'sharp without trying too hard' },
  { id: 'date', label: 'Date night', formality: 3, words: /date|dinner|girlfriend|boyfriend|romantic|anniversary/i, line: 'warm, considered and close-up friendly' },
  { id: 'party', label: 'Party', formality: 2.7, words: /party|club|night out|birthday|concert|gig/i, line: 'made to be noticed' },
  { id: 'wedding', label: 'Wedding', formality: 4.2, words: /wedding|shaadi|sangeet|reception|engagement|festive|diwali|eid|puja|formal|ceremony/i, line: 'dressed for the photographs' },
  { id: 'travel', label: 'Travel', formality: 1.8, words: /travel|trip|flight|airport|vacation|holiday|beach|road/i, line: 'comfortable for hours, good in photos' },
  { id: 'sport', label: 'Gym & sport', formality: 1, words: /gym|sport|workout|run|football|cricket|training/i, line: 'built to move' },
];
export type WeatherId = 'hot' | 'warm' | 'mild' | 'cool' | 'cold';
export const WEATHER: { id: WeatherId; label: string; warmth: number; range: string; words: RegExp }[] = [
  { id: 'hot', label: 'Hot', warmth: 3.4, range: '30°+', words: /\bhot\b|summer|humid|beach|3\d ?°?c?\b|4\d ?°/i },
  { id: 'warm', label: 'Warm', warmth: 5, range: '24–30°', words: /\bwarm\b|sunny|2[4-9] ?°/i },
  { id: 'mild', label: 'Mild', warmth: 7, range: '18–24°', words: /mild|spring|breezy|evening|1[89] ?°|2[0-3] ?°/i },
  { id: 'cool', label: 'Cool', warmth: 9.4, range: '10–18°', words: /\bcool\b|autumn|rain|windy|1[0-7] ?°/i },
  { id: 'cold', label: 'Cold', warmth: 12.4, range: 'Under 10°', words: /cold|winter|snow|freez|\b\d ?°/i },
];
export const STYLES: { id: string; label: string; kinds: Kind[]; line: string }[] = [
  { id: 'smart', label: 'Smart casual', kinds: ['blazer', 'polo', 'chinos', 'loafers', 'shirt'], line: 'Polos, chinos, loafers' },
  { id: 'street', label: 'Street', kinds: ['hoodie', 'cargos', 'hightops', 'bomber', 'cap'], line: 'Hoodies, cargos, high-tops' },
  { id: 'minimal', label: 'Minimal', kinds: ['tee', 'trousers', 'sneakers', 'knit', 'coat'], line: 'Clean lines, few colours' },
  { id: 'classic', label: 'Classic', kinds: ['shirt', 'blazer', 'trousers', 'derbies', 'tie'], line: 'Tailoring done right' },
  { id: 'rugged', label: 'Rugged', kinds: ['denimjacket', 'overshirt', 'jeans', 'boots'], line: 'Denim, boots, layers' },
  { id: 'ethnic', label: 'Indian fusion', kinds: ['kurta', 'gilet', 'loafers', 'sandals'], line: 'Kurtas with modern pieces' },
];
export const SHORTCUTS = ['Office tomorrow, it’s warm', 'Date night, something in maroon', 'Weekend, no jacket', 'Wedding, festive', 'Surprise me'];
