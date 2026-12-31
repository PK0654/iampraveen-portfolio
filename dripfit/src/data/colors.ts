/** DRIPFIT's own colour vocabulary: every garment colour resolves to one of these names. */
export type Swatch = { name: string; hex: string };
export const COLORS: Swatch[] = [
  ['White', '#f8f8f5'], ['Ivory', '#f3ecdc'], ['Oat', '#ddd0b8'], ['Stone', '#c4b8a3'], ['Sand', '#cfae7d'],
  ['Camel', '#b98549'], ['Honey', '#d39a35'], ['Mustard', '#c79a1f'], ['Butter', '#f3df95'], ['Saffron', '#ee9a24'],
  ['Apricot', '#f2b184'], ['Terracotta', '#b9583a'], ['Rust', '#9b4320'], ['Burnt Orange', '#cc5a1e'], ['Coral', '#f0705c'],
  ['Brick', '#8f3a30'], ['Tomato', '#d13b2b'], ['Crimson', '#b0182f'], ['Maroon', '#611a24'], ['Wine', '#4a1628'],
  ['Rose', '#d3808d'], ['Blush', '#eec6c4'], ['Pink', '#f0a3bd'], ['Magenta', '#b52a72'], ['Plum', '#5b2a50'],
  ['Lilac', '#bdaedb'], ['Violet', '#6a4bb0'], ['Sky', '#a9cbea'], ['Powder Blue', '#c7d9e8'], ['Cobalt', '#2349c9'],
  ['Denim', '#4a6a92'], ['Light Denim', '#8fadc9'], ['Navy', '#1e2a47'], ['Midnight', '#131a2b'], ['Teal', '#1f6a6d'],
  ['Petrol', '#1d4654'], ['Sea Green', '#3f9a82'], ['Mint', '#b6dcc8'], ['Sage', '#9aa886'], ['Olive', '#62672f'],
  ['Moss', '#7d8442'], ['Forest', '#24472f'], ['Emerald', '#0f7a52'], ['Khaki', '#a39468'], ['Coffee', '#5a3a26'],
  ['Espresso', '#35231a'], ['Tan', '#a8713f'], ['Light Grey', '#cfd1d3'], ['Grey', '#8c8f94'], ['Charcoal', '#3d4046'],
  ['Black', '#17171a'], ['Silver', '#b9bec6'], ['Gold', '#cfa441'],
].map(([name, hex]) => ({ name, hex }));
export const hexOf = (n: string) => COLORS.find((c) => c.name === n)?.hex ?? '#8c8f94';

export type Season = { id: string; name: string; line: string; tip: string; power: string[]; neutrals: string[] };
export const SEASONS: Season[] = [
  { id: 'light-spring', name: 'Light Spring', line: 'Fresh, sunny and soft. Clear light colours lift you.', tip: 'Keep the darkest thing you wear away from your face.', power: ['Apricot', 'Butter', 'Mint', 'Sky', 'Coral', 'Honey', 'Sea Green', 'Blush', 'Light Denim', 'Sand'], neutrals: ['Ivory', 'Oat'] },
  { id: 'bright-spring', name: 'Bright Spring', line: 'Clear and lively. Saturated warm colours wake you up.', tip: 'One loud colour plus one clean neutral is all you need.', power: ['Coral', 'Saffron', 'Emerald', 'Cobalt', 'Tomato', 'Sea Green', 'Butter', 'Teal', 'Pink', 'Honey'], neutrals: ['Ivory', 'Navy'] },
  { id: 'light-summer', name: 'Light Summer', line: 'Cool, airy and calm. Powdery colours suit you best.', tip: 'Choose navy over black for your dark pieces.', power: ['Powder Blue', 'Lilac', 'Rose', 'Sky', 'Mint', 'Blush', 'Light Denim', 'Sage', 'Denim', 'Pink'], neutrals: ['Light Grey', 'Navy'] },
  { id: 'soft-summer', name: 'Soft Summer', line: 'Muted, cool and quietly rich. Dusty tones are yours.', tip: 'Go tone on tone. High contrast can wear you.', power: ['Denim', 'Sage', 'Rose', 'Plum', 'Petrol', 'Lilac', 'Teal', 'Light Denim', 'Wine', 'Powder Blue'], neutrals: ['Grey', 'Stone'] },
  { id: 'soft-autumn', name: 'Soft Autumn', line: 'Warm, muted and relaxed. Earth tones look effortless.', tip: 'Swap bright white for ivory or oat.', power: ['Camel', 'Sage', 'Terracotta', 'Khaki', 'Moss', 'Apricot', 'Teal', 'Rose', 'Honey', 'Tan'], neutrals: ['Oat', 'Coffee'] },
  { id: 'true-autumn', name: 'True Autumn', line: 'Golden and grounded. Spice colours are your home turf.', tip: 'Brown leather beats black leather on you.', power: ['Rust', 'Mustard', 'Olive', 'Terracotta', 'Camel', 'Teal', 'Burnt Orange', 'Forest', 'Honey', 'Brick'], neutrals: ['Ivory', 'Coffee'] },
  { id: 'deep-autumn', name: 'Deep Autumn', line: 'Warm, rich and earthy. Depth makes you glow.', tip: 'Build around one deep earthy piece, then add cream.', power: ['Coffee', 'Mustard', 'Brick', 'Forest', 'Maroon', 'Petrol', 'Olive', 'Burnt Orange', 'Camel', 'Sea Green'], neutrals: ['Ivory', 'Espresso'] },
  { id: 'deep-winter', name: 'Deep Winter', line: 'Dark, cool and sharp. Jewel tones have your name on them.', tip: 'You can carry black and white together. Do it.', power: ['Emerald', 'Cobalt', 'Wine', 'Crimson', 'Plum', 'Petrol', 'Navy', 'Magenta', 'Forest', 'Violet'], neutrals: ['White', 'Black'] },
  { id: 'true-winter', name: 'True Winter', line: 'Cool, crisp and high contrast. Clean colour wins.', tip: 'Skip beige near your face and reach for pure white.', power: ['Cobalt', 'Crimson', 'Emerald', 'Magenta', 'Navy', 'Violet', 'Teal', 'Pink', 'Midnight', 'Sky'], neutrals: ['White', 'Charcoal'] },
];
