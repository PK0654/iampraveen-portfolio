export type Slot = 'outer' | 'top' | 'bottom' | 'shoes' | 'full' | 'extra';
export type Audience = 'men' | 'women' | 'all';
/** One kind per garment type. A kind is what a piece is; its category and subcategory follow from it. */
export type Kind =
  | 'bomber' | 'leatherjacket' | 'blazer' | 'suit' | 'denimjacket' | 'overshirt' | 'coat' | 'puffer' | 'gilet' | 'cardigan'
  | 'tee' | 'polo' | 'henley' | 'shirt' | 'formalshirt' | 'oxford' | 'linenshirt' | 'printshirt' | 'camp' | 'knit' | 'turtleneck' | 'sweatshirt' | 'hoodie' | 'tank'
  | 'jeans' | 'chinos' | 'trousers' | 'formalpants' | 'cargos' | 'shorts' | 'denimshorts' | 'joggers' | 'trackpants' | 'skirt'
  | 'sneakers' | 'hightops' | 'loafers' | 'derbies' | 'boots' | 'sandals' | 'slippers'
  | 'kurta' | 'kurtaset' | 'dhoti' | 'traditional' | 'dress'
  | 'watch' | 'backpack' | 'tote' | 'crossbody' | 'glasses' | 'belt'
  | 'cap' | 'beanie' | 'bucket' | 'ring' | 'bracelet' | 'necklace' | 'tie' | 'scarf' | 'other';

export type Sub = { id: string; label: string; kinds: Kind[] };
export type Category = { id: string; label: string; one: string; icon: Kind; slot: Slot; subs: Sub[]; kinds: Kind[]; for?: Audience };
const cat = (id: string, label: string, one: string, icon: Kind, slot: Slot, subs: [string, ...Kind[]][], only?: Audience): Category => ({ id, label, one, icon, slot, subs: subs.map(([l, ...kinds]) => ({ id: `${id}/${kinds[0]}`, label: l, kinds })), kinds: subs.flatMap(([, ...k]) => k), ...(only ? { for: only } : {}) });

/**
 * Two levels: twelve main categories, each with its subcategories. Order here is the default folder order. Where a piece is filed and
 * how it is worn are separate: a sweater is filed under Outerwear and still goes under a coat. `slot` is only the fallback for
 * pieces of kind "other". Dresses is an extra folder that menswear wardrobes never see unless it holds a piece.
 */
export const CATEGORIES: Category[] = [
  cat('tops', 'Tops', 'top', 'tee', 'top', [['T-shirts', 'tee'], ['Polos', 'polo'], ['Henley', 'henley'], ['Tank tops', 'tank']]),
  cat('shirts', 'Shirts', 'shirt', 'shirt', 'top', [['Casual', 'shirt', 'camp'], ['Formal', 'formalshirt'], ['Oxford', 'oxford'], ['Linen', 'linenshirt'], ['Printed', 'printshirt']]),
  cat('bottoms', 'Bottoms', 'pair of trousers', 'chinos', 'bottom', [['Trousers', 'trousers'], ['Formal pants', 'formalpants'], ['Chinos', 'chinos'], ['Cargos', 'cargos']]),
  cat('denim', 'Denim', 'denim piece', 'jeans', 'bottom', [['Jeans', 'jeans'], ['Denim shorts', 'denimshorts']]),
  cat('casual', 'Casual bottoms', 'pair of casual bottoms', 'joggers', 'bottom', [['Joggers', 'joggers'], ['Track pants', 'trackpants'], ['Shorts', 'shorts']]),
  cat('outerwear', 'Outerwear', 'warm layer', 'hoodie', 'top', [['Hoodies', 'hoodie'], ['Sweatshirts', 'sweatshirt'], ['Sweaters', 'knit', 'turtleneck'], ['Cardigans', 'cardigan']]),
  cat('jackets', 'Jackets', 'jacket', 'bomber', 'outer', [['Denim', 'denimjacket'], ['Bomber', 'bomber'], ['Leather', 'leatherjacket'], ['Puffer', 'puffer'], ['Overshirts', 'overshirt'], ['Coats', 'coat']]),
  cat('formalwear', 'Formalwear', 'formal piece', 'blazer', 'outer', [['Blazers', 'blazer'], ['Suits', 'suit'], ['Waistcoats', 'gilet']]),
  cat('ethnic', 'Ethnic wear', 'ethnic piece', 'kurta', 'top', [['Kurtas', 'kurta'], ['Kurta sets', 'kurtaset'], ['Dhoti', 'dhoti'], ['Traditional wear', 'traditional']]),
  cat('footwear', 'Footwear', 'pair of shoes', 'sneakers', 'shoes', [['Sneakers', 'sneakers', 'hightops'], ['Loafers', 'loafers'], ['Derbies', 'derbies'], ['Boots', 'boots'], ['Sandals and slippers', 'sandals', 'slippers']]),
  cat('accessories', 'Accessories', 'accessory', 'watch', 'extra', [['Watches', 'watch'], ['Belts', 'belt'], ['Sunglasses', 'glasses'], ['Caps', 'cap', 'beanie', 'bucket'], ['Bags', 'backpack', 'tote', 'crossbody'], ['Jewellery', 'necklace', 'bracelet', 'ring'], ['Ties and scarves', 'tie', 'scarf']]),
  cat('dresses', 'Dresses', 'dress or skirt', 'dress', 'full', [['Dresses', 'dress'], ['Skirts', 'skirt']], 'women'),
  cat('others', 'Others', 'piece', 'other', 'extra', [['Other', 'other']]),
];
export const catOfKind = (k: Kind) => CATEGORIES.find((c) => c.kinds.includes(k)) ?? CATEGORIES[CATEGORIES.length - 1];
export const subOf = (k: Kind): Sub => { const c = catOfKind(k); return c.subs.find((s) => s.kinds.includes(k)) ?? c.subs[0]; };

const WORN: [Slot, Kind[]][] = [
  ['outer', ['bomber', 'leatherjacket', 'blazer', 'denimjacket', 'overshirt', 'coat', 'puffer', 'gilet', 'cardigan']], ['top', ['tee', 'polo', 'henley', 'shirt', 'formalshirt', 'oxford', 'linenshirt', 'printshirt', 'camp', 'knit', 'turtleneck', 'sweatshirt', 'hoodie', 'tank', 'kurta', 'traditional']],
  ['bottom', ['jeans', 'chinos', 'trousers', 'formalpants', 'cargos', 'shorts', 'denimshorts', 'joggers', 'trackpants', 'skirt', 'dhoti']], ['shoes', ['sneakers', 'hightops', 'loafers', 'derbies', 'boots', 'sandals', 'slippers']], ['full', ['dress', 'kurtaset', 'suit']],
];
/** How a kind is worn. */
export const slotOfKind = (k: Kind): Slot | undefined => (k === 'other' ? undefined : WORN.find(([, l]) => l.includes(k))?.[0] ?? 'extra');
/** What a piece already covers on its own. A suit brings its trousers and jacket and still needs a shirt; a kurta set needs only shoes. */
export const coversOf = (k: Kind, slot: Slot): Slot[] => (k === 'suit' ? ['outer', 'bottom'] : slot === 'full' ? ['top', 'bottom'] : [slot]);
/** The basic shape a kind shares with others. Drawings and 3D models that are the same shape in another cloth use it. */
const SHAPE: Partial<Record<Kind, Kind>> = { formalshirt: 'shirt', oxford: 'shirt', linenshirt: 'shirt', printshirt: 'shirt', formalpants: 'trousers', denimshorts: 'shorts', trackpants: 'joggers', sweatshirt: 'knit', leatherjacket: 'bomber', suit: 'blazer', kurtaset: 'kurta', traditional: 'kurta', slippers: 'sandals', henley: 'tee', cardigan: 'overshirt', dhoti: 'trousers' };
export const shapeOf = (k: Kind): Kind => SHAPE[k] ?? k;
/** Accessories that share a place on the body, so an outfit never gets two hats. */
export const groupOf = (k: Kind) => ({ cap: 'hat', beanie: 'hat', bucket: 'hat', backpack: 'bag', tote: 'bag', crossbody: 'bag', tie: 'neck', scarf: 'neck' } as Partial<Record<Kind, string>>)[k] ?? k;
/** Folder ids from earlier versions. Pieces are refiled by kind; this is for pieces of kind "other" and for telling old folders from ones the owner made. */
export const OLD_CATS: Record<string, string> = { tshirts: 'tops', trousers: 'bottoms', jeans: 'denim', shorts: 'casual', shoes: 'footwear', kurtas: 'ethnic', watches: 'accessories', bags: 'accessories', belts: 'accessories', glasses: 'accessories', hats: 'accessories', neckwear: 'accessories', necklaces: 'accessories', bracelets: 'accessories', rings: 'accessories', other: 'others' };

/** label, formality 1 (gym) to 5 (black tie), warmth 0 to 5 */
export const KINDS: Record<Kind, [string, number, number]> = {
  bomber: ['Bomber jacket', 2, 3], leatherjacket: ['Leather jacket', 2.4, 3.5], blazer: ['Blazer', 4, 3], suit: ['Suit', 4.6, 4.5], denimjacket: ['Denim jacket', 2, 3], overshirt: ['Overshirt', 2.5, 2.5],
  coat: ['Overcoat', 4, 5], puffer: ['Puffer', 1.5, 5], gilet: ['Waistcoat', 3.6, 1.5], cardigan: ['Cardigan', 2.8, 2.5],
  tee: ['T-shirt', 1.5, 1], polo: ['Polo', 2.5, 1], henley: ['Henley', 1.9, 1.3], shirt: ['Casual shirt', 2.8, 1.5], formalshirt: ['Formal shirt', 3.9, 1.5], oxford: ['Oxford shirt', 3.4, 1.6], linenshirt: ['Linen shirt', 2.7, 0.8], printshirt: ['Printed shirt', 2.2, 1.2], camp: ['Camp collar shirt', 2, 1], knit: ['Sweater', 3, 3],
  turtleneck: ['Roll neck', 3.5, 4], sweatshirt: ['Sweatshirt', 1.4, 3], hoodie: ['Hoodie', 1.2, 3], tank: ['Tank top', 1, 0],
  jeans: ['Jeans', 2, 2.5], chinos: ['Chinos', 3, 2], trousers: ['Trousers', 3.6, 2], formalpants: ['Formal pants', 4.1, 2], cargos: ['Cargos', 1.6, 2], shorts: ['Shorts', 1.5, 0.5], denimshorts: ['Denim shorts', 1.5, 0.7], joggers: ['Joggers', 1.2, 2], trackpants: ['Track pants', 1, 1.8], skirt: ['Skirt', 3, 1],
  sneakers: ['Sneakers', 2, 2], hightops: ['High-tops', 1.6, 2], loafers: ['Loafers', 3.5, 2], derbies: ['Derbies', 4.2, 2], boots: ['Boots', 3, 3], sandals: ['Sandals', 1.4, 0], slippers: ['Slippers', 1, 0],
  kurta: ['Kurta', 3.4, 1], kurtaset: ['Kurta set', 3.8, 2.5], dhoti: ['Dhoti', 3.6, 1], traditional: ['Traditional top', 4.2, 2.5], dress: ['Dress', 3.5, 1],
  watch: ['Watch', 3, 0], backpack: ['Backpack', 2, 0], tote: ['Tote', 2.5, 0], crossbody: ['Crossbody', 2, 0], glasses: ['Sunglasses', 2.5, 0], belt: ['Belt', 3, 0],
  cap: ['Cap', 1.5, 0], beanie: ['Beanie', 1.5, 2], bucket: ['Bucket hat', 1.5, 0], ring: ['Ring', 3, 0], bracelet: ['Bracelet', 2.5, 0], necklace: ['Chain', 2, 0], tie: ['Tie', 4.6, 0], scarf: ['Scarf', 3, 2], other: ['Other', 2.5, 0],
};
export type Cut = 'slim' | 'regular' | 'loose';
export const CUTS: { id: Cut; label: string }[] = [{ id: 'slim', label: 'Slim' }, { id: 'regular', label: 'Regular' }, { id: 'loose', label: 'Loose' }];
const CUT: Partial<Record<Kind, Cut>> = { formalshirt: 'slim', polo: 'slim', chinos: 'slim', jeans: 'slim', formalpants: 'slim', turtleneck: 'slim', cargos: 'loose', hoodie: 'loose', camp: 'loose', linenshirt: 'loose', dhoti: 'loose', puffer: 'loose', sweatshirt: 'loose', kurta: 'loose', trackpants: 'loose' };
/** How a kind usually sits. The owner can correct it for each piece. */
export const cutOfKind = (k: Kind): Cut => CUT[k] ?? 'regular';
export const PATTERNS = ['plain', 'stripe', 'pinstripe', 'check', 'gingham', 'dot', 'camo', 'print', 'graphic'] as const;
export type Pattern = (typeof PATTERNS)[number];
export const MATERIALS = ['Cotton', 'Linen', 'Denim', 'Wool', 'Knit', 'Leather', 'Suede', 'Corduroy', 'Polyester', 'Silk', 'Metal', 'Canvas'];

export type Occasion = { id: string; label: string; formality: number; words: RegExp; line: string };
export const OCCASIONS: Occasion[] = [
  { id: 'everyday', label: 'Everyday', formality: 2.1, words: /every ?day|casual|errand|chill|normal|simple|weekend/i, line: 'easy and put together' },
  { id: 'college', label: 'College', formality: 1.9, words: /college|campus|class|lecture|university|uni\b/i, line: 'comfortable all day, still sharp' },
  { id: 'home', label: 'At home', formality: 1.7, words: /home|wfh|video call|zoom/i, line: 'soft to sit in, tidy on a call' },
  { id: 'office', label: 'Office', formality: 3.5, words: /office|work|meeting|interview|client|presentation|business/i, line: 'sharp without trying too hard' },
  { id: 'date', label: 'Date night', formality: 3, words: /date|dinner|girlfriend|boyfriend|romantic|anniversary/i, line: 'warm, considered and close-up friendly' },
  { id: 'party', label: 'Party', formality: 2.7, words: /party|club|night out|birthday|concert|gig/i, line: 'made to be noticed' },
  { id: 'wedding', label: 'Wedding', formality: 4.1, words: /wedding|shaadi|sangeet|haldi|mehendi|reception|engagement|ceremony|black tie/i, line: 'dressed for the photographs' },
  { id: 'festival', label: 'Festival', formality: 3.4, words: /festiv|diwali|deepavali|\beid\b|puja|pooja|holi\b|navratri|garba|onam|pongal|rakhi|raksha|dussehra|ganesh|temple|traditional/i, line: 'festive, with room to eat and move' },
  { id: 'travel', label: 'Travel', formality: 1.8, words: /travel|trip|flight|airport|vacation|holiday|beach|road/i, line: 'comfortable for hours, good in photos' },
  { id: 'sport', label: 'Gym & sport', formality: 1, words: /gym|sport|workout|run|football|cricket|training/i, line: 'built to move' },
];
export type WeatherId = 'hot' | 'monsoon' | 'warm' | 'mild' | 'cool' | 'cold';
export const WEATHER: { id: WeatherId; label: string; warmth: number; range: string; words: RegExp }[] = [
  { id: 'hot', label: 'Hot', warmth: 3.4, range: '30°+', words: /\bhot\b|summer|humid|beach|3\d ?°?c?\b|4\d ?°/i },
  { id: 'monsoon', label: 'Monsoon', warmth: 4.4, range: 'Rain', words: /monsoon|rain|barish|baarish|wet/i },
  { id: 'warm', label: 'Warm', warmth: 5, range: '24–30°', words: /\bwarm\b|sunny|2[4-9] ?°/i },
  { id: 'mild', label: 'Mild', warmth: 7, range: '18–24°', words: /mild|spring|breezy|evening|1[89] ?°|2[0-3] ?°/i },
  { id: 'cool', label: 'Cool', warmth: 9.4, range: '10–18°', words: /\bcool\b|autumn|windy|1[0-7] ?°/i },
  { id: 'cold', label: 'Cold', warmth: 12.4, range: 'Under 10°', words: /cold|winter|snow|freez|\b\d ?°/i },
];
export const STYLES: { id: string; label: string; kinds: Kind[]; line: string }[] = [
  { id: 'smart', label: 'Smart casual', kinds: ['blazer', 'polo', 'chinos', 'loafers', 'shirt'], line: 'Polos, chinos, loafers' },
  { id: 'street', label: 'Street', kinds: ['hoodie', 'cargos', 'hightops', 'bomber', 'cap'], line: 'Hoodies, cargos, high-tops' },
  { id: 'minimal', label: 'Minimal', kinds: ['tee', 'trousers', 'sneakers', 'knit', 'coat'], line: 'Clean lines, few colours' },
  { id: 'classic', label: 'Classic', kinds: ['formalshirt', 'blazer', 'formalpants', 'derbies', 'tie'], line: 'Tailoring done right' },
  { id: 'rugged', label: 'Rugged', kinds: ['denimjacket', 'overshirt', 'jeans', 'boots'], line: 'Denim, boots, layers' },
  { id: 'ethnic', label: 'Indian fusion', kinds: ['kurta', 'gilet', 'loafers', 'sandals'], line: 'Kurtas with modern pieces' },
];
export const SHORTCUTS = ['Office tomorrow, it’s warm', 'Date night, something in maroon', 'Weekend, no jacket', 'Diwali at home', 'Rainy day, office', 'Surprise me'];

/** What someone's days look like. One main answer, any number of others; both steer what is suggested. */
export type Lifestyle = { id: string; label: string; line: string; occasions: string[]; /** occasion for an ordinary weekday */ weekday: string; /** how dressed-up "everyday" is for them */ everyday: number; likes: Kind[] };
export const LIFESTYLES: Lifestyle[] = [
  { id: 'office', label: 'Office professional', line: 'Shirts, chinos, trousers, smart shoes', occasions: ['office', 'everyday'], weekday: 'office', everyday: 2.6, likes: ['formalshirt', 'oxford', 'shirt', 'polo', 'chinos', 'trousers', 'formalpants', 'loafers', 'derbies', 'blazer', 'belt', 'watch'] },
  { id: 'student', label: 'College student', line: 'Tees, casual shirts, jeans, sneakers', occasions: ['college', 'everyday'], weekday: 'college', everyday: 1.8, likes: ['tee', 'polo', 'henley', 'shirt', 'printshirt', 'hoodie', 'sweatshirt', 'jeans', 'cargos', 'joggers', 'sneakers', 'hightops', 'denimjacket', 'backpack', 'cap'] },
  { id: 'business', label: 'Business owner / Entrepreneur', line: 'Smart casual, blazers, polished shoes', occasions: ['office', 'everyday', 'party'], weekday: 'office', everyday: 2.9, likes: ['blazer', 'oxford', 'formalshirt', 'linenshirt', 'polo', 'knit', 'turtleneck', 'chinos', 'trousers', 'loafers', 'derbies', 'boots', 'watch', 'belt'] },
  { id: 'wfh', label: 'Work from home', line: 'Comfortable, fine on a video call', occasions: ['home', 'everyday'], weekday: 'home', everyday: 1.8, likes: ['polo', 'tee', 'henley', 'linenshirt', 'shirt', 'sweatshirt', 'cardigan', 'knit', 'joggers', 'chinos', 'shorts', 'sneakers', 'slippers', 'sandals'] },
  { id: 'freelance', label: 'Freelancer', line: 'Flexible, led by your own style', occasions: ['everyday', 'office'], weekday: 'everyday', everyday: 2.2, likes: [] },
  { id: 'casual', label: 'Mostly casual / Everyday', line: 'Easy clothes, few rules', occasions: ['everyday'], weekday: 'everyday', everyday: 1.9, likes: ['tee', 'polo', 'henley', 'shirt', 'jeans', 'chinos', 'shorts', 'sneakers', 'overshirt'] },
  { id: 'homemaker', label: 'Homemaker', line: 'Comfortable at home, ready to step out', occasions: ['home', 'everyday', 'festival'], weekday: 'home', everyday: 2, likes: ['tee', 'kurta', 'polo', 'linenshirt', 'shirt', 'chinos', 'joggers', 'jeans', 'sandals', 'sneakers'] },
  { id: 'other', label: 'Other', line: 'Tell me in your own words, if you like', occasions: ['everyday'], weekday: 'everyday', everyday: 2.1, likes: [] },
];
