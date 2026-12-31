import type { Kind, Pattern } from './taxonomy';
/** The Basics Rack: illustrated staples anyone can add without a photo. name, kind, colour, pattern, second colour, material */
export type RackPiece = { name: string; kind: Kind; color: string; pattern?: Pattern; color2?: string; material: string };
const r = (name: string, kind: Kind, color: string, material: string, pattern?: Pattern, color2?: string): RackPiece => ({ name, kind, color, material, pattern, color2 });
export const RACK: RackPiece[] = [
  r('White crew tee', 'tee', 'White', 'Cotton'), r('Black crew tee', 'tee', 'Black', 'Cotton'), r('Breton tee', 'tee', 'Ivory', 'Cotton', 'stripe', 'Navy'),
  r('Oxford shirt', 'oxford', 'Powder Blue', 'Cotton'), r('White shirt', 'formalshirt', 'White', 'Cotton'), r('Rose shirt', 'shirt', 'Rose', 'Cotton'), r('Navy gingham shirt', 'shirt', 'White', 'Cotton', 'gingham', 'Navy'),
  r('Leaf camp shirt', 'camp', 'Forest', 'Linen', 'print', 'Apricot'), r('Oat linen shirt', 'linenshirt', 'Oat', 'Linen'),
  r('Forest polo', 'polo', 'Forest', 'Cotton'), r('Striped knit polo', 'polo', 'Navy', 'Knit', 'stripe', 'Ivory'),
  r('Camel crew knit', 'knit', 'Camel', 'Wool'), r('Maroon roll neck', 'turtleneck', 'Maroon', 'Wool'), r('Grey hoodie', 'hoodie', 'Light Grey', 'Cotton'),
  r('Indigo jeans', 'jeans', 'Navy', 'Denim'), r('Light wash jeans', 'jeans', 'Light Denim', 'Denim'), r('Black jeans', 'jeans', 'Black', 'Denim'),
  r('Sand chinos', 'chinos', 'Sand', 'Cotton'), r('Olive chinos', 'chinos', 'Olive', 'Cotton'), r('Charcoal trousers', 'formalpants', 'Charcoal', 'Wool'), r('Ivory pleated trousers', 'trousers', 'Ivory', 'Linen'),
  r('Khaki cargos', 'cargos', 'Khaki', 'Cotton'), r('Navy shorts', 'shorts', 'Navy', 'Cotton'), r('Grey joggers', 'joggers', 'Grey', 'Cotton'),
  r('White sneakers', 'sneakers', 'White', 'Leather'), r('Black high-tops', 'hightops', 'Black', 'Canvas'), r('Coffee suede loafers', 'loafers', 'Coffee', 'Suede'), r('Black derbies', 'derbies', 'Black', 'Leather'), r('Tan chelsea boots', 'boots', 'Tan', 'Suede'), r('Brown sandals', 'sandals', 'Coffee', 'Leather'),
  r('Navy blazer', 'blazer', 'Navy', 'Wool'), r('Checked blazer', 'blazer', 'Petrol', 'Wool', 'check', 'Midnight'), r('Denim jacket', 'denimjacket', 'Denim', 'Denim'), r('Coffee bomber', 'bomber', 'Coffee', 'Suede'), r('Olive overshirt', 'overshirt', 'Olive', 'Cotton'), r('Camel overcoat', 'coat', 'Camel', 'Wool'), r('Black puffer', 'puffer', 'Black', 'Polyester'), r('Mustard gilet', 'gilet', 'Mustard', 'Wool'),
  r('Ivory kurta', 'kurta', 'Ivory', 'Cotton'), r('Maroon kurta', 'kurta', 'Maroon', 'Silk'),
  r('Wine wrap dress', 'dress', 'Wine', 'Silk'), r('Black slip skirt', 'skirt', 'Black', 'Silk'),
  r('Steel watch', 'watch', 'Navy', 'Metal', 'plain', 'Silver'), r('Leather strap watch', 'watch', 'Ivory', 'Leather', 'plain', 'Coffee'),
  r('Black backpack', 'backpack', 'Black', 'Canvas'), r('Tan tote', 'tote', 'Tan', 'Leather'), r('Olive crossbody', 'crossbody', 'Olive', 'Canvas'),
  r('Brown belt', 'belt', 'Coffee', 'Leather'), r('Black belt', 'belt', 'Black', 'Leather'), r('Black shades', 'glasses', 'Black', 'Metal'), r('Navy cap', 'cap', 'Navy', 'Cotton'), r('Rust beanie', 'beanie', 'Rust', 'Wool'),
  r('Knit tie', 'tie', 'Wine', 'Silk'), r('Silver chain', 'necklace', 'Silver', 'Metal'), r('Signet ring', 'ring', 'Gold', 'Metal'), r('Beaded bracelet', 'bracelet', 'Coffee', 'Metal'),
];
/** One tap to a workable capsule. Indexes by name so the list above can be reordered. */
export const CAPSULE = ['White crew tee', 'Oxford shirt', 'Forest polo', 'Maroon roll neck', 'Indigo jeans', 'Sand chinos', 'Charcoal trousers', 'White sneakers', 'Coffee suede loafers', 'Navy blazer', 'Olive overshirt', 'Steel watch', 'Brown belt', 'Black shades'];

export type Look = { id: string; title: string; by: string; style: string; note: string; pieces: string[] };
export const LOOKS: Look[] = [
  { id: 'l1', title: 'Off-duty tailoring', by: 'Stylo', style: 'smart', note: 'Keep the blazer soft and the shoes softer.', pieces: ['Navy blazer', 'White crew tee', 'Sand chinos', 'White sneakers', 'Black shades'] },
  { id: 'l2', title: 'Sunday market', by: 'Stylo', style: 'rugged', note: 'Two blues, one tan. It never misses.', pieces: ['Denim jacket', 'Breton tee', 'Olive chinos', 'Tan chelsea boots', 'Brown belt'] },
  { id: 'l3', title: 'Late set', by: 'Stylo', style: 'street', note: 'Dark base, one bright top note.', pieces: ['Black puffer', 'Grey hoodie', 'Khaki cargos', 'Black high-tops', 'Navy cap'] },
  { id: 'l4', title: 'Corner table', by: 'Stylo', style: 'classic', note: 'Rich colour up top, quiet below.', pieces: ['Maroon roll neck', 'Charcoal trousers', 'Coffee suede loafers', 'Steel watch', 'Camel overcoat'] },
  { id: 'l5', title: 'Haldi to dinner', by: 'Stylo', style: 'ethnic', note: 'A gilet turns a plain kurta into an outfit.', pieces: ['Ivory kurta', 'Mustard gilet', 'Ivory pleated trousers', 'Coffee suede loafers'] },
  { id: 'l6', title: 'Quiet neutral', by: 'Stylo', style: 'minimal', note: 'Three shades of cream need texture.', pieces: ['Camel crew knit', 'Ivory pleated trousers', 'White sneakers', 'Tan tote'] },
  { id: 'l7', title: 'Resort check-in', by: 'Stylo', style: 'smart', note: 'Let the print talk. Everything else listens.', pieces: ['Leaf camp shirt', 'Ivory pleated trousers', 'Brown sandals', 'Black shades'] },
  { id: 'l8', title: 'Monday, handled', by: 'Stylo', style: 'classic', note: 'Match belt and shoes, then forget about it.', pieces: ['Oxford shirt', 'Charcoal trousers', 'Black derbies', 'Black belt', 'Knit tie'] },
];
/** Fictional sample people. The UI always labels them as samples. */
export type Person = { id: string; name: string; bio: string; style: string; hue: string; look: string; services?: string };
export const PEOPLE: Person[] = [
  { id: 'inkandoak', name: 'Ink & Oak', bio: 'Heavy denim, honest boots.', style: 'rugged', hue: '#4a6a92', look: 'l2' },
  { id: 'softshoulder', name: 'Soft Shoulder', bio: 'Tailoring for people who hate tailoring.', style: 'smart', hue: '#1e2a47', look: 'l1' },
  { id: 'nightbuskit', name: 'Night Bus Kit', bio: 'What survives a 2am commute.', style: 'street', hue: '#f0705c', look: 'l3' },
  { id: 'kurtaclub', name: 'Kurta Club', bio: 'Festive wear, worn on a Tuesday.', style: 'ethnic', hue: '#c79a1f', look: 'l5' },
  { id: 'fiveshirts', name: 'Five Shirts', bio: 'One rail, no regrets.', style: 'minimal', hue: '#9aa886', look: 'l6' },
];
export const SERVICES = [
  { id: 'edit', title: 'Wardrobe edit', line: 'A stylist goes through your closet and tells you what to keep.', time: '45 min video call' },
  { id: 'tailor', title: 'Tailor visit', line: 'Hems, waists and sleeves pinned at your door.', time: 'Home visit' },
  { id: 'event', title: 'Event styling', line: 'One occasion, three full looks, built around what you own.', time: 'Delivered in 2 days' },
  { id: 'care', title: 'Shoe and leather care', line: 'Clean, condition, resole.', time: 'Pick-up and drop' },
];
